"""public-sim MCP server: drives the public ORI-001 motion sim (sim/sim.html) in a browser tab.

It serves the sim folder at http://127.0.0.1:8772/ and relays each command to the open sim page,
which long-polls /api/next for commands and posts results back to /api/result.
If Ori is already running, started by hand or by another AI's app, commands are passed on to that one through /api/cmd.
Run with --serve-only for the page alone, without MCP on stdin and stdout.
It needs Python 3.10 or newer and no packages.
"""
import argparse
import base64
import http.client
import io
import json
import os
import re
import socket
import sys
import threading
import time
import urllib.request
from urllib.parse import parse_qs, unquote, urlsplit
import uuid
import webbrowser
import zipfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Literal

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "sim"      # the page and everything it loads. Nothing outside this folder is handed out
sys.path.insert(0, str(Path(__file__).resolve().parent))      # the Python in the Windows download does not look beside this file by itself
sys.dont_write_bytecode = True
from mcp_stdio import CommandError, Image, Server as Mcp  # noqa: E402

# each person's Ori keeps its own learned memory here (left out of the shared code by .gitignore)
BRAIN_FILE = ROOT / "brain-memory" / "ori-memory.json"
BRAIN_MAX = 4 * 1024 * 1024
BRAIN_KEPT = BRAIN_FILE.with_name("ori-memory.previous.json")
BODY_MAX = 64 * 1024 * 1024  # a big screenshot fits many times over
# The only kinds of file the page needs, and the only ones that are handed out.
SERVED = {".html", ".js", ".bin", ".webp", ".png", ".jpg", ".ico"}
PAGE_RULES = (
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' data: blob: http://127.0.0.1:8796; "
    "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
)
# another port: set ORI_SIM_PORT, or pass --port
HOST, PORT = "127.0.0.1", int(os.environ.get("ORI_SIM_PORT", 8772))
URL = f"http://{HOST}:{PORT}/sim.html"
POLL_WINDOW = 25

results: dict[str, dict] = {}
ready = threading.Condition()
brain_lock = threading.Lock()
active_page: str | None = None
last_poll = 0.0


def learned(memory) -> int:
    """How much a saved memory has learned: Ori's lessons and the companion's."""
    total = 0
    for part in (memory, memory.get("companion") if isinstance(memory, dict) else None):
        try:
            total += int(part["mind"]["net"]["updates"])
        except (KeyError, TypeError, ValueError, OverflowError):
            pass
    return total


def keep_previous(new):
    """Set the saved memory aside before one that has learned less, or that another version wrote, replaces it."""
    def read(path):
        try:
            memory = json.loads(path.read_bytes())
            return learned(memory), memory["mind"]["net"].get("version")
        except (OSError, ValueError, RecursionError, KeyError, TypeError, AttributeError):
            return 0, None
    if not BRAIN_FILE.exists():
        return
    lessons, version = read(BRAIN_FILE)
    if learned(new) >= lessons and version == new["mind"]["net"].get("version"):
        return
    if not BRAIN_KEPT.exists() or read(BRAIN_KEPT)[0] <= lessons:
        BRAIN_KEPT.write_bytes(BRAIN_FILE.read_bytes())


def select_page(page: str | None):
    global active_page, last_poll
    if page != active_page:
        for slot in results.values():
            if not slot["event"].is_set():
                slot["body"] = {"ok": False, "error": "The selected simulator page changed during this command."}
                slot["event"].set()
        active_page = page
        ready.notify_all()
    last_poll = time.monotonic() if page else 0


def bridge_status():
    with ready:
        return {
            "page_connected": active_page is not None and time.monotonic() - last_poll < POLL_WINDOW,
            "page_id": active_page,
            "url": URL,
        }


def poll_command(page):
    global last_poll
    with ready:
        if active_page is None or time.monotonic() - last_poll >= POLL_WINDOW:
            select_page(page)
        elif page == active_page:
            last_poll = time.monotonic()
        deadline = time.monotonic() + 20
        while True:
            now = time.monotonic()
            wake = deadline
            if active_page is None:
                return None
            if page == active_page:
                for slot in results.values():
                    if slot["page"] != page or slot["acked"] or slot["event"].is_set():
                        continue
                    if slot["retry_at"] <= now:
                        slot["retry_at"] = now + 3
                        return slot["message"]
                    wake = min(wake, slot["retry_at"])
            if now >= deadline:
                return None
            ready.wait(wake - now)


def dispatch(cmd: str, args: dict, timeout: float) -> dict:
    cid = uuid.uuid4().hex
    with ready:
        if active_page is None or time.monotonic() - last_poll >= POLL_WINDOW:
            return {
                "ok": False,
                "error": f"No sim page is connected. Open {URL} in a browser tab (or call open_sim) and keep it visible.",
            }
        slot = {
            "event": threading.Event(),
            "body": None,
            "acked": False,
            "page": active_page,
            "retry_at": 0,
            "message": {"id": cid, "cmd": cmd, "args": args},
        }
        results[cid] = slot
        ready.notify_all()
    done = slot["event"].wait(timeout)
    with ready:
        results.pop(cid, None)
    if not done:
        return {
            "ok": False,
            "error": f"Timed out after {timeout:.0f}s waiting for the sim page. Hidden or minimised tabs pause the animation.",
        }
    return slot["body"]


class Handler(SimpleHTTPRequestHandler):
    timeout = 60  # a connection that goes quiet is dropped
    # Set here because some Windows setups register .js as plain text, and browsers refuse to run it then
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".html": "text/html; charset=utf-8",
        ".webp": "image/webp",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".bin": "application/octet-stream",
    }

    def _local(self):
        """Only answer requests addressed to this computer, so another website can't reach the sim through a borrowed name."""
        here = (f"127.0.0.1:{PORT}", f"localhost:{PORT}")
        if self.headers.get("Host", "") not in here:
            self._json(403, {"error": "this server only answers on this computer"})
            return False
        # The controls answer the sim page itself, and programs on this computer. Not other websites open in the browser.
        origin = self.headers.get("Origin")
        foreign = origin is not None and origin not in [f"http://{h}" for h in here]
        if foreign or (self.path.startswith("/api") and self.headers.get("Sec-Fetch-Site", "none") not in ("same-origin", "none")):
            self._json(403, {"error": "cross-origin requests are not allowed"})
            return False
        return True

    def list_directory(self, path):
        self.send_error(404)
        return None

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(PAGE), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", PAGE_RULES)
        super().end_headers()

    def _json(self, code, obj=None):
        data = b"" if obj is None else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_HEAD(self):
        if not self._local():
            return
        if self._private():
            return self.send_error(404)
        return super().do_HEAD()

    def _private(self):
        """True for anything that is not one of the page's own files."""
        path = unquote(self.path.split("?", 1)[0].split("#", 1)[0])
        if path == "/":
            return False
        # plain names only: Windows also opens a file under short names, stream names and names with a dot on the end
        if not re.fullmatch(r"(/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+", path) or any(p.endswith(".") for p in path.split("/")):
            return True
        if Path(path).suffix.lower() not in SERVED:
            return True
        try:
            real = (PAGE / path[1:]).resolve(strict=True)
            real.relative_to(PAGE)
        except (OSError, ValueError):
            return True
        return not real.is_file()

    def do_GET(self):
        if not self._local():
            return
        if self.path.startswith("/api/next"):
            page = parse_qs(urlsplit(self.path).query).get("page", ["legacy"])[0]
            cmd = poll_command(page)
            return self._json(200, cmd) if cmd else self._json(204)
        if self.path.startswith("/api/status"):
            return self._json(200, bridge_status())
        if self.path == "/api/connect":
            return self._json(200, {"command": COMMAND, "args": how_to_start(), "platform": sys.platform})
        if self.path == "/api/ori.mcpb":
            data = claude_file()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Disposition", 'attachment; filename="ori.mcpb"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return self.wfile.write(data)
        if self.path.startswith("/api/brain"):
            # Ori's learned memory, kept beside the sim so it survives any browser
            if not BRAIN_FILE.exists():
                return self._json(204)
            data = BRAIN_FILE.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if self._private():
            return self._json(404, {"error": "not found"})
        if urlsplit(self.path).path == "/":
            self.send_response(302)
            query = urlsplit(self.path).query
            self.send_header("Location", "/sim.html" + ("?" + query if query else ""))
            self.send_header("Content-Length", "0")
            return self.end_headers()
        return super().do_GET()

    def do_POST(self):
        if not self._local():
            return
        size = self.headers.get("Content-Length", "0")
        if not re.fullmatch(r"[0-9]{1,12}", size):
            return self._json(400, {"error": "bad Content-Length"})
        n = int(size)
        if n > (BRAIN_MAX if self.path == "/api/brain" else BODY_MAX):
            return self._json(413, {"error": "too large"})
        raw = self.rfile.read(n)
        try:
            body = json.loads(raw or b"{}")
        except (ValueError, RecursionError):
            return self._json(400, {"error": "invalid JSON"})
        if not isinstance(body, dict):
            return self._json(400, {"error": "expected a JSON object"})
        if self.path == "/api/brain":
            if not isinstance(body.get("mind"), dict) or not isinstance(body["mind"].get("net"), dict):
                return self._json(400, {"error": "not a memory"})
            try:
                with brain_lock:
                    BRAIN_FILE.parent.mkdir(exist_ok=True)
                    keep_previous(body)
                    tmp = BRAIN_FILE.with_suffix(".tmp")
                    tmp.write_bytes(raw)
                    tmp.replace(BRAIN_FILE)
            except OSError as e:
                not_saved(e)
                return self._json(500, {"error": "the memory file could not be written"})
            return self._json(200, {"ok": True, "bytes": n})
        if self.path == "/api/page":
            page = body.get("page")
            if not isinstance(page, str) or not page:
                return self._json(400, {"error": "Missing page ID"})
            with ready:
                if body.get("leave"):
                    if active_page == page:
                        select_page(None)
                else:
                    select_page(page)
            return self._json(200, {"ok": True})
        if self.path in ("/api/ack", "/api/result"):
            with ready:
                slot = results.get(str(body.get("id")))
                accepted = bool(
                    slot and slot["page"] == active_page == body.get("page", "legacy") and not slot["event"].is_set()
                )
                if accepted and self.path == "/api/ack":
                    accepted = not slot["acked"]
                    slot["acked"] = True
                elif accepted:
                    slot["body"] = body
                    slot["event"].set()
            return self._json(200, {"ok": accepted})
        if self.path == "/api/cmd":
            cmd, args, timeout = body.get("cmd"), body.get("args") or {}, body.get("timeout", 30)
            if not isinstance(cmd, str) or not isinstance(args, dict) or type(timeout) not in (int, float) or not 0 < timeout <= 3600:
                return self._json(400, {"error": "expected cmd, args and a timeout of up to 3600 seconds"})
            return self._json(200, dispatch(cmd, args, timeout))
        return self._json(404, {"error": "not found"})


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # the page asks for about 40 files at once; the usual line of 5 can overflow and leave the page blank
    allow_reuse_address = os.name != "nt"  # on Windows this would let two servers share the port

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], ConnectionError):  # a page that was closed or reloaded is not an error
            super().handle_error(request, client_address)

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


owner = False
told = False
# straight to this computer, even where a proxy is set up for the internet
direct = urllib.request.build_opener(urllib.request.ProxyHandler({})).open


def not_saved(why: OSError) -> None:
    """Say once that the memory file cannot be written. The browser still keeps its own copy."""
    global told
    if not told:
        told = True
        print(f"What Ori learns could not be saved in {BRAIN_FILE.parent} ({why.strerror}). Your browser still remembers it. "
              "To save it here too, move this folder somewhere you can write to, like Documents.", file=sys.stderr)


def ori_is_there() -> bool:
    """True when whatever is already using the port is another copy of this server."""
    try:
        with direct(f"http://{HOST}:{PORT}/api/status", timeout=3) as resp:
            status = json.loads(resp.read(4096))
        return isinstance(status, dict) and "page_connected" in status
    except (OSError, ValueError, http.client.HTTPException):
        return False


def start_http() -> bool:
    global owner
    try:
        srv = Server((HOST, PORT), Handler)
    except OSError:
        return False
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    owner = True
    return True


def call(cmd: str, args: dict | None = None, timeout: float = 30) -> dict:
    args = {k: v for k, v in (args or {}).items() if v is not None}
    if owner or start_http():
        r = dispatch(cmd, args, timeout)
    else:
        req = urllib.request.Request(
            f"http://{HOST}:{PORT}/api/cmd",
            headers={"Content-Type": "application/json"},
            data=json.dumps({"cmd": cmd, "args": args, "timeout": timeout}).encode(),
        )
        try:
            with direct(req, timeout=timeout + 5) as resp:
                r = json.loads(resp.read())
        except (OSError, ValueError, http.client.HTTPException):
            raise CommandError(f"Port {PORT} is being used by something that is not answering as Ori. Close it, or set ORI_SIM_PORT to a free port.") from None
    if not r.get("ok"):
        raise CommandError(r.get("error", "sim command failed"))
    return r["result"]


def find_port(ports) -> str | None:
    """Settle on a port. "mine" when this program now serves the sim there, "running" when an Ori was already there.
    A port that some other program is using is stepped over, the same way every time, so that a page and an AI find each other."""
    global PORT, URL
    for PORT in ports:
        URL = f"http://{HOST}:{PORT}/sim.html"
        if start_http():
            return "mine"
        if ori_is_there():
            return "running"
    return None


# ---- how an AI's app starts this program: shown on the page, ready to copy
COMMAND, SCRIPT = (str(p).replace("\\", "/") if os.name == "nt" else str(p) for p in (Path(sys.executable).absolute(), Path(__file__).resolve()))


def how_to_start() -> list[str]:
    return [SCRIPT, "--port", str(PORT)] if own_port else [SCRIPT]


def claude_file() -> bytes:
    """An extension file for the Claude desktop app (https://github.com/modelcontextprotocol/mcpb). It only says where this folder is."""
    manifest = {
        "manifest_version": "0.3",
        "name": "ori",
        "display_name": "Ori",
        "version": VERSION,
        "description": "A simulated body in a cabin in the woods: walk, sit, reach, look and feel.",
        "long_description": f"This runs Ori from the folder it was opened in, {ROOT}. If you move that folder, get this file again from the sim and install it again.",
        "author": {"name": "Zack Brooks"},
        "license": "MIT",
        "server": {"type": "binary", "entry_point": "README.txt", "mcp_config": {"command": COMMAND, "args": how_to_start(), "env": {}}},
        "tools": [{"name": c.name, "description": c.card["description"].split("\n")[0]} for c in mcp.commands.values()],
        "compatibility": {"platforms": [sys.platform]},
    }
    file = io.BytesIO()
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, indent=2))
        z.writestr("README.txt", f"This connects the Claude desktop app to the Ori sim in {ROOT}\n")
    return file.getvalue()


VERSION = "1.0.2"
own_port = False      # True when a port was asked for, so an AI has to be told about it too
mcp = Mcp("ori", "Ori", VERSION, "")
command = mcp.command


@command
def sim_status() -> dict:
    """Whether the sim page is open and connected, and its address."""
    if owner or start_http():
        return bridge_status()
    try:
        with direct(f"http://{HOST}:{PORT}/api/status", timeout=5) as resp:
            return json.loads(resp.read())
    except (OSError, ValueError, http.client.HTTPException):
        return {"page_connected": False, "page_id": None, "url": URL}


@command
def open_sim() -> str:
    """Open the sim page in the person's usual browser, unless it is already open somewhere. If you have a browser of your own that they can see, you can open the address from sim_status there instead."""
    if sim_status().get("page_connected"):
        return f"The sim is already open at {URL}. Only one page is used at a time, so this one stays."
    webbrowser.open(URL)
    return f"Opened {URL} in the browser. It takes a few seconds to load, and it has to stay in view: a browser pauses a page that is covered."


@command
def walk(speed_mps: float = 0.9, distance_m: float | None = None, wait: bool = False) -> dict:
    """Walk forward at speed_mps (0.2 to 1.4). Optionally stop after distance_m."""
    return call("walk", {"speed": speed_mps, "distance_m": distance_m, "wait": wait}, timeout=75)


@command
def stop() -> dict:
    """Stop whatever is going on: a walk, sitting down, picking something up, a hug, feeding the ducks or warming hands. Works while another command is still running."""
    return call("stop")


@command
def turn(degrees: float, wait: bool = True) -> dict:
    """Turn in place by degrees (positive = left, negative = right)."""
    return call("turn", {"degrees": degrees, "wait": wait})


@command
def face(heading_deg: float, wait: bool = True) -> dict:
    """Turn to face an absolute world heading in degrees."""
    return call("face", {"heading_deg": heading_deg, "wait": wait})


@command
def go_to(x_m: float, z_m: float, speed_mps: float = 0.9, wait: bool = True) -> dict:
    """Walk to world coordinates (x_m, z_m)."""
    return call("go_to", {"x_m": x_m, "z_m": z_m, "speed": speed_mps, "wait": wait}, timeout=75)


@command
def back_up(steps: int = 1, distance_m: float = 0.28) -> dict:
    """Take one or more steps straight backward."""
    return call("back_up", {"steps": steps, "distance_m": distance_m})


@command
def cabin_go(to: str) -> dict:
    """Walk through the cabin doors to a room: porch, living room, bedroom, workshop, kitchen, clearing, gazebo, firepit, lake dock, steps, front door."""
    return call("cabin_go", {"to": to}, timeout=240)


@command
def sit(chair: int | str = 0, instant: bool = False) -> dict:
    """Sit in a chair or sofa (0/1 for porch rockers, or 'porch near', 'porch far', 'sofa left', 'sofa right', 'armchair', 'recliner', 'gazebo', or 'gazebo 1' to 'gazebo 6' on the gazebo's benches, 'firepit', or 'firepit 1' to 'firepit 4' in the chairs round the fire)."""
    return call("sit", {"chair": chair, "instant": instant}, timeout=240)


@command
def lie_down(instant: bool = False) -> dict:
    """Lie down on Ori's side of the cabin bed. There is room for a companion on the other side: with both lying down, their hand comes to rest on Ori's, and feel() has it under bed.beside_me and, from their side, companion.in_bed."""
    return call("lie_down", {"instant": instant}, timeout=120)


@command
def stand_up() -> dict:
    """Stand back up from a chair or from lying on the bed."""
    return call("stand_up")


@command
def wave(seconds: float = 2.5) -> dict:
    """Wave for the given duration."""
    return call("wave", {"seconds": seconds})


@command
def crouch(amount: float = 0.5) -> dict:
    """Crouch between 0 (standing) and 1 (full crouch)."""
    return call("crouch", {"amount": amount})


@command
def look(
    degrees: float | None = None,
    down_deg: float | None = None,
    at_x: float | None = None,
    at_y: float | None = None,
    at_z: float | None = None,
    prop_id: int | None = None,
    auto: bool | None = None,
) -> dict:
    """Turn the head and eyes toward a direction, world point, prop, or return to automatic gaze."""
    return call("look", {"degrees": degrees, "down_deg": down_deg, "at_x": at_x, "at_y": at_y, "at_z": at_z, "prop_id": prop_id, "auto": auto})


@command
def set_room(room: Literal["grid", "bedroom", "workshop", "forest", "porch"] | None = None) -> dict:
    """Switch environment, or query it when omitted. porch is the whole cabin and its grounds; forest is the woods alone; grid is the empty blueprint floor; bedroom and workshop are single rooms on the grid."""
    return call("set_room", {"room": room})


@command
def firepit(lit: bool | None = None) -> dict:
    """Light the firepit in the clearing (lit=true), put it out (lit=false), or leave lit out to read the flames, the stones and the heat on Ori's skin."""
    return call("firepit", {"lit": lit})


@command
def warm_hands(seconds: float = 14) -> dict:
    """Take a chair at the lit firepit (if not already in one), lean in and hold both palms out to the fire. Returns how warm the hands got; Ori draws back by itself if the heat starts to sting."""
    return call("warm_hands", {"seconds": seconds}, timeout=210)


@command
def toast_marshmallow(done: Literal["golden", "dark", "burnt"] = "golden", share: bool = True) -> dict:
    """Toast a marshmallow over the firepit: take the stick, hold it by the coals, and turn the palest side to the heat until it is done ("golden", "dark" or "burnt"). Takes a minute or two.
    Ori does not eat, so with share=true it then holds the marshmallow out to a companion in the next chair, who may take it."""
    return call("toast_marshmallow", {"done": done, "share": share}, timeout=330)


@command
def feed_ducks(handfuls: int = 3) -> dict:
    """Walk out on the lake dock and throw floating feed to the mallards from the pail at the end, a handful at a time (1 to 8). Returns how many ducks came and how much they ate.
    Being fed makes them bolder for a while: the more they get, the sooner they swim over when someone stands there."""
    return call("feed_ducks", {"handfuls": handfuls}, timeout=300)


@command
def hold_coffee(seconds: float = 25) -> dict:
    """Pick up the mug of coffee on the porch table and hold it in both hands: sits in a free porch chair first if I am not in one, closes a hand round the mug, rests the other under it, holds it (3 to 600 seconds), then sets it back. I do not drink it.
    During it, feel() reports the mug's heat and grip in each hand from real contact, under coffee and hands. stop() or put_down() sets it back early. The coffee cools for real, faster in the cold, and a fresh cup is poured when nobody is looking."""
    return call("hold_coffee", {"seconds": seconds}, timeout=min(900, 240 + max(0, seconds)))


@command
def hug(seconds: float = 7) -> dict:
    """Walk over to the companion who is out and hug them: arms open, step in, hold (3 to 60 seconds), let go, step back. Needs a companion out and empty hands; stop() lets go early.
    During it, feel() reports the hug from real contact: total force, area, where each part of them presses, their warmth and their breathing. Returns how long it lasted and the most that pressed."""
    return call("hug", {"seconds": seconds}, timeout=240)


@command
def weather(
    rain: str | float | None = None,
    wind_m_s: float | None = None,
    wind_from_deg: float | None = None,
    clouds: float | None = None,
    snow: str | float | None = None,
    snow_depth_in: float | None = None,
    air_f: float | None = None,
) -> dict:
    """Set the weather, or read it when called with nothing: what is falling, what lies on the ground and what it does to each part of the body.

    rain: 'clear', 'drizzle', 'light', 'moderate', 'heavy', 'downpour' or mm an hour. 'clear' also ends a cold spell: the air warms up and any snow melts.
    snow: 'flurries', 'light', 'moderate', 'heavy', 'storm', inches of new snow an hour (0 to 4), or 'off' for cold clear air, which keeps the snow (strong sun can still melt it slowly).
    snow_depth_in: start with this much snow already lying (0 to 9.8), also under rain. 0 together with rain='clear' takes it away at once instead of letting it melt.
    air_f: air temperature. Snow needs 35 F or colder; left out it is 28 F by day and colder after dark.
    Snow lying on the ground builds, settles and melts 20 times faster than real time. Everything on the skin is real time.
    """
    return call("weather", {"rain": rain, "wind_m_s": wind_m_s, "wind_from_deg": wind_from_deg, "clouds": clouds, "snow": snow, "snow_depth_in": snow_depth_in, "air_f": air_f})


@command
def time_of_day(time: Literal["day", "dusk", "night"] | None = None) -> dict:
    """Set or query day, dusk, or night."""
    return call("time_of_day", {"time": time})


@command
def sun(
    elevation_deg: float | None = None,
    from_deg: float | None = None,
    direct_W_m2: float | None = None,
    clouds: float | None = None,
    air_c: float | None = None,
) -> dict:
    """Set or query sun angle, intensity, clouds, and ambient air temperature."""
    return call("sun", {"elevation_deg": elevation_deg, "from_deg": from_deg, "direct_W_m2": direct_W_m2, "clouds": clouds, "air_c": air_c})


@command
def ambient(on: bool | None = None, volume: float | None = None) -> dict:
    """Toggle or adjust procedural ambient audio (wind, birds, rain, hearth)."""
    return call("ambient", {"on": on, "volume": volume})


@command
def set_layer(layer: Literal["frame", "drive", "nerves", "sensors", "shell", "skin"] = "skin") -> dict:
    """Set the visible ORI-001 build layer."""
    return call("layer", {"layer": layer})


@command
def set_camera(view: Literal["follow", "side", "front", "top", "close", "free", "eyes"] = "follow") -> dict:
    """Switch camera view."""
    return call("camera", {"view": view})


@command
def place_camera(
    forward_m: float | None = None,
    left_m: float | None = None,
    up_m: float | None = None,
    of: Literal["ori", "companion"] = "ori",
    look_at: Literal["ori", "ori face", "companion", "companion face", "tv", "firepit", "gazebo", "ducks"] | None = None,
    x_m: float | None = None,
    y_m: float | None = None,
    z_m: float | None = None,
    at_x: float | None = None,
    at_y: float | None = None,
    at_z: float | None = None,
) -> dict:
    """Put the camera anywhere and point it at something, for example before a screenshot.

    Where: forward_m, left_m and up_m from Ori (or from the companion with of="companion"), measured from the feet along the way they face. Or a world point x_m, z_m and y_m (height).
    What it looks at: look_at, or a world point at_x, at_y, at_z. Left out, whoever 'of' names.
    A close portrait: forward_m=0.9, left_m=0.3, up_m=1.65, look_at="ori face". clear_view says whether a wall, a door or the roof is in the way.
    The camera stays there until it is moved or set_camera picks a view."""
    return call("place_camera", {"forward_m": forward_m, "left_m": left_m, "up_m": up_m, "of": of, "look_at": look_at, "x_m": x_m, "y_m": y_m, "z_m": z_m, "at_x": at_x, "at_y": at_y, "at_z": at_z})


@command
def look_around() -> dict:
    """What is around Ori, in one answer: where it is and what it is doing, what each hand holds, who is out and how far away, the weather, and what is near (seats and whether they are free, the bed, the television, the firepit, ducks, props), each with its distance and direction. A good first call."""
    return call("look_around")


@command
def tv(channel: str | int | None = None) -> dict:
    """Change the channel on the living room television: "documentary", "nature", "night sky" or "next". Without a channel, says what is on. Ori watches from the sofa or the armchair."""
    return call("tv", {"channel": channel})


@command
def reset() -> dict:
    """Reset Ori to standing home pose."""
    return call("reset")


@command
def get_state() -> dict:
    """Return current position, heading, posture and speed, and which room and part of the cabin grounds Ori is in."""
    return call("state")


@command
def get_skeleton() -> dict:
    """Return current joint world positions and angles."""
    return call("skeleton")


@command
def get_up() -> dict:
    """Stand back up from a fall, chair, or bed."""
    return call("get_up")


@command
def mouth(open: float | None = None, wide: float | None = None, smile: float | None = None) -> dict:
    """Set Ori's vocal aperture shape (open 0..1, wide -1..1, smile -1..1)."""
    return call("mouth", {"open": open, "wide": wide, "smile": smile})


@command
def speak(text: str, wps: float = 3.2) -> dict:
    """Animate Ori's vocal aperture with phoneme-to-viseme lip motion for the given text."""
    return call("speak", {"text": text, "wps": wps})


@command
def set_physics(balance_overlay: bool | None = None) -> dict:
    """Show or hide the balance overlay (support area and balance point on the floor), and read the physics settings."""
    return call("physics", {"balance_overlay": balance_overlay})


@command
def list_objects() -> list:
    """List spawned obstacles."""
    return call("objects")


@command
def clear_objects() -> dict:
    """Clear spawned obstacles."""
    return call("clear_objects")


@command
def spawn_prop(kind: Literal["ball", "cube", "cup", "bottle"] = "cup", ahead_m: float = 0.6, left_m: float = 0.0) -> dict:
    """Spawn a grabbable prop."""
    return call("spawn_prop", {"kind": kind, "ahead_m": ahead_m, "left_m": left_m})


@command
def pick_up(prop_id: int | None = None, hand: Literal["left", "right"] | None = None) -> dict:
    """Walk to a prop, pick it up and step back. Without prop_id, the nearest one."""
    return call("pick_up", {"prop_id": prop_id, "hand": hand}, timeout=180)


@command
def put_down(hand: Literal["left", "right"] | None = None, x_m: float | None = None, z_m: float | None = None) -> dict:
    """Set down a held prop: on the table in front, or at x_m, z_m."""
    return call("put_down", {"hand": hand, "x_m": x_m, "z_m": z_m}, timeout=180)


@command
def drop(hand: Literal["left", "right"] | None = None) -> dict:
    """Drop a held prop."""
    return call("drop", {"hand": hand})


@command
def list_props() -> list:
    """List active props."""
    return call("props")


@command
def clear_props() -> dict:
    """Remove all spawned props."""
    return call("clear_props")


@command
def set_joints(joints: dict[str, dict[str, float]], seconds: float = 0.5, wait: bool = True) -> dict:
    """Hold joints at angles in degrees, for example {"left_elbow": {"x": 60}, "neck": {"y": 20}}. Axes are x (bend forward), y (twist) and z (sideways). A wrong joint name returns the full list. release_joints lets go."""
    return call("set_joints", {"joints": joints, "seconds": seconds, "wait": wait})


@command
def release_joints(names: list[str] | None = None, seconds: float = 0.5) -> dict:
    """Release overridden joints back to natural posture."""
    return call("release_joints", {"names": names or "all", "seconds": seconds})


@command
def reach(
    hand: Literal["left", "right"],
    forward_m: float = 0.4,
    left_m: float = 0.0,
    up_m: float = 1.2,
    seconds: float = 0.6,
    wait: bool = True,
    follow_body: bool = False,
) -> dict:
    """Reach a hand to a body-frame target."""
    return call("reach", {"hand": hand, "forward_m": forward_m, "left_m": left_m, "up_m": up_m, "seconds": seconds, "wait": wait, "follow_body": follow_body})


@command
def set_fingers(
    hand: Literal["left", "right", "both"] = "both",
    pose: Literal["open", "relaxed", "fist", "point", "pinch"] | None = None,
    curl: float | dict[str, float] | None = None,
    spread: float | None = None,
    seconds: float = 0.4,
) -> dict:
    """Set finger pose or curl values."""
    return call("fingers", {"hand": hand, "pose": pose, "curl": curl, "spread": spread, "seconds": seconds})


@command
def soles() -> dict:
    """Read foot sole texture, ground contact, load, and temperature."""
    return call("soles")


@command
def feel(seconds: float = 0, samples: int = 8, ahead: bool = False, during: str | None = None, args: dict | None = None) -> dict:
    """Read the senses (hands, feet, skin contact, inner ear, joint effort, breath, heat). how_it_feels says it in words, picked from the same readings; the rest is the numbers. seconds looks back that long (or forward with ahead=true). during='walk' with args runs that command and reports what was felt while it ran."""
    return call("feel", {"seconds": seconds, "samples": samples, "ahead": ahead, "during": during, "args": args}, timeout=300 if during else 60)


@command
def screenshot() -> list:
    """Capture a JPEG screenshot from the simulator viewport."""
    r = call("screenshot")
    img = base64.b64decode(r.pop("image").split(",", 1)[1])
    return [Image(data=img, format="jpeg"), json.dumps(r)]


@command
def watch(seconds: float = 3, frames: int = 8, during: str | None = None, args: dict | None = None) -> list:
    """See through Ori's eyes: a strip of pictures over the next seconds, or while running the command named in during."""
    r = call("watch", {"seconds": seconds, "frames": frames, "during": during, "args": args}, timeout=300 if during else 60)
    img = base64.b64decode(r.pop("image").split(",", 1)[1])
    return [Image(data=img, format="jpeg"), json.dumps(r)]


@command
def run_script(steps: list[dict], wait: bool = True) -> dict:
    """Run commands in order. Each step is {"cmd": name, "args": {...}, "continue_on_error": false}; cmd "sleep" takes args {"seconds": n}. wait=false returns a script_id at once."""
    return call("script", {"steps": steps, "wait": wait}, timeout=300 if wait else 30)


@command
def script_status(script_id: str) -> dict:
    """Progress of a script started with wait=false."""
    return call("script_status", {"script_id": script_id})


@command
def step(foot: Literal["left", "right"] = "left", forward_m: float = 0.3, left_m: float = 0.0, seconds: float = 0.5) -> dict:
    """Take one deliberate step with one foot."""
    return call("step", {"foot": foot, "forward_m": forward_m, "left_m": left_m, "seconds": seconds})


@command
def place_palm(hand: Literal["left", "right"], forward_m: float, left_m: float, up_m: float, normal: dict | None = None, knuckles: dict | None = None, follow_body: bool = False, seconds: float = 0.6) -> dict:
    """Put a palm at a body-relative point. normal (the way the palm faces, down if omitted) and knuckles (the way the fingers point, forward if omitted) are directions like {"forward": 0, "left": 0, "up": -1}."""
    return call("place_palm", {"hand": hand, "forward_m": forward_m, "left_m": left_m, "up_m": up_m, "normal": normal, "knuckles": knuckles, "follow_body": follow_body, "seconds": seconds})


@command
def keyframes(frames: list[dict], loops: int = 1) -> dict:
    """Play joint poses in order. Each frame is {"joints": {"left_elbow": {"x": 60}}, "seconds": 0.5, "hold": 0, "release": [...]}, with joints as in set_joints."""
    return call("keyframes", {"frames": frames, "loops": loops}, timeout=120)


@command
def breathe(on: bool | None = None, rate_per_min: float | None = None, depth_mm: float | None = None) -> dict:
    """Set or query breathing."""
    return call("breathe", {"on": on, "rate_per_min": rate_per_min, "depth_mm": depth_mm})


@command
def aim_thumb(hand: Literal["left", "right"], axis: dict, pad: dict | None = None, seconds: float = 0.3) -> dict:
    """Point a thumb along a direction like {"forward": 1, "left": 0, "up": 0}; pad sets which way its pad faces."""
    return call("aim_thumb", {"hand": hand, "axis": axis, "pad": pad, "seconds": seconds})


@command
def grip_prop(hand: Literal["left", "right"], prop_id: int, action: Literal["inspect", "approach", "hold", "release"] = "inspect") -> dict:
    """Manual control of a hand on a prop: inspect the contacts, approach, hold, or release."""
    return call("grip_prop", {"hand": hand, "prop_id": prop_id, "action": action})


@command
def skin_water() -> dict:
    """How wet each part of the skin is, from rain or melted snow."""
    return call("skin_water")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="public-sim server and MCP bridge")
    ap.add_argument("--serve-only", action="store_true", help="Serve the page only, without MCP stdio")
    ap.add_argument("--port", type=int, help="Port to use (default 8772)")
    ap.add_argument("--open", action="store_true", help="Open the browser when using --serve-only")
    args = ap.parse_args()
    if args.port:
        PORT = args.port
    wanted, own_port = PORT, bool(args.port) or "ORI_SIM_PORT" in os.environ
    # with no port asked for, step past one that another program is using
    ports = [wanted] if own_port else range(wanted, wanted + 10)
    if args.serve_only:
        found = find_port(ports)
        if not found:
            sys.exit(f"Port {wanted} is being used by another program. Close it, or choose another with --port.")
        if found == "running":
            print(f"Ori is already running at {URL}, so this opens the same one. You can close this window.")
        else:
            print(f"Ori is at {URL}")
            print("To connect an AI, click CONNECT YOUR AI in the top right corner of the page.", flush=True)
        if args.open:
            webbrowser.open(URL)
        try:
            while found == "mine":
                time.sleep(1)
        except KeyboardInterrupt:
            pass
    else:
        find_port(ports)
        mcp.instructions = (
            f"Ori is a simulated body in a cabin in the woods, shown on a page at {URL}. The page has to be open in a browser and in view: open_sim opens it if it is not. "
            "You can walk, turn, go from room to room, sit, lie down, crouch, wave, move single joints, hands and fingers, handle props, change the weather and the time of day, "
            "place the camera, read every sense and take screenshots. Start with look_around. "
            "Commands run side by side: feel, screenshot and stop work while a longer one is still going. There is no chat on the page, so talk with the person here."
        )
        mcp.run()
