// Руль: герой едет за пальцем. Дорога непрерывна, номер ближайшей полосы нужен событиям и доставке.
// Настройки в одном месте: их же возьмёт любой другой транспорт.
import {avenue, laneX, CFG} from './config.js';
import {ride, limits} from './rides.js';
// settle — за сколько секунд догоняем палец; topSpeed — м/с вбок; punch — м/с², разгон вбок без рывка;
// keySpeed — м/с со стрелок (всё в rides.js). AHEAD — м, насколько палец может обогнать героя.
const AHEAD=4.5;
// Занос на тормозе, радианы: прямо — чуть ведёт корму, со стрелкой — глубже. 0 и 0 — выключить.
const DRIFT={straight:.14,turn:.2,from:5,max:.6};
// Задний привод: держишь поворот под газом — корму выносит наружу, отпустил — качнётся обратно. tail — рад, 0 — выключить.
const REAR={tail:.15,after:.1,grow:.4,full:14};
// c: {dx — ход пальца в метрах, keys, stop, speed, canCross()}
export function steer(st,dt,c){
  if(!(dt>0))return;
  const {dx=0,keys=0,canCross}=c, pace=Math.max(7,c.speed||0);
  const FEEL=ride(), [lo,hi]=limits(st.distance);
  const clamp=x=>Math.max(lo,Math.min(hi,x));
  const before=st.x, mid=-CFG.roadHalf-CFG.median/2;
  let v=st.vx||0, x, lead=0;
  const drifting=FEEL.road && st.brakeHeld && (c.speed||0)>DRIFT.from;
  if(st.wind)st.aim=clamp((st.aim??before)+st.wind*dt);
  if(FEEL.road){
    // Машина: руль поворачивает нос, и только потом она едет вбок — по дуге, а не скольжением на соседнюю линию.
    // чем медленнее едет, тем меньше уходит вбок; стоя на месте не сдвинется
    // … но в пробке руль вывернут сильнее: на 5 км/ч тоже можно юркнуть в окно
    const run=c.speed||0, side=Math.min(FEEL.topSpeed,run*.5+3.4*Math.min(1,run/2.2));
    st.keyT=keys?(st.keyT||0)+dt:0;             // короткое нажатие — чуть подвинуться, долгое — уйти в другую полосу
    const press=Math.min(side,FEEL.keySpeed*(.55+.45*Math.min(1,st.keyT/.28)));
    if(keys)st.aim=before;
    else{
      if(c.stop)st.aim=clamp(before+v*.12);
      if(dx && dx*(st.aim-before)<0)st.aim=before+Math.max(-.3,Math.min(.3,st.aim-before));
      const raw=before+Math.max(-AHEAD,Math.min(AHEAD,st.aim+dx-before));
      st.aim=clamp(raw);
      st.scrape=dx && Math.abs(raw-st.aim)>.01 && Math.abs(before-st.aim)<.2 ? 3 : 0;
    }
    x=before;
    let want=0;
    for(let n=Math.max(1,Math.ceil(dt/.006)),h=dt/n,i=0;i<n;i++){
      want=keys ? keys*press : Math.max(-side,Math.min(side,(st.aim-x)*(drifting?4:FEEL.follow)));
      v+=(want-v)*(1-Math.exp(-h*(drifting?6.5:keys?10.5:FEEL.turn)));x+=v*h;
    }
    if(keys)st.aim=clamp(x+v*.075);              // отпустил — встала, где отпустил
    lead=want-v;                                 // нос смотрит чуть дальше, чем машина уже едет
  }else if(keys){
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
  // Тормоз: корму ведёт наружу, отпустил — машина чуть качнётся обратно и выпрямится.
  const push=keys||(Math.abs(st.aim-x)>.35?Math.sign(st.aim-x):0);
  if(drifting){
    if(!st.driftOn)st.driftSide=Math.abs(v)>.6?Math.sign(v):-(st.driftSide||1);   // прямо — то в одну, то в другую сторону
    if(push)st.driftSide=push;
  }
  st.driftOn=drifting;
  const power=FEEL.road && keys && !drifting ? Math.min(1,Math.max(0,st.keyT-REAR.after)/REAR.grow)*Math.min(1,(c.speed||0)/REAR.full) : 0;
  const sway=power?keys*REAR.tail*power:drifting?st.driftSide*(push?DRIFT.turn:DRIFT.straight)*Math.min(1,(c.speed-DRIFT.from)/7+.25):0;
  for(let n=Math.max(1,Math.ceil(dt/.01)),h=dt/n,i=0;i<n;i++){
    st.driftV=(st.driftV||0)+((sway-(st.drift||0))*85-(st.driftV||0)*12)*h;st.drift=(st.drift||0)+st.driftV*h;
  }
  const soft=rate=>1-Math.exp(-dt*rate), gap=st.aim-x, hot=drifting || pace>11 && (Math.abs(gap)>3.3) ? 1 : power>.7 ? .34 : 0;      // .34 — следы шин есть, а визга и вибрации на каждом повороте нет
  st.slip=(st.slip||0)+(hot-(st.slip||0))*soft(hot?13:3.6);
  const nose=(st.psi||0)-(st.driftWas||0);st.driftWas=st.drift;
  st.psi=st.drift+nose+(Math.max(-.52,Math.min(.52,Math.atan2(v+lead*.45,Math.max(FEEL.road?5:13,FEEL.road?c.speed||0:pace))*(.8+.45*st.slip)))-nose)*soft((FEEL.road?17:13)-5*st.slip);
  if(FEEL.road)st.psi=Math.max(-DRIFT.max,Math.min(DRIFT.max,st.psi));
  st.wheel=(st.wheel||0)+(Math.max(-1,Math.min(1,gap*.7+v*.05+(FEEL.road?keys*.45:0)-(drifting||power?st.drift*1.8:st.slip*Math.sign(v)*.5)))-(st.wheel||0))*soft(18);
  let nearest=avenue.leftWalk;
  for(let l=nearest+1;l<=2;l++){
    if(x<(laneX(l-1,st.distance)+laneX(l,st.distance))*.5)break;
    nearest=l;
  }
  if(nearest!==st.lane){st.prevLane=st.lane;st.lane=nearest;}
  st.fromX=x;
}
