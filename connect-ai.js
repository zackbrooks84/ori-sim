// The card behind CONNECT YOUR AI: everything an AI's app needs to use this body, filled in for this computer.
// There is no chat in the sim. People talk to their AI in its own app, and that app starts sim_mcp/server.py by itself.

// A path the way a terminal wants it
const quoted = (s, win) => /^[\w@%+=:,./-]+$/.test(s) ? s : win ? `"${s}"` : `'${s.replace(/'/g, `'\\''`)}'`;

export function connectWords({ command, args, platform }) {
  const line = [command, ...args].map(s => quoted(s, platform === 'win32')).join(' ');
  return {
    message: `Please connect yourself to Ori, a simulated body on this computer that you can walk around, see through and feel with. It is a local MCP server that talks over stdio. It needs no packages, no keys and no internet.

name: ori
command: ${command}
arguments: ${args.join(' ')}

Add it to your own MCP settings for all my projects, not only this one, and leave any servers that are already there as they are.
In Claude Code: claude mcp add --scope user ori -- ${line}
In Codex: codex mcp add ori -- ${line}

Then check that it is there, and tell me if I have to restart you before you can use it. Once you are connected, call look_around and feel, and tell me where you are and what it is like. The sim is already open in my browser, so you don't have to open it.`,
    settings: JSON.stringify({ mcpServers: { ori: { command, args } } }, null, 2),
  };
}

export function createConnectCard({ sign }) {
  const box = document.createElement('dialog'); box.id = 'connect'; box.setAttribute('aria-labelledby', 'connectTitle');
  box.innerHTML = `
    <h2 id="connectTitle">CONNECT YOUR AI</h2>
    <p>There is no chat box in here. You keep talking to your AI in its own app, and it moves Ori from there. It has to be an app on this computer that can use MCP, which is how AIs work with other programs. An AI on a website or a phone can't reach this. Pick the one that fits yours:</p>
    <p class="now" role="status"></p>
    <div class="ways">
      <button type="button" data-copy="message">COPY THE MESSAGE</button>
      <div><b>Let your AI do it.</b> Paste this to one that can run commands or change files, like Claude Code, Codex or Cursor. It sets itself up.</div>
      <a href="/api/ori.mcpb" download="ori.mcpb" role="button">GET THE FILE</a>
      <div><b>Claude desktop app.</b> Open the file and press Install. If it won't open: Settings, Extensions, Advanced settings, Install Extension.</div>
      <button type="button" data-copy="settings">COPY THE SETTINGS</button>
      <div><b>Any other app.</b> Paste this where it keeps its MCP servers, then restart it. If it has some already, add only the "ori" part beside them.</div>
    </div>
    <details><summary>See what gets copied</summary><pre data-show="message" tabindex="0"></pre><pre data-show="settings" tabindex="0"></pre></details>
    <p>Then tell it: <b>"Look around and tell me how it feels."</b></p>
    <p>Keep this page in view, side by side with your AI. A browser pauses a page that is covered, and Ori with it. If you ever move Ori's folder, connect again from here.</p>
    <div class="foot"><button type="button" class="done">DONE</button></div>`;
  document.body.append(box);
  const now = box.querySelector('.now'), shown = k => box.querySelector(`[data-show="${k}"]`); let words = null, used = false;
  const tell = () => { now.textContent = used ? 'Your AI is connected.' : words ? '' : 'The small server has stopped. Start it again, then open this card.'; now.hidden = !now.textContent; };
  async function open() {
    words = null; try { words = connectWords(await (await fetch('/api/connect', { cache: 'no-store' })).json()); } catch {}
    for (const k of ['message', 'settings']) shown(k).textContent = words?.[k] || ''; for (const b of box.querySelectorAll('[data-copy]')) b.disabled = !words;
    tell(); if (!box.open) box.showModal();
  }
  for (const b of box.querySelectorAll('[data-copy]')) {
    const label = b.textContent;
    b.addEventListener('click', async () => {
      const text = shown(b.dataset.copy); let ok = true;
      try { await navigator.clipboard.writeText(text.textContent); }
      catch { box.querySelector('details').open = true; getSelection().selectAllChildren(text); ok = document.execCommand('copy'); }      // it stays selected, so Ctrl+C works even if this doesn't
      b.textContent = ok ? 'COPIED' : 'PRESS CTRL+C'; setTimeout(() => { b.textContent = label; }, 2500);
    });
  }
  box.querySelector('.done').addEventListener('click', () => box.close());
  box.addEventListener('click', e => { if (e.target === box) box.close(); });      // beside the card
  addEventListener('keydown', e => { if (box.open) e.stopImmediatePropagation(); }, true);      // W A S D are for the sim, not for this
  sign.addEventListener('click', () => { sign.blur(); open(); });
  return { open, set used(on) { if (on !== used) { used = on; tell(); } } };
}
