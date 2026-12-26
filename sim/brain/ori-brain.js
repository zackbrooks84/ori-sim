// The learning brain behind AUTONOMY, for Ori and for the companions.
//
// No behaviour is written by hand. Every weight starts random and is shaped
// only by what happens to the one who has it.
//
//   senses + short-term memory -> feelings net -> for every choice: how good do I expect this to turn out, feeling like I do now?
//   senses + a choice          -> world model  -> what do I expect to sense afterwards?
//
// Choosing: the better a choice is expected to turn out, the more likely it is. Never certain, so nothing is ever closed off.
//
// Learning, after every choice:
//   the moment (how it was, what I did, how it turned out) goes into memory,
//   and then a handful of remembered moments are gone over again, old and new.
//   Because each one keeps how I felt at the time, "the pad is good" becomes
//   "the pad is good when I am low". (Soft Q-learning with experience replay.)
//   How it turned out = need relief (needs.js) + a little curiosity: moments the
//   world model still cannot predict are interesting, and stop being so once it can.
//
// Memories are saved with the weights, so the old ones go on being gone over after a restart.
//
// Pure JS, no dependencies, runs in the browser or in Node.

export const BRAIN_VERSION = 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Dense {
  constructor(nIn, nOut, rng, gain = 1) {
    this.nIn = nIn;
    this.nOut = nOut;
    this.W = new Float64Array(nIn * nOut);
    this.b = new Float64Array(nOut);
    const lim = gain * Math.sqrt(6 / (nIn + nOut));
    for (let i = 0; i < this.W.length; i++) this.W[i] = (rng() * 2 - 1) * lim;
    this.gW = new Float64Array(this.W.length);
    this.gb = new Float64Array(nOut);
    this.mW = new Float64Array(this.W.length);
    this.vW = new Float64Array(this.W.length);
    this.mb = new Float64Array(nOut);
    this.vb = new Float64Array(nOut);
  }

  forward(x, out = new Float64Array(this.nOut)) {
    const { W, b, nIn, nOut } = this;
    for (let o = 0; o < nOut; o++) {
      let s = b[o];
      const r = o * nIn;
      for (let i = 0; i < nIn; i++) s += W[r + i] * x[i];
      out[o] = s;
    }
    return out;
  }

  // Accumulates parameter gradients; adds input gradient into gIn if given.
  backward(x, gOut, gIn = null) {
    const { W, gW, gb, nIn, nOut } = this;
    for (let o = 0; o < nOut; o++) {
      const g = gOut[o];
      if (g === 0) continue;
      gb[o] += g;
      const r = o * nIn;
      for (let i = 0; i < nIn; i++) {
        gW[r + i] += g * x[i];
        if (gIn) gIn[i] += W[r + i] * g;
      }
    }
    return gIn;
  }

  zeroGrad() { this.gW.fill(0); this.gb.fill(0); }

  adam(lr, t, scale, b1 = 0.9, b2 = 0.999, eps = 1e-8) {
    const c1 = 1 - b1 ** t, c2 = 1 - b2 ** t;
    const upd = (p, g, m, v) => {
      for (let i = 0; i < p.length; i++) {
        const gi = g[i] * scale;
        m[i] = b1 * m[i] + (1 - b1) * gi;
        v[i] = b2 * v[i] + (1 - b2) * gi * gi;
        p[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + eps);
      }
    };
    upd(this.W, this.gW, this.mW, this.vW);
    upd(this.b, this.gb, this.mb, this.vb);
  }
}

const DEFAULTS = {
  hidden: 64,          // units in the feelings net
  modelHidden: 48,     // units in the world model
  seed: 1,
  lr: 0.002,
  gamma: 0.9,          // how much what comes next counts, per 20 seconds
  temperature: 0.15,   // how much better a choice has to feel before it stands out
  curiosity: 0.1,      // how much the unexpected counts beside need relief
  memory: 3000,        // moments kept while running
  saved: 700,          // moments kept in the saved file
  batch: 32,           // moments gone over at a time
  passes: 4,           // times that happens after each choice
  follow: 0.05,        // how quickly the steady copy, used to judge what comes next, follows
  varFloor: 1e-2,
};
const BEAT = 20;       // seconds that count as one step ahead

export class OriBrain {
  constructor(opts = {}) {
    const o = { ...DEFAULTS, ...opts };
    if (!o.inputNames?.length || !o.actionNames?.length) throw new Error('OriBrain needs inputNames and actionNames');
    this.opts = o;
    this.inputNames = [...o.inputNames];
    this.actionNames = [...o.actionNames];
    const D = this.D = this.inputNames.length, A = this.A = this.actionNames.length, H = this.H = o.hidden;
    this.rng = mulberry32(o.seed);
    this.enc = new Dense(D, H, this.rng);
    this.out = new Dense(H, A, this.rng, 0.05);
    this.wm1 = new Dense(D + A, o.modelHidden, this.rng);
    this.wm2 = new Dense(o.modelHidden, D, this.rng, 0.05);
    this.layers = [this.enc, this.out, this.wm1, this.wm2];
    this.steady = [new Dense(D, H, this.rng), new Dense(H, A, this.rng)];
    this._settle(1);
    this.ctx = new Float64Array(H);       // the feelings net's inner state at the last choice
    this.deltaVar = new Float64Array(D).fill(0.05);
    this.surpriseAvg = 1;
    this.moments = [];
    this.pending = null;
    this.adamT = 0;
    this.decisions = 0;
    this.updates = 0;
    this.last = null;
  }

  _settle(k) {
    [this.enc, this.out].forEach((L, i) => { const S = this.steady[i]; for (const p of ['W', 'b']) for (let j = 0; j < L[p].length; j++) S[p][j] += (L[p][j] - S[p][j]) * k; });
  }

  // how good each choice is expected to turn out
  _feel(x, [enc, out] = [this.enc, this.out]) {
    const h = enc.forward(x);
    for (let i = 0; i < h.length; i++) h[i] = Math.tanh(h[i]);
    return { h, q: out.forward(h) };
  }

  _probs(q, mask) {
    let max = -Infinity;
    for (let k = 0; k < this.A; k++) if (mask[k] && q[k] > max) max = q[k];
    if (max === -Infinity) throw new Error('no valid actions in mask');
    const p = new Float64Array(this.A);
    let sum = 0;
    for (let k = 0; k < this.A; k++) if (mask[k]) sum += p[k] = Math.exp((q[k] - max) / this.opts.temperature);
    for (let k = 0; k < this.A; k++) p[k] /= sum;
    return p;
  }

  _worth(x, mask) {
    const { q } = this._feel(x, this.steady), p = this._probs(q, mask);
    let v = 0;
    for (let k = 0; k < this.A; k++) v += p[k] * q[k];
    return v;
  }

  // what I expect each sense to change by
  _expect(x, a) {
    const u = new Float64Array(this.D + this.A);
    u.set(x, 0);
    u[this.D + a] = 1;
    const z = this.wm1.forward(u);
    for (let i = 0; i < z.length; i++) z[i] = Math.tanh(z[i]);
    return { u, z, d: this.wm2.forward(z) };
  }

  // Adds one remembered moment to the gradients. Returns how wrong the feelings net was about it.
  _goOver(m, n) {
    const { D, A } = this, o = this.opts;
    // the world model first: how surprising is this moment, still?
    const e = this._expect(m.x, m.a), g = new Float64Array(D);
    let s = 0;
    for (let i = 0; i < D; i++) {
      const w = 1 / this.deltaVar[i], err = e.d[i] - (m.x2[i] - m.x[i]);
      s += w * err * err;
      g[i] = Math.max(-3, Math.min(3, w * err)) / (n * D);
    }
    s = Math.min(4, s / D);
    const gz = this.wm2.backward(e.z, g, new Float64Array(e.z.length));
    for (let j = 0; j < gz.length; j++) gz[j] *= 1 - e.z[j] * e.z[j];
    this.wm1.backward(e.u, gz);
    const curious = o.curiosity * (s - this.surpriseAvg);
    this.surpriseAvg += 0.002 * (s - this.surpriseAvg);
    // then how good it turned out, and how things looked from there
    const target = m.r + curious + o.gamma ** (m.s / BEAT) * this._worth(m.x2, m.m2);
    const { h, q } = this._feel(m.x), off = q[m.a] - target, gq = new Float64Array(A);
    gq[m.a] = Math.max(-2, Math.min(2, off)) / n;
    const gh = this.out.backward(h, gq, new Float64Array(h.length));
    for (let i = 0; i < gh.length; i++) gh[i] *= 1 - h[i] * h[i];
    this.enc.backward(m.x, gh);
    return off;
  }

  _learn() {
    const o = this.opts, M = this.moments, now = M.at(-1);
    for (let i = 0; i < this.D; i++) { const d = now.x2[i] - now.x[i]; this.deltaVar[i] = Math.max(o.varFloor, this.deltaVar[i] + 0.01 * (d * d - this.deltaVar[i])); }
    let off = 0;
    for (let k = 0; k < o.passes; k++) {
      for (const L of this.layers) L.zeroGrad();
      for (let b = 0; b < o.batch; b++) { const e = this._goOver(b ? M[Math.floor(this.rng() * M.length)] : now, o.batch); if (!k && !b) off = e; }
      this.adamT++;
      for (const L of this.layers) L.adam(o.lr, this.adamT, 1);
      this._settle(o.follow);
    }
    this.updates++;
    return { needReward: now.r, off };
  }

  // when there are too many to keep: the latest ones, and of the older ones those that felt the strongest
  static keep(M, n) {
    if (M.length <= n) return M;
    const cut = M.length - Math.ceil(n / 2), old = M.slice(0, cut).map((m, i) => [Math.abs(m.r), i]).sort((a, b) => b[0] - a[0]).slice(0, Math.floor(n / 2)).map(e => e[1]).sort((a, b) => a - b);
    return [...old.map(i => M[i]), ...M.slice(cut)];
  }

  // ---------- public API ----------
  // One call per choice. Learns from how the last one turned out, then picks what to do now.
  // needReward comes from needs.js; seconds is how long ago the last choice was.
  step(obs, mask, needReward = 0, seconds = BEAT) {
    if (obs.length !== this.D) throw new Error(`expected ${this.D} senses, got ${obs.length}`);
    if (mask.length !== this.A) throw new Error(`expected mask of ${this.A}, got ${mask.length}`);
    // one bad reading must never get into the weights: a sense that is not a number counts as silent
    const x = Float64Array.from(obs, v => Number.isFinite(v) ? v : 0), m = Array.from(mask, Boolean);
    let learned = null;
    if (this.pending && Number.isFinite(needReward)) {
      this.moments.push({ x: this.pending.x, a: this.pending.a, r: Math.max(-10, Math.min(10, needReward)), s: Math.max(1, Math.min(300, Number.isFinite(seconds) ? seconds : BEAT)), x2: x, m2: m });
      if (this.moments.length > this.opts.memory) this.moments = OriBrain.keep(this.moments, Math.floor(this.opts.memory * 0.9));
      learned = this._learn();
    }
    const { h, q } = this._feel(x), probs = this._probs(q, m);
    let r = this.rng(), a = -1;
    for (let k = 0; k < this.A; k++) if (probs[k] > 0) { a = k; r -= probs[k]; if (r <= 0) break; }
    this.pending = { x, a };
    this.ctx = h;
    this.decisions++;
    this.last = { action: a, name: this.actionNames[a], probs: Array.from(probs), value: q[a], learned };
    return this.last;
  }

  // Someone else (a person or another AI) took over. Drop the open choice so
  // the brain never credits itself for an outcome it did not cause.
  interrupt() { this.pending = null; }

  // Look inside without changing anything: how good each choice looks, and what it is expected to change.
  explain(obs, mask) {
    const x = Float64Array.from(obs, v => Number.isFinite(v) ? v : 0), { q } = this._feel(x), p = this._probs(q, mask), named = f => Object.fromEntries(this.actionNames.map((n, i) => [n, f(i)]));
    return { probs: named(i => p[i]), feelings: named(i => q[i]),
      expectations: Object.fromEntries(this.actionNames.flatMap((n, a) => mask[a] ? [[n, Object.fromEntries(Array.from(this._expect(x, a).d, (d, i) => [this.inputNames[i], d]))]] : [])) };
  }

  paramCount() { return this.layers.reduce((s, L) => s + L.W.length + L.b.length, 0); }

  toJSON() {
    const { inputNames, actionNames } = this, short = x => Array.from(x, v => +v.toFixed(3)), M = OriBrain.keep(this.moments, this.opts.saved);
    return {
      version: BRAIN_VERSION, inputNames, actionNames, seed: this.opts.seed,
      layers: this.layers.map(L => ({ nIn: L.nIn, nOut: L.nOut, W: Array.from(L.W), b: Array.from(L.b) })),
      // one moment usually begins where the last one ended, so that is only written once
      moments: M.map((m, i) => ({ a: m.a, r: +m.r.toFixed(4), s: Math.round(m.s), m: m.m2.map(Number).join(''), x: short(m.x), ...(M[i + 1]?.x === m.x2 ? {} : { x2: short(m.x2) }) })),
      deltaVar: Array.from(this.deltaVar), surpriseAvg: this.surpriseAvg, decisions: this.decisions, updates: this.updates,
    };
  }

  // A body can gain new senses and new things to do without losing what it has learned: everything old keeps
  // its learned weights and memories, each new sense starts silent, and each new choice starts as an average one.
  static fromJSON(j, opts = {}) {
    if (j.version !== BRAIN_VERSION) throw new Error(`brain version ${j.version} does not match ${BRAIN_VERSION}`);
    const inputNames = opts.inputNames || j.inputNames, actionNames = opts.actionNames || j.actionNames, Do = j.inputNames.length, Ao = j.actionNames.length;
    if (!j.inputNames.every(n => inputNames.includes(n))) throw new Error('saved brain was trained on different senses');
    if (!j.actionNames.every(n => actionNames.includes(n))) throw new Error('saved brain was trained on different actions');
    const fine = list => Array.isArray(list) && list.every(Number.isFinite);
    if (![j.deltaVar, ...j.layers.flatMap(L => [L.W, L.b])].every(fine)) throw new Error('saved brain has damaged numbers');
    const b = new OriBrain({ seed: j.seed, ...opts, hidden: j.layers[0].nOut, modelHidden: j.layers[2].nOut, inputNames, actionNames });
    const D = b.D, A = b.A, at = j.inputNames.map(n => inputNames.indexOf(n)), atA = j.actionNames.map(n => actionNames.indexOf(n));
    const same = () => i => i, ins = i => at[i], acts = i => atA[i], both = i => i < Do ? at[i] : D + atA[i - Do];
    [[same(), ins], [acts, same()], [same(), both], [ins, same()]].forEach(([row, col], l) => {
      const S = j.layers[l], L = b.layers[l];
      if (S.W.length !== S.nIn * S.nOut || S.b.length !== S.nOut || (l === 0 || l === 2 ? S.nOut !== L.nOut : S.nIn !== L.nIn)) throw new Error('saved brain has a different shape');
      L.W.fill(0); L.b.fill(0);
      for (let o = 0; o < S.nOut; o++) { L.b[row(o)] = S.b[o]; for (let i = 0; i < S.nIn; i++) L.W[row(o) * L.nIn + col(i)] = S.W[o * S.nIn + i]; }
    });
    if (A > Ao) for (let a = 0; a < A; a++) if (!atA.includes(a)) {
      for (const o of atA) { b.out.b[a] += b.out.b[o] / Ao; for (let h = 0; h < b.H; h++) b.out.W[a * b.H + h] += b.out.W[o * b.H + h] / Ao; }
    }
    at.forEach((k, i) => { b.deltaVar[k] = j.deltaVar[i]; });
    const long = x => { const v = new Float64Array(D); at.forEach((k, i) => { v[k] = x[i]; }); return v; };
    let next = null;
    for (const m of (j.moments || []).slice().reverse()) {
      const x2 = m.x2 ? long(m.x2) : next, ok = x2 && fine(m.x) && m.x.length === Do && (!m.x2 || fine(m.x2)) && atA[m.a] != null && Number.isFinite(m.r) && Number.isFinite(m.s);
      next = ok ? long(m.x) : null;
      if (!ok) continue;
      const m2 = Array(A).fill(false); atA.forEach((k, i) => { m2[k] = m.m?.[i] === '1'; }); if (!m2.includes(true)) m2[0] = true;
      b.moments.unshift({ x: next, a: atA[m.a], r: m.r, s: m.s, x2, m2 });
    }
    b._settle(1);
    b.surpriseAvg = Number.isFinite(j.surpriseAvg) ? j.surpriseAvg : 1;
    b.decisions = j.decisions || 0;
    b.updates = j.updates || 0;
    return b;
  }

  // A saved brain if there is one that still fits, otherwise a new one. Never throws: a body without a mind is worse than a young one.
  static wake(saved, opts) {
    if (saved) try { return OriBrain.fromJSON(saved, opts); } catch (e) { console.warn('Starting a new brain:', e.message); }
    return new OriBrain(opts);
  }
}
