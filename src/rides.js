// Транспорт на выбор. Всё, чем самокат, скутер и машина отличаются в езде, — здесь.
// half — половина ширины при столкновениях, front/back — метры вперёд и назад от центра;
// settle — за сколько секунд догоняем палец; topSpeed, punch, keySpeed — боковая скорость, разгон вбок и скорость со стрелок;
// у машины follow — как настойчиво едет за пальцем, turn — как быстро слушается руля;
// bank — наклон двухколёсных; harm — урон от лобового удара, %; pull — разгон после удара;
// road — машина: не прыгает, поэтому на проезжей части всегда есть проезд; тротуар — по желанию.
import {avenue, laneX} from './config.js';
const KEY='astanaScooter.ride';
export const RIDES={
  kick:{name:'Самокат',motor:'kick',half:.2,front:.3,back:.3,high:1.75,low:.8,speed:1,settle:.125,topSpeed:10.5,punch:72,keySpeed:8,bank:.34,harm:52,pull:.5,hum:1},
  moped:{name:'Скутер',motor:'moped',half:.27,front:.6,back:.6,high:1.75,low:.95,speed:1.06,settle:.14,topSpeed:9.8,punch:62,keySpeed:7.5,bank:.44,harm:44,pull:.55,hum:.72},
  mini:{name:'Компакт',half:0.88,front:1.84,back:1.78,high:1.45,low:1.45,speed:1.32,follow:12,turn:28,topSpeed:10.8,keySpeed:7.6,harm:38,pull:1.1,hum:.62,road:true},
baby:{name:'Малыш',half:0.86,front:1.74,back:1.74,high:1.5,low:1.5,speed:1.27,follow:14,turn:32,topSpeed:12.4,keySpeed:8.6,harm:46,pull:1.25,hum:.78,road:true},
  van:{name:'Микрик',half:0.9,front:1.78,back:1.78,high:1.85,low:1.85,speed:1.24,follow:10.5,turn:24,topSpeed:9.8,keySpeed:7,harm:36,pull:.95,hum:.68,pay:1.4,road:true},
  jeep:{name:'Вездеход',half:0.96,front:2.02,back:1.96,high:1.7,low:1.7,speed:1.28,follow:10.5,turn:24,topSpeed:9.8,keySpeed:7,harm:24,pull:1,hum:.5,road:true},
  car:{name:'Camry',half:0.95,front:2.27,back:2.22,high:1.45,low:1.45,speed:1.42,follow:11.5,turn:27,topSpeed:10.5,keySpeed:7,harm:34,pull:1,hum:.5,road:true},
  suv:{name:'Джип',half:0.94,front:2.28,back:2.28,high:1.77,low:1.77,speed:1.4,follow:11,turn:25,topSpeed:10.2,keySpeed:7.2,harm:19,pull:1.1,hum:.42,pay:1.15,road:true},
  police:{name:'Патруль',half:0.93,front:2.28,back:2.28,high:1.42,low:1.42,speed:1.52,follow:13,turn:30,topSpeed:11.8,keySpeed:8.1,harm:22,pull:1.4,hum:.38,pay:1.25,patrol:true,road:true},
  sport:{name:'Спорт',half:0.93,front:2.28,back:2.28,high:1.42,low:1.42,speed:1.56,follow:13.5,turn:31,topSpeed:12.2,keySpeed:8.4,harm:32,pull:1.5,hum:.36,road:true},
};
// гараж: порядок и цены; «Компакт» есть у всех. pay выше — во сколько раз больше платят
export const GARAGE=[['mini',0],['baby',12000],['van',25000],['jeep',45000],['car',70000],['suv',110000],['sport',160000],['police',Infinity]];
// патрульную не продают: её отдают тому, кто столько раз ушёл от погони
export const ESCAPES=10;
let id='mini';      // новичок сразу садится в машину
// компактная вышла 1.01.2027: кто ездил на седане, один раз пересаживается на неё, потом выбор его
try{if(localStorage.getItem(KEY)==='car' && !localStorage.getItem(KEY+'.mini')){localStorage.setItem(KEY,'mini');}localStorage.setItem(KEY+'.mini','1');}catch{/* приватный режим */}
try{const v=new URLSearchParams(location.search).get('ride')||localStorage.getItem(KEY);if(v in RIDES)id=v;}catch{/* приватный режим */}
export const rideId=()=>id;
export const ride=()=>RIDES[id];
// примерка в гараже: машину видно, но выбор не запоминается
export function tryRide(v){if(v in RIDES)id=v;}
// последняя машина — для кнопки в меню
export function lastCar(){try{const v=localStorage.getItem(KEY+'.car');if(RIDES[v]?.road)return v;}catch{/* */}return RIDES[id].road?id:'mini';}
export function chooseRide(v){
  if(!(v in RIDES))return;
  id=v;
  try{localStorage.setItem(KEY,v);if(RIDES[v].road)localStorage.setItem(KEY+'.car',v);}catch{/* приватный режим */}
}
// туннель сужает улицу до проезжей части: перед въездом прижимает к дороге плавно
// развилка: пока островок не начался, асфальта шире — можно перейти с рукава на рукав (fork.js)
export const SPREAD={lo:0,hi:0};
export const NARROW={from:1e6,to:-1e6,lo:0,hi:0};
// где можно ехать поперёк улицы
export function limits(s){
  if(!RIDES[id].road)return [laneX(avenue.leftWalk,s),laneX(2,s)];
  // машина заезжает и на тротуары; на проспекте слева — разделитель с LRT, туда ей нельзя
  const lo=avenue.classic ? laneX(-1,s)-.28 : laneX(avenue.leftWalk,s)-.05-SPREAD.lo, hi=laneX(2,s)+.05+SPREAD.hi;
  if(s<NARROW.from-24 || s>NARROW.to+1)return [lo,hi];
  const k=Math.max(0,Math.min(1,(s-NARROW.from+24)/20));
  return [lo+(Math.max(lo,NARROW.lo)-lo)*k,hi+(Math.min(hi,NARROW.hi)-hi)*k];
}
