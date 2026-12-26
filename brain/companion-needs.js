// A companion's needs. Like Ori's, these are set points: they say what is
// uncomfortable, never what to do about it. The brain has to find out for itself
// that a chair or the bed rests, that somewhere new eases restlessness, and that
// being near Ori eases wanting company.

export const NEEDS = {
  rest:     { weight: 1.0 }, // tiredness
  boredom:  { weight: 0.7 }, // nothing new for a while
  company:  { weight: 0.9 }, // been on their own for a while
  warmth:   { weight: 0.9 }, // the air around them too cold or too hot
  dry:      { weight: 0.6 }, // wet from rain or snow
  hunger:   { weight: 0.8 }, // been a while since they ate
  thirst:   { weight: 0.8 }, // been a while since they drank
};

// Physiology only: how tiredness and wanting company change with time.
export function stepBody(body, dt, s) {
  const b = { ...body };
  // sitting or lying rests (fully tired to rested in about 1 min 40 s); a rested body lasts
  // about 75 minutes standing, about 50 minutes of steady walking
  if (s.lying || s.sitting) b.fatigue = Math.max(0, b.fatigue - dt * 0.010);
  else b.fatigue = Math.min(1, b.fatigue + dt * (0.00022 + Math.abs(s.speed_mps || 0) * 0.00016));
  // wanting company builds over about seven minutes apart, and eases slowly, over about three minutes together,
  // so staying keeps feeling good (shared moments ease it further)
  if (s.near_ori) b.lonely = Math.max(0, b.lonely - dt / 180);
  else b.lonely = Math.min(1, b.lonely + dt / 420);
  // rain soaks them in about a minute and a half out in the open; they dry in a few minutes, faster by the fire
  if (s.in_rain) b.wet = Math.min(1, (b.wet || 0) + dt / 90);
  // snow mostly brushes off their clothes: it takes about ten minutes
  else if (s.in_snow) b.wet = Math.min(1, (b.wet || 0) + dt / 600);
  else b.wet = Math.max(0, (b.wet || 0) - dt / (s.near_fire ? 40 : 150));
  // hungry again about twenty minutes after eating, thirsty about twelve after drinking, sooner on the move or in the heat
  const work = 1 + Math.min(1, Math.abs(s.speed_mps || 0)) * 0.5;
  b.hunger = Math.min(1, (b.hunger || 0) + dt * work / 1200);
  b.thirst = Math.min(1, (b.thirst || 0) + dt * work * ((s.air_c ?? 21) > 27 ? 1.6 : 1) / 720);
  return b;
}

const clamp = v => Math.max(0, Math.min(1, v ?? 0));
export function needLevels(r) {
  const air = r.air_c ?? 21, cold = Math.max(0, 17 - air) / 10, hot = Math.max(0, air - 29) / 8;
  return { rest: clamp(r.fatigue), boredom: clamp(r.boredom), company: clamp(r.lonely), warmth: clamp(cold + hot), dry: clamp(r.wet), hunger: clamp(r.hunger), thirst: clamp(r.thirst) };
}
export function drive(levels) {
  let s = 0;
  for (const [k, n] of Object.entries(NEEDS)) s += n.weight * (levels[k] ?? 0) ** 2;
  return Math.sqrt(s);
}
export function needReward(prev, next, scale = 4) {
  return scale * (drive(needLevels(prev)) - drive(needLevels(next)));
}
export function describeNeeds(r) {
  const n = needLevels(r), out = [];
  if (n.rest > 0.6) out.push('tired');
  if (n.boredom > 0.6) out.push('restless');
  if (n.company > 0.6) out.push('wanting company');
  if (n.hunger > 0.6) out.push('hungry');
  if (n.thirst > 0.6) out.push('thirsty');
  if (n.warmth > 0.15) out.push((r.air_c ?? 21) < 17 ? 'cold' : 'too warm');
  if (n.dry > 0.15) out.push('wet');
  return { levels: n, discomfort: drive(n), words: out.length ? out.join(', ') : 'content' };
}
