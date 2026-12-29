// What Ori senses, as one fixed list of numbers for the brain.
//
// Every value here is a reading the sim already computes for real (skin
// temperature, fire radiance, rain on the skin, soles, room, companion, sound).
// This file only scales them into roughly the -1..1 range so the network can
// learn from them. It makes no decisions.

export const ROOMS = ['living room', 'kitchen', 'bedroom', 'workshop', 'porch', 'outside', 'a doorway'];

// Where on the grounds, once outside: how far from the path home, which way home lies, and what kind of place it is.
export const GROUND_NAMES = ['home_distance', 'home_dir_x', 'home_dir_z', 'in_meadow', 'in_tree_line', 'in_woods', 'in_outer_woods', 'by_the_cabin_walls'];
export function encodeGround(g) {
  if (!g) return [0, 0, 0, 0, 0, 0, 0, 0];
  const d = Math.hypot(g.dx, g.dz) || 1e-6, z = g.zone || '';
  return [Math.min(1, d / 50), -g.dx / d, -g.dz / d, z === 'meadow' ? 1 : 0, z === 'tree line' ? 1 : 0, z === 'woods' ? 1 : 0, z === 'outer woods' ? 1 : 0, /cabin/.test(z) ? 1 : 0];
}

// The house under and around the body: what the floor is, what a seat or the bed feels like, what is touching me.
export const HOUSE_NAMES = ['floor_rug', 'floor_wood', 'floor_stone', 'seat_sink', 'seat_temp', 'bed_sink', 'body_contact', 'hand_contact', 'fire_near', 'companion_coming_to_me'];
export function encodeHouse(r) {
  const h = r.house || {}, k = h.floor || '', n = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
  return [/rug/.test(k) ? 1 : 0, /wood/.test(k) ? 1 : 0, /stone|tile/.test(k) ? 1 : 0,
    Math.min(1, n(h.seat_sink_mm) / 50), h.seat_c == null ? 0 : Math.max(-1, Math.min(1, (n(h.seat_c, 25) - 25) / 10)), Math.min(1, n(h.bed_sink_mm) / 60),
    Math.min(1.5, n(h.contact_N) / 400), Math.min(1.5, n(h.hands_N) / 20), h.fire_m == null ? 0 : Math.max(0, 1 - n(h.fire_m) / 6), r.companion?.coming ? 1 : 0];
}

// Being with someone: how much I miss them, how long we have been together, and the glow of a moment just shared.
export const SOCIAL_NAMES = ['wanting_company', 'time_together', 'shared_moment', 'watching_tv', 'tv_new_scene', 'tv_documentary', 'tv_nature', 'tv_night_sky', 'tv_stale', 'sharing_bed'];
export const encodeSocial = r => [Math.max(0, Math.min(1, r.lonely ?? 0)), Math.min(1, (r.together_s ?? 0) / 180), Math.max(0, Math.min(1, r.shared ?? 0)), r.watching_tv ? 1 : 0, Math.max(0, Math.min(1, r.tv_glow ?? 0)),
  r.watching_tv && r.tv_channel === 0 ? 1 : 0, r.watching_tv && r.tv_channel === 1 ? 1 : 0, r.watching_tv && r.tv_channel === 2 ? 1 : 0, r.watching_tv ? Math.max(0, Math.min(1, r.tv_stale ?? 0)) : 0, r.sharing_bed ? 1 : 0];

// Snow in the air and snow lying outside.
export const SNOW_NAMES = ['snow_falling', 'snow_lying'];
export const encodeSnow = r => [Math.min(1.5, (r.snow_mm_h || 0) / 2), Math.min(1.5, (r.snow_m || 0) / 0.1)];

export const SENSE_NAMES = [
  'skin_temp',        // mean skin temperature over the whole body
  'skin_spread',      // warmest minus coolest region
  'air_temp',         // air temperature where I stand
  'fire_heat',        // strongest radiant heat from the fire on my skin
  'sun_on_me',        // fraction of me in direct sun
  'wet_skin',         // fraction of skin that is wet
  'rain',             // rain rate falling here
  'night',            // 0 day .. 1 night
  'charge',           // battery level (body state)
  'fatigue',          // tiredness (body state)
  'on_dock',          // standing on the charging dock
  'sitting',
  'lying',
  'touch',            // someone touching my surface, force
  'sole_temp',        // what the floor feels like under my feet
  'speed',            // how fast I am moving
  'balance',          // balance margin
  ...ROOMS.map(r => 'in_' + r.replace(/\s+/g, '_')),
  'companion_here',   // companion present in the world
  'companion_near',   // 1 when close, falls off with distance
  'companion_same_room',
  'companion_sitting',
  'companion_lying',
  'sound_rain',
  'sound_wind',
  'sound_fire',
  'sound_birds',
  ...GROUND_NAMES,
  ...HOUSE_NAMES,
  ...SOCIAL_NAMES,
  ...SNOW_NAMES,
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// reading: plain object built from the sim's real readings (see sim-adapter.js).
export function encodeSenses(r) {
  const room = ROOMS.includes(r.room) ? r.room : 'outside';
  const compDist = num(r.companion?.distance_m, Infinity);
  const v = [
    clamp((num(r.skin_mean_c, 34) - 34) / 3, -2, 2),
    clamp(num(r.skin_spread_c, 0) / 4, 0, 2),
    clamp((num(r.air_c, 20) - 20) / 10, -2, 2),
    clamp(Math.log1p(num(r.fire_W_m2, 0) / 15) / 3.5, 0, 1.5),
    clamp(num(r.sun_fraction, 0), 0, 1),
    clamp(num(r.wet_skin_pct, 0) / 100, 0, 1),
    clamp(Math.log1p(num(r.rain_mm_h, 0)) / 3.5, 0, 1.5),
    clamp(num(r.night, 0), 0, 1),
    clamp(num(r.charge, 1), 0, 1),
    clamp(num(r.fatigue, 0), 0, 1),
    r.on_dock ? 1 : 0,
    r.sitting ? 1 : 0,
    r.lying ? 1 : 0,
    clamp(num(r.touch_N, 0) / 10, 0, 1.5),
    clamp((num(r.sole_c, 22) - 22) / 10, -2, 2),
    clamp(num(r.speed_mps, 0) / 1.2, 0, 1.5),
    clamp(num(r.balance_cm, 5) / 10, -1, 1.5),
    ...ROOMS.map(n => (n === room ? 1 : 0)),
    r.companion ? 1 : 0,
    r.companion ? Math.exp(-compDist / 2) : 0,
    r.companion?.same_room ? 1 : 0,
    r.companion?.pose === 'sit' ? 1 : 0,
    r.companion?.pose === 'lie' ? 1 : 0,
    clamp(num(r.sound?.rain, 0), 0, 1),
    clamp(num(r.sound?.wind, 0), 0, 1),
    clamp(num(r.sound?.fire, 0), 0, 1),
    clamp(num(r.sound?.birds, 0), 0, 1),
    ...encodeGround(r.ground),
    ...encodeHouse(r),
    ...encodeSocial(r),
    ...encodeSnow(r),
  ];
  if (v.length !== SENSE_NAMES.length) throw new Error('sense list out of sync');
  return v;
}
