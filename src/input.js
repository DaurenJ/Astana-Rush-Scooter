// Каждый поворот пальца — одно действие. Горизонтальные команды не задерживают прыжки.
import { CFG } from './config.js';

// Чувствительность свайпа: множитель длины движения пальца
const SWIPE={low:1.6,mid:1,high:.72}, SWIPE_KEY='astanaScooter.swipe';
let sense='mid';
try{const v=localStorage.getItem(SWIPE_KEY);if(v in SWIPE)sense=v;}catch{/* приватный режим */}
export const swipeSense=()=>sense;
export function setSwipeSense(v){
  if(!(v in SWIPE))return;
  sense=v;
  try{localStorage.setItem(SWIPE_KEY,v);}catch{/* приватный режим */}
}

export function createInput(el, onDouble = () => {}) {
  // Horizontal gestures are continuous on streets. Keep discrete events for LRT switches.
  const queue = [], pressed=new Set();
  let drag=0, px0=0, py0=0, steering=false;
  let scale=1, travel=0, fresh=false, cancelled=false, axisY=false, verticalX=0, verticalY=0;
  // The first few millimetres are for aiming. Longer drags cover the road.
  // Integrate the curve, not event speed, so coalesced moves give the same result.
  const response=u=>u*(17.5-7.5/(1+Math.abs(u)*12));
  function dragBy(delta){
    const next=travel+delta/scale;
    drag+=(response(next)-response(travel))/SWIPE[sense];
    travel=next;
  }
  addEventListener('keyup',e=>pressed.delete(e.code));
  function wheel(){
    const dx=drag, start=fresh, stop=cancelled;
    drag=0;fresh=cancelled=false;
    return {dx,start,stop,down:id!==null&&steering, keys:Number(pressed.has('ArrowRight')||pressed.has('KeyD'))-Number(pressed.has('ArrowLeft')||pressed.has('KeyA'))};
  }
  const lateral = a => a === 'left' || a === 'right';
  let sx=0, sy=0, id=null, fired=false, jumpLeft=0;

  // keepFinger — забыть команды, но не палец: после прилавка удержание продолжает работать
  function clear(keepFinger=false){
    queue.length=0;drag=0;pressed.clear();fresh=false;cancelled=true;travel=0;
    jumpLeft=0;
    if(keepFinger===true)return;
    id=null;holding=false;
  }
  function push(a){
    if (a==='slide') {jumpLeft=0;if(queue.includes('slide'))return;}
    // Разворот отменяет ещё не начатые шаги в прежнюю сторону.
    if (lateral(a)) {
      for(let i=queue.length-1;i>=0;i--)
        if(lateral(queue[i]) && queue[i]!==a) queue.splice(i,1);
    }
    // Прыжок и подкат должны пройти даже при серии из трёх боковых свайпов.
    if(queue.length===3 && !lateral(a)){
      for(let i=queue.length-1;i>=0;i--){
        if(lateral(queue[i])){queue.splice(i,1);break;}
      }
    }
    if(queue.length<3)queue.push(a);
  }
  const keys = {
    ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
    ArrowUp:'jump',KeyW:'jump',Space:'jump',ArrowDown:'slide',KeyS:'slide'
  };
  addEventListener('keydown',e=>{
    if((e.code==='ShiftLeft'||e.code==='ShiftRight') && !e.repeat && !e.target.closest?.('input,textarea')){onDouble();return;}
    const a=keys[e.code];
    if(!a || e.target.closest?.('input,textarea,select,[contenteditable=true]') ||
       (e.code==='Space' && e.target.closest?.('button')))return;
    e.preventDefault();
    if(lateral(a))pressed.add(e.code);
    if(!e.repeat)push(a);
  });

  // Палец можно не отрывать: влево, вверх, вправо — каждый поворот движения даёт новое действие.
  // Длинный свайп в одну сторону — один шаг; второй такой же — после короткой остановки пальца.
  // Удержание на месте с самого касания — ускорение, пока палец на экране.
  // Двойное касание: два коротких нажатия почти в одном месте, без движения пальца.
  const HOLD=.28, REST=85;
  let threshold=CFG.swipeMin, downT=0, tapT=-1e9, tapX=0, tapY=0;
  let last=null, lx=0, ly=0, moveT=0, heldT=0, holding=false;
  el.addEventListener('pointerdown',e=>{
    if(id!==null || !e.isPrimary || e.button!==0 || e.target.closest('button,input,textarea,select'))return;
    scale=Math.max(1,Math.min(el.clientWidth,el.clientHeight*.65));
    travel=0;axisY=false;px0=e.clientX;py0=e.clientY;steering=false;id=e.pointerId; sx=lx=e.clientX; sy=ly=e.clientY; fired=false; downT=moveT=e.timeStamp;
    last=null; heldT=0; holding=false;
    threshold=Math.max(16,Math.min(CFG.swipeMin,el.clientWidth*.056))*SWIPE[swipeSense()];
    el.setPointerCapture?.(id);
    e.preventDefault();
  });
  el.addEventListener('contextmenu',e=>{if(!e.target.closest?.('input,textarea,a'))e.preventDefault();});
  function read(e,final=false){
    if(id!==e.pointerId)return;
    const px=e.clientX, py=e.clientY, stepX=px-lx, stepY=py-ly;
    const offset=px-px0, vertical=py-py0;
    const ax=Math.abs(offset),ay=Math.abs(vertical);
    // The vertical axis has to win deliberately. A curved thumb drag stays on the road.
    if(!steering && !axisY && Math.max(ax,ay)>=4){
      if(ay>ax*1.32){axisY=true;verticalX=px;verticalY=py;}
      else if(ax>=4){
        steering=true;fresh=true;
        px0+=Math.sign(offset)*2;
      }
    }
    if(steering){
      const delta=px-px0;
      if(ay>Math.abs(delta)*1.7 && ay>5){
        if(ay>=threshold && ay>Math.abs(delta)*2){
          axisY=true;steering=false;verticalX=px;verticalY=py;
          sx=px0;sy=py0;last=null;
        }
      }else if(Math.abs(delta)>=1.35 || (final && Math.abs(delta)>.25)){
        dragBy(delta);
        px0=px;py0=py;
      }
      fired=true;holding=false;
    }else if(axisY && Math.abs(px-verticalX)>Math.max(4,Math.abs(py-verticalY)*1.35)){
      axisY=false;steering=true;fresh=true;travel=0;
      dragBy(px-verticalX);px0=px;py0=py;last=null;sx=verticalX;sy=verticalY;
      fired=true;holding=false;
    }
    if(axisY && Math.abs(py-verticalY)>3){verticalX=px;verticalY=py;}
    if(Math.hypot(stepX,stepY)>=2){
      // палец постоял — следующий свайп считаем с этого места, можно и в ту же сторону
      if(last && e.timeStamp-moveT>REST){last=null;sx=lx;sy=ly;}
      moveT=e.timeStamp;
      // продолжение того же свайпа: точка отсчёта едет вместе с пальцем
      if(last){
        const along=stepX*last[0]+stepY*last[1], across=Math.abs(stepX*last[1])+Math.abs(stepY*last[0]);
        if(along>0 && along>=across*.7){sx=px;sy=py;}
      }
      lx=px;ly=py;
    }
    const dx=px-sx,dy=py-sy;
    const x=Math.abs(dx),y=Math.abs(dy),major=Math.max(x,y);
    // Поворот без отрыва требует движения увереннее, чтобы дуга пальца не стала лишним действием.
    if(steering && y>=x)return;
    if(axisY && x>=y)return;
    if(major<threshold*(last?1.5:1))return;
    if(last && major<1.4*Math.min(x,y))return;
    // Диагональному жесту даём немного больше пути, чтобы определить направление.
    if(!last && !final && major<1.45*threshold && major<1.22*Math.min(x,y))return;
    const dir=x>y ? [Math.sign(dx),0] : [0,Math.sign(dy)];
    sx=px;sy=py;
    if(last && dir[0]===last[0] && dir[1]===last[1])return;
    fired=true;last=dir;
    push(dir[0] ? (dir[0]<0?'left':'right') : (dir[1]<0?'jump':'slide'));
  }
  el.addEventListener('pointermove',e=>read(e));
  el.addEventListener('pointerup',e=>{
    if(id!==e.pointerId)return;
    read(e,true);
    id=null;
    const held=holding;holding=false;
    if(fired || held || e.timeStamp-downT>HOLD*1000){tapT=-1e9;return;}
    if(e.timeStamp-tapT<420 && Math.hypot(sx-tapX,sy-tapY)<90){tapT=-1e9;onDouble();}
    else{tapT=e.timeStamp;tapX=sx;tapY=sy;}
  });
  const cancel=e=>{if(id===e.pointerId){id=null;holding=false;drag=0;cancelled=true;}};
  el.addEventListener('pointercancel',cancel);
  el.addEventListener('lostpointercapture',cancel);
  addEventListener('blur',clear);

  function next(st){
    if(jumpLeft>0 && !st.air){jumpLeft=0;return 'jump';}
    for(let i=0;i<queue.length;i++){
      const a=queue[i];
      if(lateral(a) && st.laneT<1){
        const dir=a==='left'?-1:1;
        if((st.lane-st.prevLane)*dir>=0)continue;
      }
      queue.splice(i,1);
      const second=st.wings>0 && !st.airJump && st.railX==null;   // кумыс: прыжок в воздухе
      if(a==='jump' && st.air && st.edgeTime<=0 && !second){
        if(st.vy<0)jumpLeft=CFG.jumpBuffer;
        i--;
        continue;
      }
      if(a==='slide'){jumpLeft=0;if(st.air?st.dropping:st.slideT>0){i--;continue;}}
      return a;
    }
  }
  return {next,clear,wheel,nudge(dx){drag+=dx;},
    get holding(){return holding;},
    tick(dt){
      jumpLeft=Math.max(0,jumpLeft-dt);
      if(id===null || holding || fired)return;
      heldT+=dt;
      if(heldT>=HOLD)holding=true;
    }};
}
