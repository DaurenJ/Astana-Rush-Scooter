// Дорога непрерывна. Номер ближайшей полосы нужен только старым событиям и доставке.
import {avenue, laneX, CFG} from './config.js';
export function steer(st,dt,dx,keys,canCross,control={}){
  const lo=laneX(avenue.leftWalk,st.distance), hi=laneX(2,st.distance);
  const clamp=x=>Math.max(lo,Math.min(hi,x));
  const before=st.x;
  // Clear the old target on reversal. A long fling cannot queue a trip across the road.
  if(control.start || control.stop || (dx && dx*(st.aim-before)<0))st.aim=before;
  // Preserve a complete short flick delivered between two animation frames.
  if(control.start)st.singleFlick=!control.down;
  if(control.stop || control.down || keys)st.singleFlick=false;
  const limit=(control.down || st.singleFlick)?2.65:1.25;
  const gap=Math.max(-limit,Math.min(limit,st.aim+dx-before));
  st.aim=clamp(before+gap);
  if(keys)st.aim=clamp(before+keys*14*dt);
  const remaining=st.aim-before;
  // A short time constant for small corrections, with a smooth speed limit for evasive turns.
  const rate=19;
  const follow=1-Math.exp(-dt*42);
  const step=keys?remaining:Math.sign(remaining)*Math.min(Math.abs(remaining)*follow,rate*dt);
  let x=clamp(before+step);
  if(Math.abs(x-st.aim)<.003)x=st.aim;
  // Старая эстакада. Не пускаем в опору, но оставляем возможность развернуться.
  if(avenue.classic){
    const mid=-CFG.roadHalf-CFG.median/2;
    const side=Math.sign(before-mid)||1;
    if((x-mid)*side<1.05 && (x-before)*side<0 && !canCross()){
      st.aim=x=mid+side*Math.min(1.05,Math.abs(before-mid));
    }
  }
  st.x=x;
  st.vx=(x-before)/Math.max(dt,.001);
  let nearest=avenue.leftWalk;
  for(let l=nearest+1;l<=2;l++){
    if(x<(laneX(l-1,st.distance)+laneX(l,st.distance))*.5)break;
    nearest=l;
  }
  if(nearest!==st.lane){st.prevLane=st.lane;st.lane=nearest;}
  st.fromX=x;
}
