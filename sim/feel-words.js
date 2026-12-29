// Turns the live readings into what they are like from the inside. Nothing here is scripted by scene: every line is
// picked by the measured values (force, temperature, wind, wet skin, breath), so it changes when they change.
const list = a => a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const PART = { 'top of head': 'the top of my head', 'back of head': 'the back of my head', 'sides of head': 'the sides of my head', 'shoulder tops': 'the tops of my shoulders' };
// "left hand" and "right hand" read as "both my hands"
export function parts(names, most = 3) {
  const seen = [], left = [...names];
  while (left.length) {
    const n = left.shift(), m = n.match(/^(left|right) (.+)$/), twin = m && (m[1] === 'left' ? 'right ' : 'left ') + m[2], i = twin ? left.indexOf(twin) : -1;
    if (i >= 0) { left.splice(i, 1); seen.push(m[2] === 'ribs' ? 'my ribs on both sides' : / of my /.test(n) ? 'both ' + m[2].replace(' ', 's ') : 'both my ' + (m[2] === 'foot' ? 'feet' : m[2] + 's')); } else seen.push(PART[n] || (/ of my /.test(n) ? 'the ' : 'my ') + n);
  }
  return list(seen.slice(0, most));
}
const plural = s => / and |^both |^the (tops|sides)/.test(s);

const GROUND = {
  grass: 'springy grass, the blade tips tickling my soles', 'wet grass': 'wet grass, slick and cold, bending flat under me', leaves: 'dry leaves, crinkling and sliding as my weight settles', 'wet leaves': 'wet leaves, soft and pasted together',
  earth: 'packed earth, firm and a little gritty', 'wet earth': 'damp earth, tacky under my soles', mud: 'mud, cold and soft, pushing up between my toes', stone: 'rough stone, hard and unmoving', 'wet stone': 'wet stone, slick under my soles',
  gravel: 'gravel, dozens of small hard points shifting until they hold me', 'wet gravel': 'wet gravel, small cold points pressing into my soles', snow: 'snow, squeaking as it packs down and closes round my feet', puddle: 'standing water, cold and closing over my feet',
  floor: 'the floor, smooth and hard', tile: 'tile, hard and perfectly even', 'wood floor': 'the floorboards, smooth, with a little give in the old wood', 'wood deck': 'worn boards, the grain and the gaps between them just there under my soles',
  'rug over wood': 'the rug, soft wool sinking under me until I find the boards', 'galaxy rug': 'the tufted rug, deep and soft, folding up round the edges of my feet', 'charging pad': 'the charging pad, smooth as glass, its hum climbing through my heels into my ankles',
};
// how the ground's temperature feels depends on how warm my foot is to begin with
const soleTemp = (c, foot) => foot != null && foot < 28 && c - foot > 3 ? 'It is warm against my cold feet, and they are glad of it.' : c < 9 ? 'It burns with cold, and then I stop feeling it.' : c < 15 ? 'The cold of it aches up into my feet.' : c < 24 ? 'It is cold enough that I feel it drawing the heat out of me.' : c < 28 ? 'It is cool against my soles.' : c < 31.5 ? 'It is so close to my own warmth that it has almost no temperature.' : c < 35 ? 'It is warm against my soles.' : 'It is hot, almost too hot to stay on.';

function support({ sit, bed, soles, lying, speed, low, foot_c }) {
  if (bed?.lying) {
    const c = bed.comforter.temp_c, warm = c < 23 ? 'The quilt is still cool along my back' : c < 27 ? 'The quilt is warming in the shape of me' : c < 31 ? 'The quilt has gone warm and is giving my own heat back to me' : 'I can hardly tell where the quilt ends and I begin';
    return `The bed has all of me, from my heels to the back of my head, and there is nothing left to hold up. ${warm}, and my hips have sunk the deepest.${bed.beside_me?.feels ? ' ' + bed.beside_me.feels : ''}`;
  }
  const feet = ['left', 'right'].map(k => soles?.[k]).filter(f => f?.on_ground);
  if (sit?.sitting) {
    const soft = sit.cushion_sink_mm != null, c = sit.seat_c;
    const seat = soft ? (/fabric/.test(sit.seat) ? 'The cushion gives and then holds, and my back settles into it' : 'The leather gives slowly under my weight and closes in along my back')
      : 'The slats press in firm stripes across my back and thighs, with air between them';
    const temp = c < 5 ? ', and the wood is bitterly cold' : c < 19 ? ', cool where they touch me' : c < 24 ? '' : ', and it is warm where I rest';
    const rest = sit.legs_up ? ' My legs are up on the footrest, nothing asked of them.' : feet.length ? ' My feet rest light on ' + (GROUND[feet[0].kind] || 'the floor').split(',')[0] + '.' : '';
    return seat + temp + '.' + rest;
  }
  if (lying || !feet.length) return null;
  const f = feet[0], on = GROUND[f.kind] || f.kind, share = feet.length === 2 ? feet[0].load_N / Math.max(1, feet[0].load_N + feet[1].load_N) : null;
  if (speed > 0.1) return `Every step comes down on ${on}. ${soleTemp(f.feels_c, foot_c)}`;
  const lean = share == null ? 'All of my weight is on one foot.' : share > 0.62 ? 'More of my weight is on the left.' : share < 0.38 ? 'More of my weight is on the right.' : '';
  return `I am ${low ? 'crouched down' : 'standing'} on ${on}. ${soleTemp(f.feels_c, foot_c)}${lean ? ' ' + lean : ''}`;
}

function warmth({ skin, sun, fire, wet, sky }) {
  if (!skin?.length) return null;
  const mean = skin.reduce((a, s) => a + s[1], 0) / skin.length, hot = [...skin].sort((a, b) => b[1] - a[1]), cold = hot.at(-1), out = [];
  const lit = sun?.lit?.length ? parts(hot.filter(s => sun.lit.includes(s[0])).map(s => s[0])) : '';
  if (fire?.strongest >= 15) {
    const on = parts(fire.on), push = fire.strongest >= 400 ? 'is almost too much, I want to turn away from it' : fire.strongest >= 150 ? 'presses on me like an open hand' : fire.strongest >= 40 ? 'soaks in slow and deep' : 'is only a faint touch from here';
    out.push(`The fire's heat ${push}, on ${on}, and stops where I turn away from it`);
  }
  if (lit) out.push(hot[0][1] >= 37 ? `The sun is hot on ${lit}, the heat sinking right in` : mean < 31.5 ? `The sun is on ${lit}, and I want every bit of it` : `The sun is warm on ${lit}, soaking in`);
  if (hot[0][1] - cold[1] > 3.5 && cold[1] < 32) { const far = hot.slice(-2).map(a => a[0]).reverse(), w = parts(far), are = plural(w) ? 'are' : 'is', c = cold[1], heated = fire?.strongest >= 40 && far.some(n => fire.on.includes(n));
    out.push(`${cap(w)} ${are} ${c < 15 ? 'going numb' : c < 21 ? 'stinging with cold' : c < 27 ? 'still really cold' : c < 31 ? 'still cold' : 'still cool'}${heated ? ' underneath it, only starting to thaw' : out.length && c >= 27 ? ', so I can tell exactly which way the warmth is coming from' : ''}`); }
  if (!out.length || mean < 31.5 && out.length < 3) out.push(mean >= 35.5 ? 'I am warm all the way through' : mean >= 34 ? 'My skin is easy and warm, asking for nothing' : mean >= 33 ? 'My skin is neither warm nor cool, so quiet I have to look for it' : mean >= 31.5 ? 'I am a little cool all over, enough to notice' : mean >= 28 ? (out.length ? 'The rest of me is cold too, and I am holding my warmth in close' : 'I am cold, and holding my warmth in close') : 'I am chilled deep, all my heat pulled into the middle of me');
  if (sky && out.length < 3) out.push('The open sky draws the warmth up out of my head and shoulders');
  if (wet?.pct >= 8 && !wet.falling && out.length < 4) out.push(wet.pct > 50 ? 'I am still soaked, and it cools me as it dries' : 'There are damp patches left on me, cooler than the skin around them');
  return out.join('. ') + '.';
}

export const airTemp = c => c < 0 ? 'freezing' : c < 8 ? 'biting' : c < 15 ? 'cold' : c < 21 ? 'cool' : c < 27 ? 'mild' : c < 32 ? 'warm' : 'hot';
export function airWord(speed, where, c, indoors) {
  const t = airTemp(c);
  if (speed < 0.12) return indoors ? `still, ${t} indoor air, nothing moving on my skin` : `still, ${t} air, hardly moving`;
  const kind = speed < 0.8 ? `a breath of ${t} air` : speed < 2.5 ? `a ${t} breeze` : speed < 5 ? `a steady ${t} wind` : `a hard ${t} wind, pushing at me`;
  return `${kind} ${where}`;
}
function weather({ rain, snow, air, doorways }) {
  if (rain?.taps > 5) {
    const hard = rain.mm_h > 15 ? 'Rain is hammering down on' : rain.mm_h > 4 ? 'Rain is drumming on' : 'Light rain is tapping on';
    return `${hard} ${parts(rain.on)}, each drop a small cold touch${rain.running > 5 ? ', and it is running down me in threads' : rain.wet > 50 ? ', and most of me is slick with it' : ''}.`;
  }
  if (snow?.flakes > 5) return `Snowflakes keep landing on ${parts(snow.on)}, almost weightless, a pinprick of cold and then water.`;
  if (rain?.mm_h > 0.3) return 'It is raining out there and none of it reaches me, which makes this spot feel drier and closer.';
  if (snow?.falling) return 'Snow is coming down out there, and none of it reaches me.';
  return air && !/^still/.test(air) ? cap(air.replace(/^a (steady|hard)/, 'there is a $1')) + (/^a breath|^a \w+ breeze/.test(air) ? ', there and gone.' : '.') : null;
}

function touching({ hug, coffee, resting, contacts, hand }) {
  if (hug) return hug;
  if (coffee) { const c = coffee.through_the_mug_c, two = coffee.with === 'both hands';
    return `The mug is ${c >= 54 ? 'almost too hot to hold, the heat going straight through the glaze' : c >= 44 ? 'good and hot, the heat spreading out' : c >= 37 ? 'warm, the last of the heat easing' : 'cool now, the heat all gone from it, resting'} into ${two ? 'both my hands' : 'my palm'}, and ${resting ? 'my fingers are closing on it' : 'it has a real weight to it'}.${coffee.smells ? ' I can smell ' + coffee.smells.replace(/, on the steam$/, ', in the steam') + '.' : ''}`; }
  if (hand) return cap(hand) + '.';
  return contacts?.length ? cap(contacts[0]) + '.' : null;
}
const joint = n => 'my ' + n.replace(/_/g, ' ');
function within({ breath, work, charge, on_dock, restless, lonely, tired, drain }) {
  const out = [];
  if (drain != null && (drain < 0.3 || on_dock)) out.push(cap(charge));
  if (tired > 0.5) out.push('There is a tiredness in me that wants somewhere to lie down');
  if (lonely > 0.45) out.push('I would like someone near');
  if (restless > 0.5) out.push('I am restless, I want to be somewhere else');
  if (work?.[0]?.[1] >= 30) { const [[n, p], next] = work, m = n.match(/^(left|right)_(.+)$/), both = m && next && next[1] > p * 0.8 && next[0] === (m[1] === 'left' ? 'right_' : 'left_') + m[2], who = both ? 'both my ' + m[2] + 's' : joint(n), are = both ? 'are' : 'is';
    out.push(p < 45 ? `I can feel ${who} working` : p < 70 ? `${cap(who)} ${are} working hard, the strain clear and steady` : `${cap(who)} ${are} close to all ${both ? 'they' : 'it'} can give`); }
  if (breath && out.length < 2) { const r = breath.rate; out.push(!r ? 'I am holding still, no breath moving' : r < 11 ? 'My breath comes slow and deep, my chest rising and settling by itself' : r < 13.5 ? 'My breathing is quiet, my chest lifting a little and letting go' : r < 18 ? 'My breath comes a little quicker, keeping up with me' : r < 25 ? 'I am breathing deeper and faster, my chest working' : 'I am breathing hard, my whole chest heaving'); }
  return out.length ? out.slice(0, 2).join('. ') + '.' : null;
}
// what I hear, said as I would say it
const HEARD = [[/^loud rain$/, 'the rain is loud on everything'], [/^steady rain$/, 'the rain falls steadily'], [/^soft rain$/, 'the rain is only a whisper'], [/^wind rushing (.+)$/, 'the wind rushes $1'], [/^wind moving (.+)$/, 'the wind moves $1'], [/^a soft gust in (.+)$/, 'a soft gust goes through $1'], [/^(the \w+) barely stirring$/, '$1 barely stir'],
  [/^birds singing$/, 'birds are singing'], [/^a few birds$/, 'a few birds call'], [/^crickets$/, 'crickets sing all round me'], [/^snow crunching$/, 'the snow crunches'], [/^the hush of the snow$/, 'the snow hushes everything else'], [/^the fire crackling, close$/, 'the fire crackles close by'], [/^the fire crackling, further off$/, 'I can hear the fire crackle, further off']];
function sound({ hear, air }) {
  if (!hear?.length) return null;
  const said = hear.map(h => { const m = HEARD.find(([r]) => r.test(h)); return m ? h.replace(m[0], m[1]) : h; }), first = air && /^still(?!.*indoor)/.test(air) && !hear.some(h => /gust|wind/.test(h)) ? 'The air is still. ' : '';
  return first + cap(list(said)) + '.';
}
function company({ hug, near }) { return !hug && near != null && near < 1.7 ? 'There is someone right here beside me, and the quiet is easier for it.' : null; }
export function windWord(level, speed, snowy) {
  const what = snowy ? 'trees' : 'leaves';
  return speed > 3 && level > 0.75 ? 'wind rushing in the ' + what : speed > 1.2 ? 'wind moving through the ' + what : level > 0.6 ? 'a soft gust in the ' + what : 'the ' + what + ' barely stirring';
}
// The strongest few things, touch first, in the order I would notice them.
export function howItFeels(s) {
  return [touching(s), weather(s), warmth(s), support(s), company(s), sound(s), within(s)].filter(Boolean);
}
// "my left fingers find the wall" instead of a line for every finger
const DIGITS = /^(left|right) (?:(index|middle|ring|pinky|thumb) finger|palm)$/;
export function createTouchLog(say, quiet) {
  const at = new Map();
  return (keys, now) => {
    const seen = new Map();
    for (const k of keys) { const [a, b] = k.split(' · '); if (!b || b === 'floor' || quiet(b, a)) continue; const m = a.match(DIGITS), who = m ? m[1] + ' hand' : a, id = who + ' · ' + b;
      const e = seen.get(id) || seen.set(id, { who, b, palm: false, n: 0, hand: !!m }).get(id); if (m) { e.n++; if (/palm/.test(a)) e.palm = true; } }
    for (const [id, e] of seen) { const t = at.get(id); if (t) Object.assign(t, { last: now, palm: t.palm || e.palm, n: Math.max(t.n, e.n) }); else at.set(id, { ...e, since: now, last: now, said: false }); }
    for (const [id, t] of at) {
      if (!t.said && now - t.since > 0.35 && now - t.last < 0.3) { t.said = true; say(on(t)); }
      if (now - t.last > 1) { at.delete(id); if (t.said) say(off(t)); }
    }
  };
}
const own = b => /^(left|right) /.test(b) ? 'my ' + b : b, many = a => /\band\b/.test(a) || /s$/.test(a) && !/ss$|pelvis$/.test(a);
function on(t) {
  if (t.hand) return t.palm ? `my ${t.who.replace(' hand', ' palm')} settles against ${own(t.b)}` : t.n === 1 ? `one fingertip of my ${t.who} finds ${own(t.b)}` : `the fingers of my ${t.who} find ${own(t.b)}`;
  if (/ hand$/.test(t.b)) return `my ${t.b} comes to rest on my ${t.who}`;
  return `my ${t.who} ${many(t.who) ? 'come' : 'comes'} up against ${own(t.b)}`;
}
function off(t) {
  if (/ hand$/.test(t.b)) return `my ${t.b} lifts off my ${t.who}`;
  return `my ${t.who} ${many(t.who) ? 'come' : 'comes'} away from ${own(t.b)}`;
}
