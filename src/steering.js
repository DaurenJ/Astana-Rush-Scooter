// Дорога непрерывна. Номер ближайшей полосы нужен только старым событиям и доставке.
import {avenue, laneX, CFG} from './config.js';
export function steer(st,dt,dx,keys,canCross){
  const lo=laneX(avenue.leftWalk,st.distance), hi=laneX(2,st.distance);
  const clamp=x=>Math.max(lo,Math.min(hi,x));
  const before=st.x;
  const rate=14;
  if(dx && Math.sign(dx)!==Math.sign(st.aim-before))st.aim=before;
  st.aim=clamp(st.aim+dx);
  if(keys)st.aim=clamp(before+keys*rate*dt);
  let gap=st.aim-before;
  const step=keys?gap:gap*(1-Math.exp(-dt*23));
  let x=clamp(before+Math.sign(step)*Math.min(rate*dt,Math.abs(step)));
  if(Math.abs(x-st.aim)<.002)x=st.aim;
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
