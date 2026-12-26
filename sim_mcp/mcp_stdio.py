"""A small MCP server over stdin and stdout, with nothing to install: it only uses what comes with Python.

It offers commands (MCP calls them tools) and nothing else, and speaks both kinds of MCP:
the current one (2026-07-28), where every request names the version it uses, and the earlier
ones that begin with an `initialize` handshake. https://modelcontextprotocol.io/specification
"""
import base64
import inspect
import json
import math
import os
import sys
import threading
import traceback
import types
import typing

CURRENT = ("2026-07-28",)
EARLIER = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
META = "io.modelcontextprotocol/"
NOTHING = type(None)


class CommandError(Exception):
    """Something expected went wrong, and these are the words the AI should read about it."""


class Image:
    def __init__(self, data: bytes, format: str = "png"):
        self.data, self.format = data, format


class Refused(Exception):
    """A request that is not valid MCP."""

    def __init__(self, code: int, message: str, data=None):
        super().__init__(message)
        self.code, self.data = code, data


# ---- what a command takes: Python's own annotations, written as JSON Schema, and values made to fit them

def schema(hint) -> dict:
    origin, inner = typing.get_origin(hint), typing.get_args(hint)
    if origin is typing.Literal:
        return {"type": "string", "enum": list(inner)}
    if origin in (typing.Union, types.UnionType):
        return {"anyOf": [schema(h) for h in inner]}
    kind = origin or hint
    if kind is list:
        return {"type": "array", "items": schema(inner[0]) if inner else {}}
    if kind is dict and inner:
        return {"type": "object", "additionalProperties": schema(inner[1])}
    names = {float: "number", int: "integer", bool: "boolean", str: "string", dict: "object", NOTHING: "null"}
    return {"type": names[kind]} if kind in names else {}


def expected(hint) -> str:
    """The same in words, for a message."""
    origin, inner = typing.get_origin(hint), typing.get_args(hint)
    if origin is typing.Literal:
        return "one of " + ", ".join(map(str, inner))
    if origin in (typing.Union, types.UnionType):
        return " or ".join(expected(h) for h in inner if h is not NOTHING)
    return {float: "a number", int: "a whole number", bool: "true or false", str: "text", list: "a list", dict: "an object"}.get(origin or hint, "something else")


def fit(value, hint):
    """value as the kind the command wants. An AI sometimes writes "2" for 2, which is fine. Raises ValueError when it cannot be."""
    origin, inner = typing.get_origin(hint), typing.get_args(hint)
    if hint is typing.Any or hint is inspect.Parameter.empty:
        return value
    if origin in (typing.Union, types.UnionType):
        if value is None and NOTHING in inner:
            return None
        kinds = [h for h in inner if h is not NOTHING]
        for h in kinds:      # the kind it already is comes first, so that text stays text
            if type(value) is (typing.get_origin(h) or h):
                return fit(value, h)
        for h in kinds:
            try:
                return fit(value, h)
            except ValueError:
                pass
        raise ValueError
    if origin is typing.Literal:
        for choice in inner:
            if value == choice or str(value).strip().lower() == str(choice).lower():
                return choice
        raise ValueError
    kind = origin or hint
    if kind in (list, dict):
        if isinstance(value, str):
            value = json.loads(value)
        if not isinstance(value, kind):
            raise ValueError
        if not inner:
            return value
        return [fit(v, inner[0]) for v in value] if kind is list else {k: fit(v, inner[1]) for k, v in value.items()}
    if kind is bool:
        if isinstance(value, bool):
            return value
        if str(value).strip().lower() in ("true", "false"):
            return str(value).strip().lower() == "true"
        raise ValueError
    if kind in (int, float):
        if isinstance(value, bool) or not isinstance(value, (int, float, str)):
            raise ValueError
        number = float(value)
        if not math.isfinite(number) or kind is int and number != int(number):
            raise ValueError
        return kind(number)
    if kind is str:
        if isinstance(value, (dict, list)) or value is None:
            raise ValueError
        return str(value)
    return value


class Command:
    def __init__(self, fn):
        self.fn, self.name = fn, fn.__name__
        hints = typing.get_type_hints(fn)
        self.takes = {n: (hints.get(n, typing.Any), p.default) for n, p in inspect.signature(fn).parameters.items()}
        fields, needed = {}, []
        for name, (hint, default) in self.takes.items():
            fields[name] = schema(hint)
            if default is inspect.Parameter.empty:
                needed.append(name)
            else:
                fields[name]["default"] = default
        self.card = {
            "name": self.name,
            "description": inspect.getdoc(fn) or "",
            "inputSchema": {"type": "object", "properties": fields, **({"required": needed} if needed else {})},
        }

    def run(self, given: dict) -> dict:
        ready, wrong = {}, []
        for name, (hint, default) in self.takes.items():
            if name in given:
                try:
                    ready[name] = fit(given[name], hint)
                except (ValueError, TypeError, OverflowError):
                    wrong.append(f"{name} should be {expected(hint)}, and it was {json.dumps(given[name])[:80]}")
            elif default is inspect.Parameter.empty:
                wrong.append(f"{name} is missing: {expected(hint)}")
        if wrong:
            return said("; ".join(wrong) + ".", error=True)
        try:
            result = self.fn(**ready)
        except CommandError as e:
            return said(str(e), error=True)
        except Exception as e:
            traceback.print_exc(file=sys.stderr)
            return said(f"{type(e).__name__}: {e}", error=True)
        parts = result if isinstance(result, list) and any(isinstance(p, Image) for p in result) else [result]
        content = [as_content(p) for p in parts]
        extra = [n for n in given if n not in self.takes]
        if extra and self.takes:      # ignored in silence, a misspelled one would look as if it had worked
            content.append(as_content(f"Left out, because {self.name} does not take it: {', '.join(extra)}. It takes: {', '.join(self.takes)}."))
        return {"content": content, "isError": False}


def as_content(part) -> dict:
    if isinstance(part, Image):
        return {"type": "image", "data": base64.b64encode(part.data).decode(), "mimeType": f"image/{part.format}"}
    return {"type": "text", "text": part if isinstance(part, str) else json.dumps(part, ensure_ascii=False)}


def said(text: str, error: bool) -> dict:
    return {"content": [as_content(text)], "isError": error}


# ---- the connection

class Server:
    def __init__(self, name: str, title: str, version: str, instructions: str):
        self.info = {"name": name, "title": title, "version": version}
        self.instructions = instructions
        self.commands: dict[str, Command] = {}
        self.busy, self.dropped, self.lock, self.out = set(), set(), threading.Lock(), None

    def command(self, fn):
        self.commands[fn.__name__] = Command(fn)
        return fn

    def run(self) -> None:
        """Answer until the AI's app closes the connection."""
        # The app reads our stdout, so nothing else may reach it: not a stray print, and not a browser that open_sim starts.
        into, self.out = open(os.dup(0), "rb"), open(os.dup(1), "wb", buffering=0)
        nowhere = os.open(os.devnull, os.O_RDONLY)
        os.dup2(nowhere, 0)
        os.close(nowhere)
        os.dup2(2, 1)
        sys.stdout = sys.stderr
        for line in into:
            if not line.strip():
                continue
            try:
                message = json.loads(line)
            except (ValueError, RecursionError):
                self.send({"id": None, "error": {"code": -32700, "message": "That was not JSON"}})
                continue
            for one in message if isinstance(message, list) else [message]:
                self.take(one)

    def send(self, message: dict) -> None:
        data = memoryview(json.dumps({"jsonrpc": "2.0", **message}).encode() + b"\n")
        with self.lock:
            try:
                while data:
                    data = data[self.out.write(data):]
            except OSError:
                pass      # the app has gone

    def take(self, message) -> None:
        if not isinstance(message, dict) or not isinstance(message.get("method"), str):
            if isinstance(message, dict) and ("result" in message or "error" in message):
                return
            return self.send({"id": None, "error": {"code": -32600, "message": "That was not a request"}})
        params = message.get("params") if isinstance(message.get("params"), dict) else {}
        if "id" not in message:
            if message["method"] == "notifications/cancelled":
                with self.lock:
                    if params.get("requestId") in self.busy:
                        self.dropped.add(params["requestId"])
            return
        rid = message["id"]
        if message["method"] == "tools/call":      # these run side by side, so stop or feel gets through during a long walk
            with self.lock:
                self.busy.add(rid)
            threading.Thread(target=self.reply, args=(rid, message["method"], params), daemon=True).start()
        else:
            self.reply(rid, message["method"], params)

    def reply(self, rid, method: str, params: dict) -> None:
        try:
            answer = {"id": rid, "result": self.answer(method, params)}
        except Refused as e:
            answer = {"id": rid, "error": {"code": e.code, "message": str(e), **({"data": e.data} if e.data else {})}}
        except Exception as e:
            traceback.print_exc(file=sys.stderr)
            answer = {"id": rid, "error": {"code": -32603, "message": f"{type(e).__name__}: {e}"}}
        with self.lock:
            self.busy.discard(rid)
            if rid in self.dropped:      # called off: nothing more may be said about it
                return self.dropped.discard(rid)
        self.send(answer)

    def answer(self, method: str, params: dict) -> dict:
        if method == "initialize":
            asked = params.get("protocolVersion")
            return {"protocolVersion": asked if asked in EARLIER else EARLIER[0], "capabilities": {"tools": {}}, "serverInfo": self.info, "instructions": self.instructions}
        meta = params.get("_meta") if isinstance(params.get("_meta"), dict) else {}
        version = meta.get(META + "protocolVersion")
        if version is not None and version not in CURRENT:
            raise Refused(-32022, "Unsupported protocol version", {"supported": list(CURRENT), "requested": version})
        current = version is not None or method == "server/discover"
        keep = {"ttlMs": 3600000, "cacheScope": "private"} if current else {}
        if method == "server/discover":
            result = {"supportedVersions": list(CURRENT), "capabilities": {"tools": {}}, "instructions": self.instructions, **keep}
        elif method == "tools/list":
            result = {"tools": [c.card for c in self.commands.values()], **keep}
        elif method == "tools/call":
            command = self.commands.get(params.get("name"))
            if not command:
                raise Refused(-32602, f"Unknown tool: {params.get('name')}")
            given = params.get("arguments")
            if given is not None and not isinstance(given, dict):
                raise Refused(-32602, "arguments should be an object")
            result = command.run(given or {})
        elif method == "ping":
            result = {}
        else:
            raise Refused(-32601, f"Method not found: {method}")
        return {"resultType": "complete", **result, "_meta": {META + "serverInfo": self.info}} if current else result
