import {OriBrain} from './ori-brain.js';
import {ACTIONS,ACTION_NAMES,actionMask} from './actions.js';
import {SENSE_NAMES,encodeSenses} from './senses.js';
import {needReward,describeNeeds} from './needs.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const room=a=>a.to==='clearing'?'outside':a.to;
// besides the senses: how restless I am, and my short-term memory of when I last did each thing
const inputs=[...SENSE_NAMES,'curiosity','social_interest','boredom',...ACTION_NAMES.map(n=>'since: '+n)];
export class IdleMind {
  constructor(saved={},seed=7){
    const opts={inputNames:inputs,actionNames:ACTION_NAMES,seed};
    this.net=OriBrain.wake(saved.net,opts);
    this.visits=saved.visits||{};
    this.recent=saved.recent||{};
    this.social=saved.social||{};
    this.boredom=saved.boredom??0.2;
    this.previous=null;
    this.blocked={};
  }
  toJSON(){return {net:this.net,visits:this.visits,recent:this.recent,social:this.social,boredom:this.boredom};}
  interrupt(){this.previous=null;this.net.interrupt();}
  fail(name,now){this.blocked[name]=now+90;this.interrupt();}
  decide(r,ctx,now){
    // Time is in seconds. Nothing here says what to do. It only measures how new
    // this moment is, and turns a long stretch of sameness into a feeling: boredom.
    const age=(t,period)=>t==null?1:clamp((now-t)/period);
    const weather=[Math.round(r.night||0),r.rain_mm_h>0,!!r.companion,...(r.snow_mm_h>.05||r.snow_m>.01?['snow']:[])].join('/');
    const novelty=k=>{
      const v=this.visits[k];
      return !v?1:Math.max(age(v.last,240),v.weather!==weather?.55:0);
    };
    const id=r.companion?.id||'guest';
    const near=r.companion?.distance_m<2;
    const social=r.companion?age(this.social[id],300):0;
    const place=r.sector||r.room;
    const fresh=novelty(place);
    // Boredom builds while nothing is new (about five minutes to full), and
    // something new (a place not seen lately, a companion come close again,
    // a touch) eases it. Like warmth or charge, it only says how it feels.
    const dt=this.lastT==null?0:Math.max(0,now-this.lastT);
    this.lastT=now;now=Math.round(now);      // whole seconds, so saving never blurs when something was
    // company is not boring: restlessness builds five times slower beside someone, or with the ducks about
    let boredom=Math.min(1,(this.boredom??0.2)+dt/(near||r.ducks_near?1500:300));
    if(this.previous){
      const p=this.previous;
      const moved=r.room!==p.room || Math.hypot(r.x-p.x,r.z-p.z)>.55;
      if(moved)boredom-=.8*fresh;
      if(near && p.companion?.distance_m>=2)boredom-=.6*social;
      if((r.touch_N||0)>.5)boredom-=.3;
    }
    this.boredom=r.boredom=clamp(boredom);
    const reward=this.previous?needReward(this.previous,r):0;
    if(near)this.social[id]=now;
    this.visits[place]={last:now,weather,x:r.x??null,z:r.z??null,count:(this.visits[place]?.count||0)+1};
    const need=describeNeeds(r);
    const curiosity=clamp(Math.max(fresh,boredom)-Math.max(need.levels.charge,need.levels.rest,need.levels.warmth,need.levels.dry));
    const mask=actionMask({...ctx,companionNear:near}).map((ok,i)=>ok && !(this.blocked[ACTION_NAMES[i]]>now));
    mask[0]=true;
    const since=ACTION_NAMES.map(n=>age(this.recent[n],600));
    const result=this.net.step([...encodeSenses(r),curiosity,social,this.boredom,...since],mask,reward,dt);
    this.previous=r;
    this.recent[result.name]=now;
    return {action:ACTIONS[result.action],prob:result.probs[result.action],needs:need.words,curiosity,social};
  }
}

