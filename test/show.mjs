import * as S from "../Assets/Scripts/SunMath.ts";
const w={panes:S.crossWindow(120,130,90,6),facingDeg:180,latitudeDeg:48.14};const eye=160,u=450;const deg=(y,d)=>Math.atan2(y,d)*180/Math.PI;
for(const [n,t] of [["Dec",S.DECEMBER],["Mar",0],["Jun",S.JUNE]]){const z=w.panes.flatMap(p=>S.patchOnFloor(p,S.sunFromWindow(w,t,12),1e6,1e6)).map(q=>q.z);const a=Math.min(...z),b=Math.max(...z);console.log(n,"noon patch",a.toFixed(0),b.toFixed(0),"seen at",deg(-eye,u-a).toFixed(0),b<u?deg(-eye,u-b).toFixed(0):"feet", ...[90,200,230,250,300].map(z=>z+": "+S.hoursText(S.sunDay(w,t,{x:0,z},25).hours)))}
const d=new S.SkyDial(48.14,1.5,0.16);console.log("dial",d.toDial(S.JUNE,12),d.toDial(S.DECEMBER,12),S.daylight(48.14,S.JUNE));
