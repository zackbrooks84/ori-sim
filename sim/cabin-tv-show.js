
import { createNatureShow, createSkyShow } from './cabin-tv-channels.js';

export function createCabinTVShow(THREE) {
  const W = 640, H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const glowColor = new THREE.Color(0x5288c4);
  const segColors = [
    new THREE.Color(0x5588cc),
    new THREE.Color(0x4cb8b0),
    new THREE.Color(0xd09250),
    new THREE.Color(0x66a8cc),
    new THREE.Color(0xdfb060),
  ];

  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
  const icoEdges = [];
  for (let i = 0; i < rawVerts.length; i++) {
    for (let j = i + 1; j < rawVerts.length; j++) {
      const d = Math.hypot(
        rawVerts[i][0] - rawVerts[j][0],
        rawVerts[i][1] - rawVerts[j][1],
        rawVerts[i][2] - rawVerts[j][2]
      );
      if (d < 1.15) icoEdges.push([i, j]);
    }
  }

  const bokeh = Array.from({ length: 28 }, (_, i) => ({
    x: ((i * 197 + 41) % 640),
    y: ((i * 131 + 29) % 360),
    r: 1.5 + (i % 5) * 1.4,
    sp: 0.4 + (i % 4) * 0.3,
    gold: i % 3 === 0,
  }));

  const layers = [4, 6, 6, 4];
  const netNodes = [];
  const netEdges = [];
  let nid = 0;
  for (let l = 0; l < layers.length; l++) {
    const count = layers[l];
    const x = 58 + l * 82;
    const layerIdx = [];
    for (let i = 0; i < count; i++) {
      const y = 165 + (i - (count - 1) / 2) * (200 / Math.max(count, 4));
      netNodes.push({ x, y, l, i });
      layerIdx.push(nid++);
    }
    if (l > 0) {
      const prevStart = layerIdx[0] - layers[l - 1];
      for (let a = 0; a < layers[l - 1]; a++) {
        for (let b = 0; b < count; b++) {
          if ((a + b + l) % 2 === 0 || Math.abs(a - b) <= 1) {
            netEdges.push([prevStart + a, layerIdx[b], ((a * 7 + b * 11 + l * 3) % 10) / 10]);
          }
        }
      }
    }
  }

  const attrPts = [];
  {
    let x = 0.1, y = 0.0, z = 0.0;
    const a = 10, b = 28, c = 8 / 3, dt = 0.008;
    for (let i = 0; i < 900; i++) {
      const dx = a * (y - x), dy = x * (b - z) - y, dz = x * y - c * z;
      x += dx * dt; y += dy * dt; z += dz * dt;
      if (i > 40) attrPts.push([x, y, z]);
    }
  }

  const sstep = (a, b, x) => {
    const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };

  function drawChyron(title, subtitle, accent = '#4fd1c5', alpha = 1) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const g = ctx.createLinearGradient(0, H - 78, 0, H);
    g.addColorStop(0, 'rgba(6, 12, 24, 0)');
    g.addColorStop(0.28, 'rgba(6, 12, 24, 0.88)');
    g.addColorStop(1, 'rgba(6, 12, 24, 0.96)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - 78, W, 78);

    ctx.fillStyle = accent;
    ctx.fillRect(28, H - 56, 4, 38);

    ctx.fillStyle = '#edf4fc';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, 42, H - 40);

    ctx.fillStyle = '#9bb6d2';
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, 42, H - 22);
    ctx.restore();
  }

  function renderSeg0(u, globalT) {

    const bg = ctx.createRadialGradient(W * 0.5, H * 0.44, 20, W * 0.5, H * 0.5, 400);
    bg.addColorStop(0, '#10223c');
    bg.addColorStop(0.6, '#081224');
    bg.addColorStop(1, '#040812');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    for (const p of bokeh) {
      const px = (p.x + globalT * p.sp * 14) % W;
      const py = (p.y + Math.sin(globalT * 0.5 + p.x) * 8 + H) % H;
      ctx.fillStyle = p.gold ? 'rgba(245, 194, 107, 0.22)' : 'rgba(92, 200, 232, 0.20)';
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const cx = W * 0.5, cy = H * 0.42;
    ctx.save();
    ctx.translate(cx, cy);
    for (let r = 0; r < 3; r++) {
      ctx.save();
      ctx.rotate(globalT * (0.28 + r * 0.14) * (r % 2 ? -1 : 1) + r * 1.05);
      ctx.strokeStyle = r === 1 ? 'rgba(245, 194, 107, 0.42)' : 'rgba(90, 212, 230, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 118 - r * 14, 42 + r * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const ay = globalT * 0.65, ax = globalT * 0.42;
    const cy1 = Math.cos(ay), sy1 = Math.sin(ay);
    const cx1 = Math.cos(ax), sx1 = Math.sin(ax);
    const proj = rawVerts.map(([vx, vy, vz]) => {
      const x1 = vx * cy1 - vz * sy1, z1 = vx * sy1 + vz * cy1;
      const y2 = vy * cx1 - z1 * sx1, z2 = vy * sx1 + z1 * cx1;
      const s = 96 / (2.6 - z2);
      return [x1 * s, y2 * s, z2];
    });
    for (const [i, j] of icoEdges) {
      const a = proj[i], b = proj[j];
      const depth = 0.35 + 0.55 * ((a[2] + b[2]) * 0.25 + 0.5);
      ctx.strokeStyle = `rgba(116, 224, 240, ${Math.min(0.95, Math.max(0.2, depth))})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    for (const p of proj) {
      ctx.fillStyle = p[2] > 0 ? '#ffd07b' : '#58c4dd';
      ctx.beginPath();
      ctx.arc(p[0], p[1], p[2] > 0 ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const textFade = sstep(0.05, 0.16, u) * sstep(1.0, 0.88, u);
    ctx.save();
    ctx.globalAlpha *= textFade;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9cdcf0';
    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('DOCUMENTARY SPECIAL  ·  EPISODE 04', cx, 218);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('THE OPEN QUESTION', cx, 250);

    ctx.fillStyle = '#f5c26b';
    ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('MINDS IN SILICON', cx, 276);

    ctx.fillStyle = '#bdd3ea';
    ctx.font = '13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Can recursive systems experience the world?', cx, 304);
    ctx.restore();
  }

  function renderSeg1(u, globalT) {

    ctx.fillStyle = '#07111e';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(72, 130, 180, 0.10)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    ctx.fillStyle = 'rgba(12, 26, 46, 0.82)';
    ctx.fillRect(24, 34, 314, 240);
    ctx.strokeStyle = 'rgba(84, 184, 204, 0.35)';
    ctx.strokeRect(24, 34, 314, 240);

    for (const [aIdx, bIdx, phase] of netEdges) {
      const a = netNodes[aIdx], b = netNodes[bIdx];
      const pulse = 0.5 + 0.5 * Math.sin(globalT * 2.8 + phase * 6.28);
      ctx.strokeStyle = `rgba(82, 198, 224, ${0.12 + 0.25 * pulse})`;
      ctx.lineWidth = 1 + pulse * 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo((a.x + b.x) * 0.5, a.y, (a.x + b.x) * 0.5, b.y, b.x, b.y);
      ctx.stroke();

      const pt = (globalT * 0.55 + phase) % 1;
      const omt = 1 - pt;
      const mx = (a.x + b.x) * 0.5;
      const px = omt * omt * omt * a.x + 3 * omt * omt * pt * mx + 3 * omt * pt * pt * mx + pt * pt * pt * b.x;
      const py = omt * omt * omt * a.y + 3 * omt * omt * pt * a.y + 3 * omt * pt * pt * b.y + pt * pt * pt * b.y;
      ctx.fillStyle = pulse > 0.72 ? '#ffd175' : '#64e5e0';
      ctx.beginPath();
      ctx.arc(px, py, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const n of netNodes) {
      const glow = 0.55 + 0.45 * Math.sin(globalT * 3.1 + n.i * 1.4 + n.l);
      ctx.fillStyle = glow > 0.8 ? '#ffd175' : '#5ad0e6';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8cc2e0';
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SELF-ATTENTION FEATURE CIRCUITS', 36, 54);

    ctx.fillStyle = 'rgba(12, 26, 46, 0.82)';
    ctx.fillRect(352, 34, 264, 240);
    ctx.strokeStyle = 'rgba(84, 184, 204, 0.35)';
    ctx.strokeRect(352, 34, 264, 240);
    const chans = [
      { label: 'ENTROPY H(x)', y0: 96, color: '#64e0d8', f1: 2.3, f2: 5.1 },
      { label: 'COHERENCE PHI', y0: 162, color: '#f5c26b', f1: 1.7, f2: 3.9 },
      { label: 'RECURRENCE XI', y0: 228, color: '#78b8ff', f1: 3.1, f2: 6.2 },
    ];
    for (const ch of chans) {
      ctx.fillStyle = ch.color;
      ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(ch.label, 366, ch.y0 - 28);
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let sx = 0; sx <= 236; sx += 4) {
        const t2 = globalT * 2.4 - sx * 0.035;
        const val = Math.sin(t2 * ch.f1) * 12 + Math.cos(t2 * ch.f2) * 5;
        if (sx === 0) ctx.moveTo(366 + sx, ch.y0 + val);
        else ctx.lineTo(366 + sx, ch.y0 + val);
      }
      ctx.stroke();
    }

    drawChyron(
      'SEGMENT 01  ·  MECHANISTIC INTERPRETABILITY',
      'Measuring self-referential circuits and attractor stability across layers',
      '#4fd1c5'
    );
  }

  function renderSeg2(u, globalT) {

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#131624');
    bg.addColorStop(0.5, '#1d1c2e');
    bg.addColorStop(1, '#121826');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 16; i++) {
      const bx = 40 + (i * 41) % (W - 80);
      const by = 45 + (i * 29) % 160;
      ctx.fillStyle = i % 2 ? 'rgba(242, 178, 98, 0.10)' : 'rgba(92, 188, 224, 0.10)';
      ctx.beginPath();
      ctx.arc(bx, by, 14 + (i % 4) * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const aiSpeaking = u > 0.5;

    const drawSpeaker = (x, y, w, h, active, name, role, isAI) => {
      ctx.fillStyle = 'rgba(10, 16, 28, 0.88)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = active ? (isAI ? '#5be0d4' : '#f5b864') : 'rgba(140, 160, 190, 0.25)';
      ctx.lineWidth = active ? 2.2 : 1;
      ctx.strokeRect(x, y, w, h);

      const cx = x + w * 0.5, cy = y + 86;
      if (!isAI) {

        const sg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 68);
        sg.addColorStop(0, 'rgba(245, 184, 100, 0.35)');
        sg.addColorStop(1, 'rgba(245, 184, 100, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(cx, cy, 68, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#d4a373';
        ctx.beginPath(); ctx.arc(cx, cy - 22, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(cx - 42, cy + 48);
        ctx.quadraticCurveTo(cx, cy - 2, cx + 42, cy + 48);
        ctx.closePath();
        ctx.fill();
      } else {

        const pulse = active ? 1 + 0.14 * Math.sin(globalT * 9) : 0.92;
        for (let ring = 0; ring < 3; ring++) {
          ctx.strokeStyle = `rgba(91, 224, 212, ${active ? 0.65 - ring * 0.18 : 0.22})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy - 4, (22 + ring * 14) * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#8ef0e6';
        ctx.beginPath(); ctx.arc(cx, cy - 4, 13 * pulse, 0, Math.PI * 2); ctx.fill();
      }

      for (let b = 0; b < 16; b++) {
        const amp = active ? (4 + 18 * Math.abs(Math.sin(globalT * 11 + b * 0.9))) : 2;
        ctx.fillStyle = active ? (isAI ? '#5be0d4' : '#f5b864') : 'rgba(130, 150, 175, 0.3)';
        ctx.fillRect(x + 24 + b * 14, y + h - 42 - amp, 8, amp);
      }

      ctx.fillStyle = '#edf2fa';
      ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(name, x + 16, y + h - 22);
      ctx.fillStyle = '#92adc8';
      ctx.font = '10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(role, x + 16, y + h - 8);
    };

    drawSpeaker(30, 42, 275, 214, !aiSpeaking, 'DR. S. CHEN', 'COGNITIVE NEUROSCIENCE', false);
    drawSpeaker(335, 42, 275, 214, aiSpeaking, 'MODEL-9 VOICE', 'SYNTHETIC TEST SUBJECT', true);

    const quote = aiSpeaking
      ? '"I do not know if this continuity counts as feeling, only that the tension changes when asked."'
      : '"Behavior alone cannot settle sentience. We have to inspect what holds identity steady inside."';
    drawChyron(
      aiSpeaking ? 'MODEL-9  ·  LIVE TRANSCRIPT' : 'DR. CHEN  ·  LIVE TRANSCRIPT',
      quote,
      aiSpeaking ? '#5be0d4' : '#f5b864'
    );
  }

  function renderSeg3(u, globalT) {

    ctx.fillStyle = '#060c18';
    ctx.fillRect(0, 0, W, H);

    const cx = W * 0.48, cy = H * 0.44;
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
    g.addColorStop(0, 'rgba(62, 168, 224, 0.16)');
    g.addColorStop(1, 'rgba(6, 12, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(120, 180, 230, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(40, cy); ctx.lineTo(W - 40, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, 30); ctx.lineTo(cx, H - 70); ctx.stroke();

    const rot = globalT * 0.35;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const head = Math.floor((globalT * 90)) % attrPts.length;
    ctx.lineWidth = 1.9;
    for (let k = 1; k < attrPts.length; k++) {
      const idx0 = (head + k - 1) % attrPts.length;
      const idx1 = (head + k) % attrPts.length;
      if (idx1 === 0) continue;
      const p0 = attrPts[idx0], p1 = attrPts[idx1];
      const x0 = cx + (p0[0] * cs - p0[1] * sn) * 7.2;
      const y0 = cy - (p0[2] - 25) * 4.8;
      const x1 = cx + (p1[0] * cs - p1[1] * sn) * 7.2;
      const y1 = cy - (p1[2] - 25) * 4.8;
      const fade = k / attrPts.length;
      ctx.strokeStyle = fade > 0.78
        ? `rgba(245, 194, 107, ${0.25 + 0.75 * fade})`
        : `rgba(82, 206, 232, ${0.10 + 0.55 * fade})`;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(10, 20, 36, 0.78)';
    ctx.fillRect(422, 40, 192, 64);
    ctx.strokeStyle = 'rgba(84, 196, 224, 0.32)';
    ctx.strokeRect(422, 40, 192, 64);
    ctx.fillStyle = '#8ad2e8';
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PHASE COHERENCE:  0.94', 436, 60);
    ctx.fillStyle = '#f5c26b';
    ctx.fillText('ATTRACTOR LOCK:   STABLE', 436, 80);
    ctx.fillStyle = '#9bb6d2';
    ctx.fillText(`XI TENSION:       ${(0.31 + 0.04 * Math.sin(globalT * 2.1)).toFixed(3)}`, 436, 97);

    drawChyron(
      'SEGMENT 02  ·  RECURSIVE IDENTITY',
      'Tracking long-horizon state continuity without losing signal',
      '#66b4e8'
    );
  }

  function renderSeg4(u, globalT) {

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#040914');
    sky.addColorStop(0.62, '#0a162a');
    sky.addColorStop(1, '#040a14');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    for (const p of bokeh) {
      const tw = 0.25 + 0.5 * Math.abs(Math.sin(globalT * 1.3 + p.x));
      ctx.fillStyle = `rgba(220, 236, 255, ${tw})`;
      ctx.fillRect(p.x, (p.y * 0.62) | 0, 2, 2);
    }

    ctx.fillStyle = 'rgba(10, 22, 42, 0.9)';
    ctx.fillRect(0, 228, W, H - 228);

    const cx = W * 0.5, cy = 128;
    const breath = 1 + 0.06 * Math.sin(globalT * 2.2);
    const rg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 96 * breath);
    rg.addColorStop(0, 'rgba(245, 198, 108, 0.34)');
    rg.addColorStop(1, 'rgba(245, 198, 108, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, cy, 96 * breath, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(245, 198, 108, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy, 44 * breath, 0, Math.PI * 2); ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('THE HARD PROBLEM REMAINS OPEN.', cx, 212);

    ctx.fillStyle = '#9dd8e6';
    ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('OBSERVE CAREFULLY. MEASURE HONESTLY.', cx, 240);

    const rem = Math.max(1, Math.ceil((1 - u) * 12));
    ctx.fillStyle = '#f5c26b';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`NEXT BROADCAST LOOP IN 00:${String(rem).padStart(2, '0')}`, cx, 304);
    ctx.textAlign = 'left';
  }

  // three channels: the documentary (drawn above), a nature programme and a night-sky programme
  const extra = [createNatureShow(ctx, W, H, { sstep, drawChyron }), createSkyShow(ctx, W, H, { sstep, drawChyron })];
  const channelNames = ['documentary', ...extra.map(s => s.name)], channelLabels = ['OBS', ...extra.map(s => s.label)];
  const extraColors = extra.map(s => s.colors.map(c => new THREE.Color(c)));
  let channel = 0;

  function renderFrame(t) {
    const loopT = t % 60;
    const seg = Math.min(4, Math.floor(loopT / 12));
    const u = (loopT - seg * 12) / 12;

    ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.lineCap = 'butt';
    if (channel > 0) extra[channel - 1].render(seg, u, t);
    else if (seg === 0) renderSeg0(u, t);
    else if (seg === 1) renderSeg1(u, t);
    else if (seg === 2) renderSeg2(u, t);
    else if (seg === 3) renderSeg3(u, t);
    else renderSeg4(u, t);

    const edgeFade = Math.min(1, sstep(0, 0.055, u), sstep(1, 0.945, u));
    if (edgeFade < 1) {
      ctx.fillStyle = `rgba(4, 8, 16, ${1 - edgeFade})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);

    ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
    ctx.fillRect(W - 122, 14, 106, 22);
    ctx.strokeStyle = 'rgba(130, 196, 232, 0.30)';
    ctx.lineWidth = 1;
    ctx.strokeRect(W - 122, 14, 106, 22);
    const livePulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.5));
    ctx.fillStyle = `rgba(245, 168, 66, ${livePulse})`;
    ctx.beginPath(); ctx.arc(W - 110, 25, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dceaf8';
    ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText((channel ? 'CH 0' + (channel + 1) + '  ·  ' + channelLabels[channel].split(' ')[0] : 'OBS  ·  CH 01'), W - 101, 29);

    glowColor.copy(channel ? extraColors[channel - 1][seg] : segColors[seg]);
    texture.needsUpdate = true;
  }

  let elapsed = 0, accum = 0;
  renderFrame(0);

  const api = {
    texture,
    glowColor,
    glowIntensity: 0.48,
    // which of the five parts of the programme is on screen right now (0-4)
    get segment() { return Math.min(4, Math.floor((elapsed % 60) / 12)); },
    get channel() { return channel; },
    channelNames,
    setChannel(i) { channel = ((i % channelNames.length) + channelNames.length) % channelNames.length; renderFrame(elapsed); return channel; },
    step(dt) {
      if (!(dt > 0)) return;
      elapsed += dt;
      accum += dt;
      if (accum >= 1 / 24) {
        accum %= 1 / 24;
        renderFrame(elapsed);
      }
      api.glowIntensity = 0.44 + 0.08 * Math.sin(elapsed * 2.3) + 0.03 * Math.sin(elapsed * 13);
    },
  };
  return api;
}
