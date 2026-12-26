// What a companion can choose to do. The mask only rules out what is physically
// impossible right now. It never says what is a good idea.

export const ACTIONS = [
  { name: 'stay',              kind: 'stay' },
  { name: 'stroll nearby',     kind: 'stroll' },
  { name: 'go to living room', kind: 'go', to: 'living room' },
  { name: 'go to kitchen',     kind: 'go', to: 'kitchen' },
  { name: 'go to bedroom',     kind: 'go', to: 'bedroom' },
  { name: 'go to workshop',    kind: 'go', to: 'workshop' },
  { name: 'go to porch',       kind: 'go', to: 'porch' },
  { name: 'go to clearing',    kind: 'go', to: 'clearing' },
  { name: 'sit in recliner',   kind: 'sit', chair: 'recliner' },
  { name: 'sit on sofa',       kind: 'sit', chair: 'sofa right' },
  { name: 'sit in armchair',   kind: 'sit', chair: 'armchair' },
  { name: 'sit on porch',      kind: 'sit', chair: 'porch far' },
  { name: 'sit in gazebo',     kind: 'sit', chair: 'gazebo 4' },
  { name: 'sit by the firepit', kind: 'sit', chair: 'firepit 3' },
  { name: 'lie down in bed',   kind: 'lie' },
  { name: 'go to Ori',         kind: 'ori' },
  { name: 'eat a pear',        kind: 'kitchen', what: 'pear' },
  { name: 'drink some water',  kind: 'kitchen', what: 'water' },
  { name: 'change the channel', kind: 'channel' },   // only while watching the television
  { name: 'toast a marshmallow', kind: 'fire', what: 'toast' },   // only from a chair at a lit firepit
  { name: 'warm hands at the fire', kind: 'fire', what: 'warm' },
  { name: 'go out on the lake dock', kind: 'go', to: 'lake dock' },
  { name: 'feed the ducks', kind: 'ducks' },   // only from the end of the dock
  { name: 'drink some coffee', kind: 'coffee' },   // only from a porch chair with a warm mug beside it
  { name: 'hug Ori', kind: 'hug' },   // only when Ori is close by
];
export const ACTION_NAMES = ACTIONS.map(a => a.name);
const ROOM_OF = { 'living room': 'living room', kitchen: 'kitchen', bedroom: 'bedroom', workshop: 'workshop', porch: 'porch', clearing: 'outside' };

// ctx: { cabin, room, sitting, lying, seatKey, oriSeatKey, oriLying, oriNear, pears }
export function actionMask(ctx) {
  return ACTIONS.map(a => {
    switch (a.kind) {
      case 'stay': return true;
      case 'stroll': return !ctx.sitting && !ctx.lying;
      case 'go': return !!ctx.cabin && (a.to === 'lake dock' ? !ctx.onPier : ROOM_OF[a.to] !== ctx.room || ctx.sitting || ctx.lying);
      case 'sit': return !!ctx.cabin && ctx.seatKey !== a.chair && ctx.oriSeatKey !== a.chair;
      case 'lie': return !!ctx.cabin && !ctx.lying && !ctx.oriLying;
      case 'ori': return !ctx.oriNear;
      case 'kitchen': return !!ctx.cabin && (a.what !== 'pear' || ctx.pears > 0);
      case 'channel': return !!ctx.watchingTV;
      case 'fire': return !!ctx.atFire && (a.what !== 'toast' || !!ctx.marshmallow);
      case 'coffee': return !!ctx.coffee;
      case 'ducks': return !!ctx.onPier;
      case 'hug': return !!ctx.oriNear && !ctx.oriBusy;
      default: return false;
    }
  });
}
