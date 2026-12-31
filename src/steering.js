// Руль: герой едет за пальцем. Дорога непрерывна, номер ближайшей полосы нужен событиям и доставке.
// Настройки в одном месте: их же возьмёт любой другой транспорт.
import {avenue, laneX, CFG} from './config.js';
import {ride, limits} from './rides.js';
// settle — за сколько секунд догоняем палец; topSpeed — м/с вбок; punch — м/с², разгон вбок без рывка;
// keySpeed — м/с со стрелок (всё в rides.js). AHEAD — м, насколько палец может обогнать героя.
const AHEAD=5.5;
// c: {dx — ход пальца в метрах, keys, stop, speed, canCross()}
export function steer(st,dt,c){
  if(!(dt>0))return;
  const {dx=0,keys=0,canCross}=c, pace=Math.max(7,c.speed||0);
  const FEEL=ride(), [lo,hi]=limits(st.distance);
  const clamp=x=>Math.max(lo,Math.min(hi,x));
  const before=st.x, mid=-CFG.roadHalf-CFG.median/2;
  let v=st.vx||0, x;
  if(keys){
    v+=(keys*FEEL.keySpeed-v)*(1-Math.exp(-dt*20));
    x=before+v*dt;
    st.aim=clamp(x+v*.03);
  }else{
    // Разворот: длинный остаток прежнего пути сразу забываем, герой слушается последнего движения.
    if(c.stop)st.aim=clamp(before+v*.04);
    if(dx && dx*(st.aim-before)<0)st.aim=before+Math.max(-.45,Math.min(.45,st.aim-before));
    const raw=before+Math.max(-AHEAD,Math.min(AHEAD,st.aim+dx-before));
    st.aim=clamp(raw);
    st.scrape=dx && Math.abs(raw-st.aim)>.01 && Math.abs(before-st.aim)<.2 ? 3 : 0;   // палец давит в бордюр
    // Газон между дорогами — переезд, а не место для езды: сносит к ближайшему краю.
    if(avenue.classic && !FEEL.road && Math.abs(st.aim-mid)<1.15){
      const side=Math.sign(st.aim-mid)||Math.sign(v)||1;
      st.aim+=side*Math.min(4.5*dt,1.15-Math.abs(st.aim-mid));
    }
    // Критически затухающая пружина: без перелёта и одинаково при 30, 60 и 120 кадрах.
    const w=2/FEEL.settle, k=w*dt, e=1/(1+k+.48*k*k+.235*k*k*k), gap=before-st.aim, tmp=(v+w*gap)*dt;
    let nv=(v-w*tmp)*e;
    x=st.aim+(gap+tmp)*e;
    const real=(x-before)/dt;
    // Разгон вбок ограничен, торможение — нет: иначе проскочим мимо пальца.
    const grow=FEEL.punch*dt*(v*real<0?2:1);
    const cap=Math.min(FEEL.topSpeed,Math.max(0,v*Math.sign(real))+grow);
    if(Math.abs(real)>cap){nv=Math.sign(real)*cap;x=before+nv*dt;}
    v=nv;
    if(Math.abs(x-st.aim)<.004 && Math.abs(v)<.15){x=st.aim;v=0;}
  }
  const inside=clamp(x);
  if(inside!==x){x=inside;v=0;}
  // Старая эстакада. Не пускаем в опору, но оставляем возможность развернуться.
  if(avenue.classic && !FEEL.road){
    const side=Math.sign(before-mid)||1;
    if((x-mid)*side<1.05 && (x-before)*side<0 && !canCross()){
      st.aim=x=mid+side*Math.min(1.05,Math.abs(before-mid));v=0;
    }
  }
  st.x=x;st.vx=v;
  // Нос смотрит туда, куда едем. Резкий рывок на скорости срывает корму: нос заносит дальше и он дольше возвращается.
  const soft=rate=>1-Math.exp(-dt*rate), gap=st.aim-x, hot=pace>11 && (Math.abs(gap)>2.2 || Math.abs(keys && v)>7) ? 1 : 0;
  st.slip=(st.slip||0)+(hot-(st.slip||0))*soft(hot?13:3.6);
  st.psi=(st.psi||0)+(Math.max(-.8,Math.min(.8,Math.atan2(v,Math.max(11,pace))*(1.05+.5*st.slip)))-(st.psi||0))*soft(24-13*st.slip);
  st.wheel=(st.wheel||0)+(Math.max(-1,Math.min(1,gap*.7+v*.05-st.slip*Math.sign(v)*.5))-(st.wheel||0))*soft(18);
  let nearest=avenue.leftWalk;
  for(let l=nearest+1;l<=2;l++){
    if(x<(laneX(l-1,st.distance)+laneX(l,st.distance))*.5)break;
    nearest=l;
  }
  if(nearest!==st.lane){st.prevLane=st.lane;st.lane=nearest;}
  st.fromX=x;
}
