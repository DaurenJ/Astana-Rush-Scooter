// Транспорт на выбор. Всё, чем самокат, скутер и машина отличаются в езде, — здесь.
// half — половина ширины при столкновениях, front/back — метры вперёд и назад от центра;
// settle — за сколько секунд догоняем палец; topSpeed, punch, keySpeed — боковая скорость, разгон вбок и скорость со стрелок;
// у машины follow — как настойчиво едет за пальцем, turn — как быстро слушается руля;
// bank — наклон двухколёсных; harm — урон от лобового удара, %; pull — разгон после удара;
// road — машина: не прыгает, поэтому на проезжей части всегда есть проезд; тротуар — по желанию.
import {avenue, laneX} from './config.js';
const KEY='astanaScooter.ride';
export const RIDES={
  kick:{name:'Самокат',half:.2,front:.3,back:.3,high:1.75,low:.8,speed:1,settle:.125,topSpeed:10.5,punch:72,keySpeed:8,bank:.34,harm:52,pull:.5,hum:1},
  moped:{name:'Скутер',half:.27,front:.6,back:.6,high:1.75,low:.95,speed:1.06,settle:.14,topSpeed:9.8,punch:62,keySpeed:7.5,bank:.44,harm:44,pull:.55,hum:.72},
  mini:{name:'Компакт',half:.56,front:1.4,back:1.35,high:1.45,low:1.45,speed:1.32,follow:12,turn:28,topSpeed:10.8,keySpeed:7.6,harm:38,pull:1.1,hum:.62,road:true},
  car:{name:'Седан',half:.66,front:1.75,back:1.7,high:1.45,low:1.45,speed:1.35,follow:11.5,turn:27,topSpeed:10.5,keySpeed:7,harm:34,pull:.95,hum:.5,road:true},
};
let id='kick';
// компактная вышла 1.01.2027: кто ездил на седане, один раз пересаживается на неё, потом выбор его
try{if(localStorage.getItem(KEY)==='car' && !localStorage.getItem(KEY+'.mini')){localStorage.setItem(KEY,'mini');}localStorage.setItem(KEY+'.mini','1');}catch{/* приватный режим */}
try{const v=new URLSearchParams(location.search).get('ride')||localStorage.getItem(KEY);if(v in RIDES)id=v;}catch{/* приватный режим */}
export const rideId=()=>id;
export const ride=()=>RIDES[id];
export function chooseRide(v){
  if(!(v in RIDES))return;
  id=v;
  try{localStorage.setItem(KEY,v);}catch{/* приватный режим */}
}
// где можно ехать поперёк улицы
export function limits(s){
  if(!RIDES[id].road)return [laneX(avenue.leftWalk,s),laneX(2,s)];
  // машина заезжает и на тротуары; на проспекте слева — разделитель с LRT, туда ей нельзя
  return [avenue.classic ? laneX(-1,s)-.28 : laneX(avenue.leftWalk,s)-.05,laneX(2,s)+.05];
}
