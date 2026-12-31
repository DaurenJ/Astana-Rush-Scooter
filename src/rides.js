// Транспорт на выбор. Всё, чем самокат, скутер и машина отличаются в езде, — здесь.
// half — половина ширины при столкновениях, front/back — метры вперёд и назад от центра;
// settle — за сколько секунд догоняем палец; topSpeed, punch, keySpeed — боковая скорость, разгон вбок и скорость со стрелок;
// bank — наклон двухколёсных; harm — урон от лобового удара, %; pull — разгон после удара;
// road — только проезжая часть, без прыжков (дорога строится с проездом).
import {avenue, laneX} from './config.js';
const KEY='astanaScooter.ride';
export const RIDES={
  kick:{name:'Самокат',half:.2,front:.3,back:.3,high:1.75,low:.8,speed:1,settle:.085,topSpeed:14.5,punch:135,keySpeed:10,bank:.34,harm:52,pull:.5,hum:1},
  moped:{name:'Скутер',half:.27,front:.6,back:.6,high:1.75,low:.95,speed:1.06,settle:.095,topSpeed:13.5,punch:115,keySpeed:9.4,bank:.44,harm:44,pull:.55,hum:.72},
  car:{name:'Машина',half:.74,front:1.85,back:1.85,high:1.45,low:1.45,speed:1.12,settle:.108,topSpeed:12.5,punch:100,keySpeed:8.8,harm:34,pull:.6,hum:.5,road:true},
};
let id='kick';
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
  const left=avenue.wide?-2:avenue.yard?0:-1;
  return [laneX(left,s)-.28,laneX(1,s)+.28];
}
