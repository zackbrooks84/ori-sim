// The companion's idle mind: one shared brain for whichever companion is out.
// Same learning network as Ori's (random start, shaped only by experience).

import { OriBrain } from './ori-brain.js';
import { ACTIONS, ACTION_NAMES, actionMask } from './companion-actions.js';
import { SENSE_NAMES, encodeSenses } from './companion-senses.js';
import { needReward, describeNeeds } from './companion-needs.js';

// besides the senses: short-term memory of when they last did each thing
const inputs = [...SENSE_NAMES, ...ACTION_NAMES.map(n => 'since: ' + n)];
const clamp = x => Math.max(0, Math.min(1, x));
export class CompanionMind {
  constructor(saved = {}, seed = 11) {
    const opts = { inputNames: inputs, actionNames: ACTION_NAMES, seed };
    this.net = OriBrain.wake(saved.net, opts);
    this.visits = saved.visits || {};
    this.recent = saved.recent || {};
    this.boredom = saved.boredom ?? 0.2;
    this.previous = null;
    this.blocked = {};
  }
  toJSON() { return { net: this.net, visits: this.visits, recent: this.recent, boredom: this.boredom }; }
  interrupt() { this.previous = null; this.net.interrupt(); }
  fail(name, now) { this.blocked[name] = now + 90; this.interrupt(); }

  // r: a reading of the companion right now (see companion-senses.js), now: seconds
  decide(r, ctx, now) {
    const age = (t, period) => t == null ? 1 : clamp((now - t) / period);
    const place = r.sector || r.room, seen = this.visits[place], fresh = seen ? age(seen.last, 240) : 1;
    // boredom builds over about five minutes of sameness; somewhere not seen lately eases it
    const dt = this.lastT == null ? 0 : Math.max(0, now - this.lastT);
    this.lastT = now; now = Math.round(now);      // whole seconds, so saving never blurs when something was
    // company is not boring: restlessness builds five times slower beside Ori, or with the ducks about
    let boredom = Math.min(1, this.boredom + dt / ((r.ori?.distance_m ?? 99) < 2.2 || r.ducks_near ? 1500 : 300));
    if (this.previous) {
      const p = this.previous, moved = r.room !== p.room || Math.hypot((r.x ?? 0) - (p.x ?? 0), (r.z ?? 0) - (p.z ?? 0)) > 0.55;
      if (moved) boredom -= 0.8 * fresh;
    }
    this.boredom = r.boredom = clamp(boredom);
    const reward = this.previous ? needReward(this.previous, r) : 0;
    this.visits[place] = { last: now, count: (seen?.count || 0) + 1 };
    const need = describeNeeds(r);
    const mask = actionMask(ctx).map((ok, i) => ok && !(this.blocked[ACTION_NAMES[i]] > now));
    mask[0] = true;
    const result = this.net.step([...encodeSenses(r), ...ACTION_NAMES.map(n => age(this.recent[n], 600))], mask, reward, dt);
    this.recent[result.name] = now;
    this.previous = { ...r };
    return { action: ACTIONS[result.action], prob: result.probs[result.action], needs: need.words };
  }
}
