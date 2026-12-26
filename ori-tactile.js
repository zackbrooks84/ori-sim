

const OriTactile = (() => {
  const rigid = { label: 'rigid', mmPerN: 0, limitMM: 0, wattsPerK: 0.65 };
  const materials = {
    cup: rigid, cube: rigid,
    skin: { label: 'yielding', mmPerN: .35, limitMM: 3, wattsPerK: .48 },
    palm_skin: { label:'cushioned', mmPerN:.43, limitMM:3.8, wattsPerK:.50 },
    finger_pad: { label:'soft pad', mmPerN:.50, limitMM:3.2, wattsPerK:.52 },
    hand_skin: { label:'supple', mmPerN:.24, limitMM:2.1, wattsPerK:.45 },
    fingernail: { label:'hard', mmPerN:.025, limitMM:.25, wattsPerK:.31 },
    ball: { label: 'yielding', mmPerN: 0.45, limitMM: 4, wattsPerK: 0.23 },
    bottle: { label: 'firm', mmPerN: 0.13, limitMM: 1.6, wattsPerK: 0.32 },
  };
  function material(kind) {
    return materials[kind] || rigid;
  }
  function depth(gapMM, forceN, mat) {
    return {
      compression_mm: Math.max(0, -gapMM),
      surface_yield_mm: mat.limitMM ? -mat.limitMM * Math.expm1(-Math.max(0, forceN) * mat.mmPerN / mat.limitMM) : 0,
    };
  }

  function splitLoad(gaps, forceN) {
    const near = Object.entries(gaps).sort((a, b) => a[1] - b[1]);
    if (!near.length || forceN <= 0) return [];
    const depthSum = near.reduce((s, [, gap]) => s + Math.max(0, -gap), 0);
    if (!depthSum) return [{ segment: near[0][0], gap: near[0][1], force: forceN }];
    return near.filter(([, gap]) => gap < 0).map(([segment, gap]) =>
      ({ segment, gap, force: forceN * -gap / depthSum }));
  }

  function handSite(digit, link, back, lengthwise, side, length, radius) {
    if (digit === 'forearm') return 'forearm';
    if (digit === 'palm') {
      if (back > .003) return 'back_of_hand';
      if (lengthwise < .029) return 'palm_heel';
      if (side > .017 && lengthwise < .060) return 'thumb_mound';
      if (side < -.016 && lengthwise < .067) return 'outer_palm';
      return 'central_palm';
    }
    const at = lengthwise / length, dorsal = back / radius, across = Math.abs(side / radius);
    if (link === 2 && at >= .22 && at <= .93 && dorsal > .36 && across < .80) return 'nail_plate';
    if (dorsal > .30 && at < .25) return ['base_knuckle', 'middle_knuckle', 'distal_knuckle'][link];
    if (dorsal > .30 && link < 2 && at > .83) return link === 0 ? 'middle_knuckle' : 'distal_knuckle';
    if (link === 2 && at > .88) return 'fingertip';
    if (across > .63 && across > Math.abs(dorsal)) return 'finger_side';
    if (dorsal > .20) return 'finger_back';
    return link === 2 ? 'fingertip_pad' : 'finger_pad';
  }

  const siteArea = {
    back_of_hand: 350, central_palm: 390, palm_heel: 215, thumb_mound: 185, outer_palm: 155,
    base_knuckle: 53, middle_knuckle: 37, distal_knuckle: 26, nail_plate: 58, fingertip: 34,
    fingertip_pad: 93, finger_side: 46, finger_back: 54, finger_pad: 78, forearm: 360,
  };
  function footprint(site, digit, totalN, shareN) {
    if (!(totalN > 0 && shareN > 0)) return {area:0, pressure:0};
    const scale = digit === 'pinky' ? .80 : digit === 'thumb' ? 1.20 : 1;
    const area = (siteArea[site] ?? 70) * scale * (1 - Math.exp(-Math.sqrt(totalN / 3.8)));
    return { area:area * shareN / totalN, pressure:1000 * totalN / area };
  }

  class ContactHistory {
    constructor() { this.previous = new Map(); this.current = new Map(); this.time = null; }
    sample(time, rows) {
      if (time !== this.time) {
        this.previous = this.time !== null && time > this.time ? this.current : new Map();
      }
      const next = new Map(), changes = [];
      for (const r of rows) {
        const key = JSON.stringify([r.pad, r.segment, r.object, r.zone_id, r.body_part, r.contact_region]);
        const prior = this.previous.get(key), start = prior?.start ?? time;
        const dt = prior ? time - prior.time : 0;
        const rate = dt > 0 ? (r.normal_N - prior.force)/dt : 0;
        r.contact_age_s = +Math.max(0,time-start).toFixed(3);
        r.load_rate_N_s = prior && dt > 0 ? +rate.toFixed(2) : null;
        r.load_state = !prior ? 'touchdown' : rate > .6 ? 'loading' : rate < -.6 ? 'unloading' : 'steady';
        const location = {pad:r.pad, segment:r.segment, hand_site:r.hand_site, object:r.object};
        if (r.zone_id) location.zone_id = r.zone_id;
        if (r.body_part) location.body_part = r.body_part;
        if (r.contact_region) location.contact_region = r.contact_region;
        if (!prior) changes.push({...location, event:'touchdown'});
        next.set(key, {start, time, force:r.normal_N, location});
      }
      for (const [key, prior] of this.previous) {
        if (!next.has(key)) changes.push({...prior.location, event:'liftoff', duration_s:+(time-prior.start).toFixed(3)});
      }
      this.current = next; this.time = time;
      return changes;
    }
  }
  function node(initialC, capacity, restC, recoveryS) {
    return { c: initialC, capacity, restC, recoveryS };
  }

  function conductance(mat, padLoadN, regionLoadN, pad) {
    if (regionLoadN <= 0 || padLoadN <= 0) return 0;
    const area = (pad === 'palm' ? 2.4 : 1) * (0.18 + 0.82 * -Math.expm1(-padLoadN / 4));
    return mat.wattsPerK * area * regionLoadN / padLoadN;
  }
  function heatIntoPad(link) {
    return link.g * (link.surface.c - link.pad.c);
  }
  function advance(nodes, links, seconds) {
    if (seconds <= 0) return;

    const rates = new Map(nodes.map(n => [n, 0]));
    for (const { pad, surface, g } of links) {
      rates.set(pad, rates.get(pad) + g);
      rates.set(surface, rates.get(surface) + g);
    }
    let maxStep = 0.1;
    for (const [n, rate] of rates) if (rate > 0) maxStep = Math.min(maxStep, 0.45 * n.capacity / rate);
    const steps = Math.ceil(seconds / maxStep), dt = seconds / steps;
    for (let i = 0; i < steps; i++) {
      const joules = new Map();
      for (const l of links) {
        const q = heatIntoPad(l) * dt;
        joules.set(l.pad, (joules.get(l.pad) || 0) + q);
        joules.set(l.surface, (joules.get(l.surface) || 0) - q);
      }
      for (const n of nodes) {
        n.c += (joules.get(n) || 0) / n.capacity;
        n.c += (n.restC - n.c) * -Math.expm1(-dt / n.recoveryS);
      }
    }
  }
  return { material, depth, splitLoad, handSite, footprint, ContactHistory, node, conductance, heatIntoPad, advance };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OriTactile;
