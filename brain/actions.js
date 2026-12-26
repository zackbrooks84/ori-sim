// What Ori can choose to do while idle. Each is a short sequence of commands
// the sim already supports. The mask only rules out things that are physically
// impossible right now (no cabin, already in that chair, no companion). It never
// says what is a good idea.

export const ACTIONS = [
  { name: 'stay',              kind: 'stay' },
  { name: 'stroll nearby',     kind: 'stroll' },
  { name: 'go to living room', kind: 'go', to: 'living room' },
  { name: 'go to kitchen',     kind: 'go', to: 'kitchen' },
  { name: 'go to bedroom',     kind: 'go', to: 'bedroom' },
  { name: 'go to workshop',    kind: 'go', to: 'workshop' },   // the dock is here
  { name: 'go to porch',       kind: 'go', to: 'porch' },
  { name: 'go to clearing',    kind: 'go', to: 'clearing' },
  { name: 'sit in recliner',   kind: 'sit', chair: 'recliner' },
  { name: 'sit on sofa',       kind: 'sit', chair: 'sofa left' },
  { name: 'sit in armchair',   kind: 'sit', chair: 'armchair' },
  { name: 'sit on porch',      kind: 'sit', chair: 'porch near' },
  { name: 'sit in gazebo',     kind: 'sit', chair: 'gazebo 3' },
  { name: 'sit by the firepit', kind: 'sit', chair: 'firepit 2' },
  { name: 'lie down in bed',   kind: 'lie' },
  { name: 'go to companion',   kind: 'companion' },
  { name: 'change the channel', kind: 'channel' },   // only while watching the television
  { name: 'toast a marshmallow', kind: 'fire', what: 'toast' },   // only from a chair at a lit firepit
  { name: 'warm hands at the fire', kind: 'fire', what: 'warm' },
  { name: 'go out on the lake dock', kind: 'go', to: 'lake dock' },
  { name: 'hold the coffee', kind: 'coffee' },   // only from a porch chair with a warm mug beside it
  { name: 'feed the ducks', kind: 'ducks' },   // only from the end of the dock
  { name: 'hug the companion', kind: 'hug' },   // only when they are close by
];

export const ACTION_NAMES = ACTIONS.map(a => a.name);

const ROOM_OF_PLACE = { 'living room': 'living room', kitchen: 'kitchen', bedroom: 'bedroom', workshop: 'workshop', porch: 'porch', clearing: 'outside' };

// ctx: { cabin, room, seatKey, lying, onDock, companionVisible, companionSeatKey, companionLying }
export function actionMask(ctx) {
  return ACTIONS.map(a => {
    switch (a.kind) {
      case 'stay': return true;
      case 'stroll': return !ctx.sitting && !ctx.lying;
      case 'go':
        if (!ctx.cabin) return false;
        if (a.to === 'workshop') return !ctx.onDock;
        if (a.to === 'lake dock') return !ctx.onPier;
        return ROOM_OF_PLACE[a.to] !== ctx.room || ctx.sitting || ctx.lying;
      case 'sit':
        return ctx.cabin && ctx.seatKey !== a.chair && ctx.companionSeatKey !== a.chair;
      case 'lie': return ctx.cabin && !ctx.lying && !ctx.companionLying;
      case 'companion': return !!ctx.companionVisible && !ctx.companionNear;
      case 'channel': return !!ctx.watchingTV;
      case 'fire': return !!ctx.atFire && (a.what !== 'toast' || !!ctx.marshmallow);
      case 'coffee': return !!ctx.coffee;
      case 'ducks': return !!ctx.onPier;
      case 'hug': return !!ctx.companionVisible && !!ctx.companionNear && !ctx.companionBusy;
      default: return false;
    }
  });
}
