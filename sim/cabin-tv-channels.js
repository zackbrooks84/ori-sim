// Two more programmes for the cabin television, drawn the same way as the documentary:
// five parts of twelve seconds each. render(part, u, t): u runs 0..1 through the part, t is seconds.

export function createNatureShow(ctx, W, H, { sstep, drawChyron }) {
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const ridge = (y0, amp, f, ph, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, y0 - amp * (Math.sin(x * f + ph) * 0.6 + Math.sin(x * f * 2.3 + ph * 1.7) * 0.4));
    ctx.lineTo(W, H); ctx.fill(); };
  const sky = (a, b, c) => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(0.6, b); g.addColorStop(1, c); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  const trees = (y, n, h, col, seed) => { ctx.fillStyle = col; for (let i = 0; i < n; i++) { const x = rnd(seed + i) * W, s = h * (0.6 + 0.8 * rnd(seed + i + 50));
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x - s * 0.28, y); ctx.lineTo(x + s * 0.28, y); ctx.fill(); } };
  const parts = [
    (u, t) => { // dawn over the ridges
      sky('#1b2440', '#c9785a', '#f3c98b');
      const sy = 250 - 120 * sstep(0, 1, u);
      const g = ctx.createRadialGradient(330, sy, 4, 330, sy, 150); g.addColorStop(0, 'rgba(255,236,190,0.95)'); g.addColorStop(0.2, 'rgba(255,200,130,0.5)'); g.addColorStop(1, 'rgba(255,180,110,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ridge(232, 34, 0.011, 1.0, '#5d4f6b'); ridge(262, 26, 0.017, 2.4, '#3d3a52'); ridge(292, 18, 0.026, 4.1, '#22263a');
      ctx.fillStyle = 'rgba(240,220,200,0.14)'; for (let i = 0; i < 5; i++) ctx.fillRect(-80 + ((t * 9 + i * 170) % (W + 160)), 236 + i * 9, 150, 7);
      trees(318, 34, 34, '#10141f', 3);
      if (u < 0.6) { ctx.globalAlpha = sstep(0, 0.12, u) * sstep(0.6, 0.45, u); ctx.fillStyle = '#fff6e6'; ctx.textAlign = 'center';
        ctx.font = 'bold 34px Georgia, serif'; ctx.fillText('WILD HOURS', W / 2, 120); ctx.font = '14px Georgia, serif'; ctx.fillText('a day in the high forest', W / 2, 146); ctx.textAlign = 'left'; ctx.globalAlpha = 1; }
      else drawChyron('FIRST LIGHT', 'The ridge warms before the valley does', '#f3c98b');
    },
    (u, t) => { // the river
      sky('#27455a', '#3f7d8c', '#2c6170');
      for (let i = 0; i < 46; i++) { const y = 40 + i * 7, x = ((t * (26 + (i % 5) * 9) + i * 97) % (W + 200)) - 100; ctx.strokeStyle = `rgba(200,236,240,${0.10 + 0.12 * rnd(i)})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 40, y + 4 * Math.sin(t + i), x + 90, y); ctx.stroke(); }
      for (let i = 0; i < 5; i++) { const x = 90 + i * 118 + 10 * Math.sin(t * 0.7 + i), y = 150 + (i % 3) * 46 + 6 * Math.sin(t * 1.3 + i * 2), wag = 7 * Math.sin(t * 6 + i);
        ctx.fillStyle = 'rgba(30,48,52,0.75)'; ctx.beginPath(); ctx.ellipse(x, y, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x - 42, y - 8 + wag); ctx.lineTo(x - 42, y + 8 + wag); ctx.fill(); }
      ctx.fillStyle = '#16302a'; for (let i = 0; i < 26; i++) { const x = rnd(i + 9) * W, s = 26 + 30 * rnd(i + 20), sw = 4 * Math.sin(t * 1.4 + i);
        ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + sw, H - s * 0.6, x + sw * 2, H - s); ctx.lineTo(x + 4, H); ctx.fill(); }
      drawChyron('THE RIVER', 'Trout hold their place in the current, barely moving', '#7fd4dc');
    },
    (u, t) => { // deer in the meadow
      sky('#8fb7c9', '#cfe1c2', '#9fc07a'); ridge(190, 22, 0.014, 0.7, '#6f9a78'); trees(206, 40, 40, '#2f5a45', 7);
      ctx.fillStyle = '#6aa055'; ctx.fillRect(0, 206, W, H - 206);
      for (let i = 0; i < 90; i++) { const x = rnd(i) * W, y = 214 + rnd(i + 3) * 140; ctx.strokeStyle = `rgba(40,90,40,${0.25 + 0.3 * rnd(i + 7)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3 * Math.sin(t * 2 + i), y - 9); ctx.stroke(); }
      const graze = sstep(0.2, 0.45, u) * sstep(0.9, 0.7, u), dx = 300, dy = 250, col = '#7a5236'; ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(dx, dy, 44, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 6; for (const lx of [-30, -18, 22, 34]) { ctx.beginPath(); ctx.moveTo(dx + lx, dy + 12); ctx.lineTo(dx + lx + 2, dy + 52); ctx.stroke(); }
      const hx = dx + 52 + 14 * graze, hy = dy - 34 + 62 * graze; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(dx + 36, dy - 8); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(hx + 8, hy, 13, 7, 0.3 + graze, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx, hy - 5); ctx.lineTo(hx - 6, hy - 20 + 3 * Math.sin(t * 5)); ctx.stroke();
      ctx.fillStyle = '#f2ead8'; ctx.beginPath(); ctx.ellipse(dx - 44, dy - 6, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
      drawChyron('THE MEADOW', 'A doe lowers her head to graze, one ear always listening', '#b9e08a');
    },
    (u, t) => { // the evening flock
      sky('#2a2550', '#d76b5a', '#f6b36a'); ridge(300, 20, 0.012, 2.2, '#1a1626');
      ctx.strokeStyle = 'rgba(20,16,30,0.9)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 60; i++) { const a = t * 0.5 + i * 0.35, r = 90 + 60 * Math.sin(i * 1.7 + t * 0.3), x = W / 2 + Math.cos(a) * r * 1.9 + 60 * Math.sin(t * 0.21), y = 140 + Math.sin(a * 1.3) * r * 0.5, f = 5 + 3 * Math.sin(t * 9 + i);
        ctx.beginPath(); ctx.moveTo(x - 7, y - f); ctx.lineTo(x, y); ctx.lineTo(x + 7, y - f); ctx.stroke(); }
      drawChyron('EVENING', 'A thousand starlings turn as one, with no leader at all', '#f6b36a');
    },
    (u, t) => { // the forest at night
      sky('#03060e', '#08152a', '#0a1c2c');
      for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(230,240,255,${0.3 + 0.5 * Math.abs(Math.sin(t * 0.8 + i))})`; ctx.fillRect(rnd(i) * W, rnd(i + 5) * 190, 1.5, 1.5); }
      const g = ctx.createRadialGradient(500, 80, 6, 500, 80, 90); g.addColorStop(0, 'rgba(250,246,220,1)'); g.addColorStop(0.22, 'rgba(240,236,205,0.9)'); g.addColorStop(0.25, 'rgba(200,210,220,0.16)'); g.addColorStop(1, 'rgba(200,210,220,0)');
      ctx.fillStyle = g; ctx.fillRect(380, 0, 260, 200);
      trees(H, 22, 150, '#04090d', 31); trees(H, 30, 90, '#02060a', 77);
      const blink = Math.sin(t * 0.9) > 0.94 ? 0.1 : 1; ctx.fillStyle = '#ffd76a'; for (const ex of [203, 219]) { ctx.beginPath(); ctx.ellipse(ex, 196, 5, 5 * blink, 0, 0, Math.PI * 2); ctx.fill(); }
      for (let i = 0; i < 16; i++) { const a = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.9); ctx.fillStyle = `rgba(190,255,150,${a * 0.9})`; ctx.beginPath(); ctx.arc(rnd(i + 40) * W + 12 * Math.sin(t * 0.6 + i), 230 + rnd(i + 60) * 100 + 8 * Math.cos(t * 0.5 + i), 2, 0, Math.PI * 2); ctx.fill(); }
      drawChyron('AFTER DARK', 'The forest does not sleep. It only changes shifts.', '#ffd76a');
    },
  ];
  return { name: 'nature', label: 'WILD HOURS', colors: [0xf0b070, 0x4aa0b0, 0x8fc070, 0xe08060, 0x30507a], render: (part, u, t) => parts[part](u, t) };
}

export function createSkyShow(ctx, W, H, { sstep, drawChyron }) {
  const rnd = i => { const x = Math.sin(i * 91.7 + 17.3) * 24634.6345; return x - Math.floor(x); };
  const stars = Array.from({ length: 260 }, (_, i) => ({ a: rnd(i) * Math.PI * 2, r: 20 + rnd(i + 300) * 420, m: 0.4 + rnd(i + 600) * 1.6, tw: rnd(i + 900) * 6 }));
  const night = (top = '#02040c', bot = '#0a1430') => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  const field = (t, cx, cy, turn, dim = 1) => { for (const s of stars) { const a = s.a + turn, x = cx + Math.cos(a) * s.r, y = cy + Math.sin(a) * s.r; if (x < 0 || x > W || y < 0 || y > H) continue;
    ctx.fillStyle = `rgba(226,236,255,${dim * (0.35 + 0.5 * Math.abs(Math.sin(t * 1.3 + s.tw)))})`; ctx.fillRect(x, y, s.m, s.m); } };
  const horizon = () => { ctx.fillStyle = '#02040a'; ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 10) ctx.lineTo(x, 316 - 12 * Math.sin(x * 0.013) - 6 * Math.sin(x * 0.05)); ctx.lineTo(W, H); ctx.fill(); };
  const lantern = [[250, 92], [318, 70], [392, 96], [372, 168], [300, 196], [262, 150], [318, 132]], links = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 6], [6, 4]];
  const parts = [
    (u, t) => { // the sky turning about the pole
      night(); field(t, 320, 150, t * 0.05); horizon();
      ctx.globalAlpha = sstep(0, 0.1, u) * sstep(0.75, 0.6, u); ctx.fillStyle = '#eaf2ff'; ctx.textAlign = 'center';
      ctx.font = 'bold 36px Georgia, serif'; ctx.fillText('FAR LIGHT', W / 2, 150); ctx.font = '14px Georgia, serif'; ctx.fillText('the sky tonight', W / 2, 176); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
      if (u > 0.72) drawChyron('THE TURNING SKY', 'Every star circles one still point above the pole', '#9db8ff');
    },
    (u, t) => { // a constellation drawn star to star
      night(); field(t, 320, 150, 0.4, 0.55);
      const n = u * links.length * 1.25; ctx.strokeStyle = 'rgba(160,196,255,0.75)'; ctx.lineWidth = 1.4;
      links.forEach(([a, b], i) => { const k = Math.max(0, Math.min(1, n - i)); if (!k) return; const A = lantern[a], B = lantern[b]; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k); ctx.stroke(); });
      for (const [i, p] of lantern.entries()) { const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 9); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(160,200,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], 9 * (0.8 + 0.2 * Math.sin(t * 3 + i)), 0, Math.PI * 2); ctx.fill(); }
      horizon(); drawChyron('THE LANTERN', 'Seven stars, joined long ago by people looking up', '#a0c4ff');
    },
    (u, t) => { // a comet crossing
      night('#03050f', '#0c1838'); field(t, 320, 150, 0.9, 0.7);
      const x = 80 + 470 * u, y = 210 - 110 * u, ang = Math.atan2(110, -470);
      for (let i = 0; i < 40; i++) { const k = i / 40, tx = x + Math.cos(ang) * k * 230, ty = y + Math.sin(ang) * k * 230 + 10 * k * Math.sin(t * 2 + i); ctx.fillStyle = `rgba(170,215,255,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(tx, ty, 9 * (1 - k) + 1, 0, Math.PI * 2); ctx.fill(); }
      const g = ctx.createRadialGradient(x, y, 0, x, y, 26); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(190,230,255,0.8)'); g.addColorStop(1, 'rgba(120,190,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
      horizon(); drawChyron('A VISITOR', 'Ice and dust from the edge of everything, passing through once', '#bfe4ff');
    },
    (u, t) => { // the aurora
      night('#02060c', '#06202a'); field(t, 320, 150, 1.3, 0.5);
      for (let b = 0; b < 4; b++) for (let x = 0; x < W; x += 6) { const top = 70 + b * 22 + 26 * Math.sin(x * 0.012 + t * 0.6 + b * 1.7) + 12 * Math.sin(x * 0.04 - t * 0.9), h = 110 + 50 * Math.sin(x * 0.02 + t * 0.5 + b);
        const g = ctx.createLinearGradient(0, top, 0, top + h); g.addColorStop(0, 'rgba(120,255,190,0)'); g.addColorStop(0.25, `rgba(110,255,170,${0.10 + 0.05 * Math.sin(x * 0.05 + t * 2 + b)})`); g.addColorStop(0.7, 'rgba(150,120,255,0.06)'); g.addColorStop(1, 'rgba(150,120,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x, top, 6, h); }
      horizon(); drawChyron('THE AURORA', 'The sun breathes out, and the sky answers in green', '#7dffb6');
    },
    (u, t) => { // a ringed world
      night('#01030a', '#070d20'); field(t, 320, 150, 1.7, 0.6);
      const cx = 320, cy = 160, tilt = 0.34 + 0.08 * Math.sin(t * 0.3);
      const ring = front => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.28); ctx.beginPath(); ctx.rect(-220, front ? 0 : -120, 440, 120); ctx.clip();
        for (const [r, a] of [[128, 0.55], [116, 0.4], [104, 0.6], [94, 0.3]]) { ctx.strokeStyle = `rgba(232,208,160,${a})`; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, 0, r, r * tilt, 0, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); };
      ring(false);
      const g = ctx.createRadialGradient(cx - 22, cy - 22, 6, cx, cy, 64); g.addColorStop(0, '#f7e3b4'); g.addColorStop(0.6, '#c99a5c'); g.addColorStop(1, '#5a3d22'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.clip(); for (let i = -3; i <= 3; i++) { ctx.fillStyle = `rgba(110,70,40,${0.10 + 0.05 * (i & 1)})`; ctx.fillRect(cx - 70, cy + i * 16 - 4, 140, 7); } ctx.restore();
      ring(true);
      ctx.globalAlpha = sstep(0.45, 0.6, u); ctx.fillStyle = '#eaf2ff'; ctx.textAlign = 'center'; ctx.font = '15px Georgia, serif'; ctx.fillText('Light that left long ago, arriving now.', W / 2, 296); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    },
  ];
  return { name: 'sky', label: 'FAR LIGHT', colors: [0x4060c0, 0x5078d0, 0x70b0e0, 0x40c090, 0xc0a060], render: (part, u, t) => parts[part](u, t) };
}
