"use strict";
/* Wschody i zachody: czas, zasłonięcie przez góry i szansa na kolorowe niebo.
   Ładowany przed app.js, korzysta z jego funkcji dopiero po starcie. */
const RAD=Math.PI/180;
function sunPos(lat,lon,h){ // wysokość i azymut środka tarczy w stopniach, h = godziny od północy pierwszego dnia
 const d=(t0+h*36e5)/864e5-10957.5,g=(357.529+.98560028*d)*RAD,q=280.459+.98564736*d,
 L=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*RAD,e=23.439*RAD,dec=Math.asin(Math.sin(e)*Math.sin(L)),ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),
 H=(280.46062+360.98564737*d+lon)*RAD-ra,p=lat*RAD;
 return{alt:Math.asin(Math.sin(p)*Math.sin(dec)+Math.cos(p)*Math.cos(dec)*Math.cos(H))/RAD,
  az:(Math.atan2(-Math.cos(dec)*Math.sin(H),Math.sin(dec)*Math.cos(p)-Math.cos(dec)*Math.sin(p)*Math.cos(H))/RAD+360)%360}}
const sunMemo=new Map();
function riseSet(lat,lon,d){ // wschód i zachód nad płaskim horyzontem
 const k=lat.toFixed(2)+","+lon.toFixed(2)+","+d;if(sunMemo.has(k))return sunMemo.get(k);
 const noon=d*24+12-lon/15+off,find=(a,b)=>{for(let i=0;i<22;i++){const m=(a+b)/2;sunPos(lat,lon,m).alt>-.833?a=m:b=m}return a}; // a = Słońce nad horyzontem
 const r={rise:find(noon,noon-12),set:find(noon,noon+12)};sunMemo.set(k,r);return r}
const hm=h=>{const m=Math.round(h*60)%1440;return `${m/60|0}:${String(m%60).padStart(2,"0")}`};
const dest=(la,lo,az,km)=>{const d=km/6371,p=la*RAD,a=az*RAD,q=Math.asin(Math.sin(p)*Math.cos(d)+Math.cos(p)*Math.sin(d)*Math.cos(a));return[q/RAD,lo+Math.atan2(Math.sin(a)*Math.sin(d)*Math.cos(p),Math.cos(d)-Math.sin(p)*Math.sin(q))/RAD]};

/* ---------- horyzont z gór wokół wybranego miejsca ---------- */
const AZ0=40,AZ1=320,horizons=new Map();
async function buildHorizon(p){
 const out=new Float32Array(AZ1-AZ0+1).fill(-3),dist=[];for(let d=.15;d<200;d*=1.03)dist.push(d);
 const tiles=new Map(),jobs=[];
 for(let az=AZ0;az<=AZ1;az+=2)for(const d of dist){const[la,lo]=dest(p.lat,p.lon,az,d),z=d<15?11:d<60?9:7,[x,y]=px(la,lo,z),k=z+"/"+(x>>8)+"/"+(y>>8);
  if(!tiles.has(k)){tiles.set(k,null);jobs.push(demTile(z,x>>8,y>>8).then(t=>tiles.set(k,t)))}}
 await Promise.all(jobs);if([...tiles.values()].filter(t=>!t).length>tiles.size/4)throw new Error("brak terenu");
 for(let az=AZ0;az<=AZ1;az+=2){let best=-3;for(const d of dist){const[la,lo]=dest(p.lat,p.lon,az,d),z=d<15?11:d<60?9:7,[x,y]=px(la,lo,z),t=tiles.get(z+"/"+(x>>8)+"/"+(y>>8));if(!t)continue;
   const h=Math.max(0,t[(y&255)*256+(x&255)]),a=Math.atan((h-p.ele-2-d*d/(2*6371)*.87*1000)/(d*1000))/RAD;if(a>best)best=a} // 0,87: krzywizna Ziemi pomniejszona o refrakcję
  out[az-AZ0]=best}
 for(let i=1;i<out.length-1;i+=2)out[i]=(out[i-1]+out[i+1])/2;return out}
function horizonOf(p){const k=p.lat+","+p.lon;if(!horizons.has(k)){horizons.set(k,"wait");buildHorizon(p).then(h=>{horizons.set(k,h);refresh()},()=>horizons.set(k,null))}const h=horizons.get(k);return h==="wait"?null:h}
function localSun(p,d){ // pierwsza i ostatnia minuta, gdy Słońce wystaje nad góry; undefined = jeszcze nie wiadomo
 const hz=horizonOf(p);if(!hz)return;const{rise,set}=riseSet(p.lat,p.lon,d);let a=null,b=null;
 for(let h=rise-.6;h<=set+.6;h+=1/60){const s=sunPos(p.lat,p.lon,h);if(s.alt<-2.6||s.az<AZ0||s.az>=AZ1)continue;
  const ap=s.alt+1.02/Math.tan((s.alt+10.3/(s.alt+5.11))*RAD)/60+.267,i=s.az-AZ0|0,f=s.az-AZ0-i;if(ap>hz[i]+(hz[i+1]-hz[i])*f){a??=h;b=h}}
 return a==null?null:{rise:a,set:b}}

/* ---------- kolory nieba ---------- */
// Barwy daje światło zza horyzontu padające od spodu na chmury wysokie i średnie.
// Promień oświetlający chmurę na 4–10 km ociera się o ziemię ok. 200–350 km w stronę Słońca, więc tam musi być przejaśnienie.
const KM=[80,180,300],sky=new Map();let skyT;
const skyFocus=()=>{const c=sel||{lat:map.getCenter().lat,lon:map.getCenter().lng};return{lat:Math.round(c.lat/.2)*.2,lon:Math.round(c.lon/.3)*.3}};
const skyKey=f=>f.lat.toFixed(1)+"_"+f.lon.toFixed(1);
function ensureSky(force){clearTimeout(skyT);skyT=setTimeout(async()=>{
 if(map.getZoom()<8)return;const f=skyFocus(),k=skyKey(f),old=sky.get(k);if(!force&&old&&Date.now()<old.exp)return;
 sky.set(k,{...old,exp:Date.now()+6e4}); // blokada powtórek, także po błędzie
 const pts=["rise","set"].flatMap(e=>{const az=sunPos(f.lat,f.lon,riseSet(f.lat,f.lon,2)[e]).az;return KM.map(km=>dest(f.lat,f.lon,az,km))});
 const ids=Object.keys(MODELS),v=["cloud_cover_low","cloud_cover_mid"];
 const q=`latitude=${pts.map(p=>p[0].toFixed(2))}&longitude=${pts.map(p=>p[1].toFixed(2))}&hourly=${v}&models=${ids.map(m=>MODELS[m].id)}&forecast_days=${DAYS}&timezone=${encodeURIComponent(TZ)}`;
 try{const r=await fetch((PROXY?"api/forecast?":"https://api.open-meteo.com/v1/forecast?")+q,{cache:force?"reload":"default",headers:PROXY&&force?{"X-Refresh":"1"}:{}});if(!r.ok)throw new Error(r.status);
  const d=await r.json(),pick=i=>Object.fromEntries(ids.map(m=>[m,v.map(x=>d[i].hourly[`${x}_${MODELS[m].id}`])]));
  sky.set(k,{exp:Date.now()+TTL,rise:[0,1,2].map(pick),set:[3,4,5].map(pick)});refresh()}
 catch(e){setTimeout(()=>ensureSky(),65e3)}},force?0:500)}
const lerpH=(a,h)=>{if(!a)return null;const i=Math.floor(h),x=a[i],y=a[Math.min(i+1,a.length-1)];return x==null?null:(x+((y??x)-x)*(h-i))/100};
function canvasScore(c){const P=[[0,.05],[.15,.4],[.3,.85],[.45,1],[.65,1],[.85,.5],[1,.12]];for(let i=1;i<P.length;i++)if(c<=P[i][0]){const[a,b]=[P[i-1],P[i]];return a[1]+(b[1]-a[1])*(c-a[0])/(b[0]-a[0])}return .12}
const DIRS=["na północy","na północnym wschodzie","na wschodzie","na południowym wschodzie","na południu","na południowym zachodzie","na zachodzie","na północnym zachodzie"];
function skyEvent(d,ev){
 const f=skyFocus(),h=riseSet(f.lat,f.lon,d)[ev],S=sky.get(skyKey(f)),ns=around(f.lat,f.lon),o={d,ev,h,az:sunPos(f.lat,f.lon,h).az};
 if(!S||!S[ev]||!ns)return o;
 const places=sel?[sel]:shown,H=clamp(Math.round(h),0,DAYS*24-1),seen=places.map(p=>at(around(p.lat,p.lon),p.ele,H)).filter(Boolean).sort((a,b)=>b.vis-a.vis);if(!seen.length)return o;
 const best=seen[seen.length*.1|0],n=near(ns);let k=0,s=0,C=0,W=0;
 for(const m in MODELS){if(off_.has(m)||!n.m[m])continue;const hi=lerpH(n.m[m].high,h),mi=lerpH(n.m[m].mid,h);if(hi==null||mi==null)continue;
  const path=S[ev].map(p=>{const lo=lerpH(p[m][0],h),md=lerpH(p[m][1],h);return lo==null||md==null?null:(1-lo)*(1-.6*md)});if(path.includes(null))continue;
  const c=1-(1-hi)*(1-.8*mi),w=.2*path[0]+.4*path[1]+.4*path[2];k++;s+=canvasScore(c)*w;C+=c;W+=w}
 if(!k)return o;C/=k;W/=k;s=s/k*best.vis;
 const dir=DIRS[Math.round(o.az/45)%8],hidden=best.vis<.4;
 o.s=s;o.level=hidden?0:s>=.55?3:s>=.32?2:0;
 o.verdict=hidden?"Niebo za chmurami":s>=.55?"Duża szansa na kolory":s>=.32?"Możliwe kolory":C<.2&&W>=.5?"Czyste niebo, spokojne barwy":"Raczej bez kolorów";
 const why=hidden?[(sel?"To miejsce jest":"Szczyty są")+" w niskich chmurach"]:[C<.2?"Mało wysokich chmur":C<.8?"Są wysokie chmury do podświetlenia":"Niebo zasnute chmurami",W>=.6?`przejaśnienie ${dir}`:W<.35?`chmury ${dir} zasłonią światło`:`częściowe chmury ${dir}`];
 if(!hidden&&s<.32&&C>=.2&&C<.8&&W>=.35)why.splice(0,2,"Modele nie są zgodne co do chmur"); // średnie wyglądają dobrze, ale żaden model nie daje obu warunków naraz
 o.why=why.join(", ")+"."+(!hidden&&best.sea>=.35?" W dole morze chmur.":"");return o}

/* ---------- pasek nieba nad godzinami ---------- */
const mix=(a,b,t)=>`rgb(${a.map((x,i)=>Math.round(x+(b[i]-x)*clamp(t,0,1)))})`;
const glow=o=>mix([150,160,172],[226,84,62],((o.s??0)-.12)/.45),halo=o=>mix([196,204,212],[246,176,120],((o.s??0)-.12)/.45);
function drawSky(day,a,z){ // a, z: pierwsza i ostatnia pokazana godzina
 const R=skyEvent(day,"rise"),Z=skyEvent(day,"set"),box=$("sky"),bar=$("skybar"),X=h=>clamp((h-day*24-a)/(z+1-a)*100,0,100),N="#26364f",D="#dbe9f3";
 bar.style.background=`linear-gradient(90deg,${N} 0,${N} ${X(R.h-1)}%,${glow(R)} ${X(R.h-.1)}%,${halo(R)} ${X(R.h+.4)}%,${D} ${X(R.h+1.1)}%,${D} ${X(Z.h-1.1)}%,${halo(Z)} ${X(Z.h-.4)}%,${glow(Z)} ${X(Z.h+.1)}%,${N} ${X(Z.h+1)}%,${N} 100%)`;
 box.replaceChildren(...[[R,"Wschód"],[Z,"Zachód"]].map(([o,t])=>{const b=el("button",o.ev),l=sel?localSun(sel,day):undefined;
  const i=el("i");i.style.background=`linear-gradient(${halo(o)},${glow(o)})`;const x=el("span"),top=el("b","",`${t} ${hm(o.h)}`);
  x.append(top,el("span","v",o.verdict??(loading?"Sprawdzam niebo…":"Brak prognozy nieba")));
  let w=o.why||"";if(l)w=`${o.ev==="rise"?"Tu Słońce wychodzi":"Tu Słońce znika"} ok. ${hm(l[o.ev])}. ${w}`;else if(l===null)w=`Tego dnia góry zasłaniają tu Słońce. ${w}`;
  if(w)x.append(el("small","",w));b.append(i,x);b.onclick=()=>setHour(Math.floor(o.h));b.title=`Pokaż godzinę ${Math.floor(o.h)%24}:00`;return b}))}
