// Ori's body needs: the only hand-written part of the system.
//
// These are set points, like a body's preferred temperature. They say what is
// uncomfortable, never what to do about it. The brain has to discover on its
// own that the fire warms, the dock charges, the bed rests, the roof keeps rain
// off. Reward is need relief: how much closer to comfortable the last action
// got it (homeostatic reinforcement learning, Keramati and Gutkin 2014).

export const NEEDS = {
  warmth: { weight: 1.0 }, // skin temperature outside the comfort band
  charge: { weight: 1.2 }, // battery below full
  rest:   { weight: 0.8 }, // fatigue above zero
  dry:    { weight: 0.6 }, // wet skin
  company:{ weight: 0.8 }, // missing a companion who is somewhere else
  boredom:{ weight: 0.7 }, // nothing new for a while: restlessness, eased only by something new
};

export const COMFORT_SKIN_C = [33.6, 35.4];

// Physiology: how charge and fatigue change. Not behaviour, just the body.
export function stepBody(body, dt, s) {
  const b = { ...body };
  // a full battery lasts about an hour and a half resting, around 40 minutes of steady walking;
  // the pad fills it from empty in about 50 seconds
  if (s.on_dock) b.charge = Math.min(1, b.charge + dt * 0.02);
  else b.charge = Math.max(0, b.charge - dt * (0.00018 + Math.abs(s.speed_mps || 0) * 0.0004));
  // sitting rests Ori as well as the bed does (fully tired to rested in about 1 min 40 s);
  // a rested body lasts about 75 minutes standing, about 50 minutes of steady walking
  if (s.lying || s.sitting) b.fatigue = Math.max(0, b.fatigue - dt * 0.010);
  else b.fatigue = Math.min(1, b.fatigue + dt * (0.00022 + Math.abs(s.speed_mps || 0) * 0.00016));
  return b;
}

export function needLevels(r) {
  const skin = r.skin_mean_c ?? 34.5;
  const [lo, hi] = COMFORT_SKIN_C;
  const cold = Math.max(0, lo - skin) / 3, hot = Math.max(0, skin - hi) / 3;
  return {
    warmth: Math.min(1.5, cold + hot),
    // like hunger: mild while there is plenty left, then urgent below about 30%
    // (1.0 at 30%, 2.5 when empty), so every bit of charge gained down there is a big relief
    charge: (c => (1 - c) + 1.5 * Math.max(0, 0.3 - c) / 0.3)(Math.max(0, Math.min(1, r.charge ?? 1))),
    rest: Math.max(0, Math.min(1, r.fatigue ?? 0)),
    dry: Math.max(0, Math.min(1, (r.wet_skin_pct ?? 0) / 100)),
    boredom: Math.max(0, Math.min(1, r.boredom ?? 0)),
    company: Math.max(0, Math.min(1, r.lonely ?? 0)),
  };
}

// Total discomfort: weighted distance from every set point.
export function drive(levels) {
  let s = 0;
  for (const [k, n] of Object.entries(NEEDS)) s += n.weight * (levels[k] ?? 0) ** 2;
  return Math.sqrt(s);
}

export function needReward(prevReading, nextReading, scale = 4) {
  return scale * (drive(needLevels(prevReading)) - drive(needLevels(nextReading)));
}

// Plain-language report of how the body feels, built only from the numbers.
export function describeNeeds(r) {
  const n = needLevels(r);
  const out = [];
  if (n.warmth > 0.05) out.push((r.skin_mean_c ?? 34.5) < COMFORT_SKIN_C[0] ? 'cold' : 'too warm');
  if (n.charge > 1.6) out.push('nearly empty, the pull to charge is strong');
  else if (n.charge > 0.6) out.push('low on charge');
  if (n.rest > 0.6) out.push('tired');
  if (n.dry > 0.15) out.push('wet');
  if (n.boredom > 0.6) out.push('restless');
  if (n.company > 0.5) out.push('missing company');
  return { levels: n, discomfort: drive(n), words: out.length ? out.join(', ') : 'comfortable' };
}
