// What a companion senses, as one fixed list of numbers for the brain.
// Only things the sim really knows about them. It makes no decisions.

import { GROUND_NAMES, SNOW_NAMES, encodeGround, encodeSnow, encodeSocial } from './senses.js';
export const ROOMS = ['living room', 'kitchen', 'bedroom', 'workshop', 'porch', 'outside', 'a doorway'];
export const SENSE_NAMES = [
  'fatigue', 'boredom', 'lonely',
  'sitting', 'lying', 'speed',
  ...ROOMS.map(r => 'in_' + r.replace(/\s+/g, '_')),
  'ori_near',        // 1 when close, falls off with distance
  'ori_same_room',
  'ori_sitting', 'ori_lying', 'ori_charging',
  'near_fire',       // 1 beside the hearth, falls off with distance
  'night', 'rain',
  'air_temp',        // the air where they stand
  'wet',             // how soaked they are
  'hunger', 'thirst',
  'pears_in_bowl',   // how full the fruit bowl is
  'in_sun',          // out in direct daylight
  'soft_ground',     // grass or rug underfoot rather than boards or stone
  ...GROUND_NAMES,   // where on the grounds, once outside
  'ori_coming_to_me',
  'time_together', 'shared_moment', 'watching_tv', 'tv_new_scene', 'tv_documentary', 'tv_nature', 'tv_night_sky', 'tv_stale', 'sharing_bed',
  ...SNOW_NAMES,
];
const c = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));
export function encodeSenses(r) {
  const o = r.ori || {};
  return [
    c(r.fatigue), c(r.boredom), c(r.lonely),
    r.sitting ? 1 : 0, r.lying ? 1 : 0, c((r.speed_mps || 0) / 1.2),
    ...ROOMS.map(n => (r.room === n ? 1 : 0)),
    o.distance_m == null ? 0 : c(1 - o.distance_m / 8),
    o.same_room ? 1 : 0,
    o.sitting ? 1 : 0, o.lying ? 1 : 0, o.charging ? 1 : 0,
    r.fire_distance_m == null ? 0 : c(1 - r.fire_distance_m / 6),
    c(r.night), c((r.rain_mm_h || 0) / 10),
    c(((r.air_c ?? 21) - 21) / 15, -1, 1), c(r.wet), c(r.hunger), c(r.thirst), c((r.pears || 0) / 4), r.in_sun ? 1 : 0, r.soft_ground ? 1 : 0,
    ...encodeGround(r.ground),
    o.coming ? 1 : 0,
    ...encodeSocial(r).slice(1),
    ...encodeSnow(r),
  ];
}
