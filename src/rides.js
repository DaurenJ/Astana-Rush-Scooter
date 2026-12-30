// Транспорт на выбор. Всё, чем самокат, скутер и машина отличаются в езде, — здесь.
// half — половина ширины при столкновениях, front/back — сколько метров вперёд и назад от центра;
// road — только по проезжей части, без прыжков: дорога для неё строится с гарантированным проездом.
import {avenue, laneX} from './config.js';
const KEY='astanaScooter.ride';
export const RIDES={
  kick:{name:'Самокат',half:.2,front:.3,back:.3,high:1.75,low:.8,speed:1,settle:.05,topSpeed:21,punch:300,keySpeed:12,lean:1,hum:1},
  moped:{name:'Скутер',half:.27,front:.6,back:.6,high:1.75,low:.95,speed:1.06,settle:.062,topSpeed:18,punch:230,keySpeed:11,lean:1.35,hum:.72},
  car:{name:'Машина',half:.74,front:1.85,back:1.85,high:1.45,low:1.45,speed:1.12,settle:.105,topSpeed:12,punch:95,keySpeed:8.5,lean:.22,hum:.5,road:true},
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
