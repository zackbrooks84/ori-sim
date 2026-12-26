// The body answers to whatever name people give it. The sim itself stays ORI.
// Only what is shown changes: inside the code, and in what the companions have learned, it is still 'Ori'.
export const FIRST_NAME = 'Ori', LONGEST = 16;

export function tidyName(text) {
  const t = String(text ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...t].slice(0, LONGEST).join('').trim() || FIRST_NAME;
}

export function createBotName(store, key) {
  const B = { name: tidyName(store.getItem(key)), after: [] }, pages = [];
  B.upper = () => B.name.toLocaleUpperCase();
  // any words meant for people, with the name put in (ORI-001 is the model number and stays)
  B.in = text => B.name === FIRST_NAME ? String(text) : String(text).replace(/\bOri\b/g, () => B.name).replace(/\bORI\b(?!-\d)/g, () => B.upper());
  B.html = text => B.in(text).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  // the words written straight into the page: remember how each one read, then put the name in
  B.page = (root, except) => {
    const skip = n => except.some(q => (n.nodeType === 1 ? n : n.parentElement)?.closest(q));
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (skip(n) || /^(SCRIPT|STYLE)$/.test((n.nodeType === 1 ? n : n.parentElement)?.tagName)) continue;
      if (n.nodeType === 3) { if (/\b(Ori|ORI)\b(?!-\d)/.test(n.data)) pages.push({ get: () => n.data, set: t => { n.data = t; }, first: n.data, last: n.data }); }
      else for (const a of ['title', 'aria-label']) { const v = n.getAttribute(a); if (v && /\b(Ori|ORI)\b(?!-\d)/.test(v)) pages.push({ get: () => n.getAttribute(a), set: t => n.setAttribute(a, t), first: v, last: v }); }
    }
    show();
  };
  function show() {
    for (const p of pages) if (p.get() === p.last) { p.last = B.in(p.first); p.set(p.last); }      // (something else has rewritten it since: leave it be)
    for (const f of B.after) f();
  }
  B.set = text => {
    const name = tidyName(text); if (name === B.name) return B.name;
    B.name = name; if (name === FIRST_NAME) store.removeItem(key); else store.setItem(key, name);
    show(); return name;
  };

  // RENAME turns the button itself into a box to type in. Enter or clicking away keeps it, Escape leaves it as it was, empty goes back to Ori.
  B.editor = (button, opener) => {
    const box = document.createElement('input');
    Object.assign(box, { type: 'text', id: 'botName', hidden: true, spellcheck: false, autocomplete: 'off', placeholder: FIRST_NAME });
    box.setAttribute('aria-label', 'Name'); box.title = 'Type a name and press Enter. Leave it empty to go back to ' + FIRST_NAME + '.';
    button.after(box);
    const close = keep => { if (box.hidden) return; box.hidden = true; button.hidden = false; if (keep) B.set(box.value); };
    const open = () => { if (!box.hidden) return close(true); box.value = B.name === FIRST_NAME ? '' : B.name; button.hidden = true; box.hidden = false; box.focus(); box.select(); };
    box.addEventListener('input', () => { const c = [...box.value]; if (c.length > LONGEST) box.value = c.slice(0, LONGEST).join(''); });
    box.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); close(true); opener.focus(); } else if (e.key === 'Escape') { close(false); opener.focus(); } });
    box.addEventListener('blur', () => close(true));
    opener.addEventListener('pointerdown', e => { if (!box.hidden) e.preventDefault(); });      // so the click that closes it does not open it again
    opener.addEventListener('click', open); button.addEventListener('dblclick', open);
  };
  return B;
}
