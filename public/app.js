"use strict";
const REGIONS=[["Tatry",49.2,20.03,11,"Kasprowy Wierch"],["Tatry Niżne",48.94,19.6,10,"Chopok"],["Mała Fatra",49.2,19.05,11,"Veľký Rozsutec"],["Beskid Śląski",49.65,18.97,11,"Skrzyczne"],["Beskid Żywiecki i Babia Góra",49.52,19.35,11,"Babia Góra"],["Gorce i Beskid Wyspowy",49.61,20.15,11,"Turbacz"],["Pieniny i Beskid Sądecki",49.44,20.6,11,"Radziejowa"],["Beskid Niski",49.45,21.4,10,"Lackowa"],["Bieszczady",49.12,22.6,11,"Tarnica"],["Karkonosze i okolice",50.80,15.60,11,"Śnieżka"],["Góry Sowie i Stołowe",50.6,16.45,10,"Wielka Sowa"],["Śnieżnik i Jesioniki",50.15,17.03,10,"Śnieżnik"]];
const DAYS=5,STEP=50,NZ=98,TTL=90*60e3,TZ="Europe/Warsaw";
const MODELS={
 icon:{name:"ICON-EU",org:"DWD, siatka 7 km",id:"icon_eu",meta:"dwd_icon_eu_native",lv:[950,925,900,850,800,700,600,500],t:1},
 ukmo:{name:"UKMO Global",org:"Met Office, 10 km",id:"ukmo_global_deterministic_10km",meta:"ukmo_global_deterministic_10km",lv:[950,925,900,850,800,750,700,650,600,500]},
 arp:{name:"ARPEGE Europe",org:"Météo-France, 11 km",id:"meteofrance_arpege_europe",meta:"meteofrance_arpege_europe",lv:[950,925,900,850,800,750,700,650,600,500]},
 gfs:{name:"GFS",org:"NOAA, 25 km",id:"gfs_seamless",meta:"ncep_gfs025",lv:[950,925,900,875,850,825,800,775,750,700,650,600,500],h:1,t:1,w:[900,850,800,750,700]},
 gem:{name:"GEM",org:"Kanada, 15 km",id:"gem_global",meta:"cmc_gem_gdps_15km",lv:[950,925,900,875,850,800,750,700,650,600,500]},
 ecmwf:{name:"ECMWF",org:"Europa, 25 km",id:"ecmwf_ifs025",meta:"ecmwf_ifs025",lv:[925,850,700,600,500],wt:.5}}; // wt: połowa wagi, bo mało poziomów słabo określa górną granicę chmur
// GFS daje też wysokości poziomów ciśnienia dla pozostałych modeli
const PROXY=location.protocol!=="file:"; // w kontenerze zapytania idą przez nginx z pamięcią podręczną; plik z dysku pyta Open-Meteo wprost
let conf={},mapyBad=false;const meta={};
const $=i=>document.getElementById(i),clamp=(v,a,b)=>v<a?a:v>b?b:v;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const pct=v=>(v*100).toFixed(1).replace(".",",")+"%";

/* ---------- czas ---------- */
const today=new Intl.DateTimeFormat("sv-SE",{timeZone:TZ}).format(new Date());
const nowH=+new Intl.DateTimeFormat("en-GB",{timeZone:TZ,hour:"2-digit",hourCycle:"h23"}).format(new Date());
const off=(()=>{const d=new Date(),u=new Date(d.toLocaleString("en-US",{timeZone:"UTC"})),w=new Date(d.toLocaleString("en-US",{timeZone:TZ}));return Math.round((w-u)/36e5)})();
const t0=Date.parse(today+"T00:00Z")-off*36e5;
// Zakres podajemy datami, nie jako forecast_days: inaczej odpowiedź z pamięci podręcznej sprzed północy przesunęłaby prognozę o dobę
const lastDay=new Date(Date.parse(today)+(DAYS-1)*864e5).toISOString().slice(0,10);
const RANGE=`start_date=${today}&end_date=${lastDay}`;
const checkDay=d=>{for(const x of d)if(x?.hourly?.time?.[0]!==today+"T00:00")throw new Error("prognoza z innego dnia");return d};
const dayOver=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:TZ}).format(new Date())!==today;
const sunAlt=(lat,lon,h)=>sunPos(lat,lon,h).alt; // sky.js
const isDay=(h,la,lo)=>{const c=la==null?map.getCenter():{lat:la,lng:lo};return sunAlt(c.lat,c.lng,h+.5)>0};
let hour=nowH<14?Math.max(nowH,8):24+10;

/* ---------- wysokości terenu ---------- */
const demCache=new Map();
function demTile(z,x,y){
 const k=z+"/"+x+"/"+y;if(demCache.has(k))return demCache.get(k);
 const p=new Promise(res=>{const im=new Image();im.crossOrigin="anonymous";
  im.onload=()=>{const c=document.createElement("canvas");c.width=c.height=256;const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(im,0,0);
   const d=g.getImageData(0,0,256,256).data,o=new Int16Array(65536);for(let i=0;i<65536;i++)o[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;res(o)};
  im.onerror=()=>{demCache.delete(k);res(null)};im.src=(PROXY?"api/teren/":"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/")+k+".png"});
 if(demCache.size>250)demCache.delete(demCache.keys().next().value);
 demCache.set(k,p);return p}
const px=(la,lo,z)=>{const n=256*2**z,s=Math.sin(la*Math.PI/180);return[(lo+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n]};
async function demAt(la,lo,z=12){const[x,y]=px(la,lo,z),t=await demTile(z,x>>8,y>>8);return t?t[(y&255)*256+(x&255)]:null}
async function valleyFloor(la,lo){ // niski percentyl terenu wokół węzła: poniżej niego chmura byłaby pod ziemią
 const z=8,[x0,y0]=px(la+.1,lo-.15,z),[x1,y1]=px(la-.1,lo+.15,z),v=[];
 for(let y=y0;y<=y1;y+=2)for(let x=x0;x<=x1;x+=2){const t=await demTile(z,x>>8,y>>8);if(t)v.push(t[(y&255)*256+(x&255)])}
 v.sort((a,b)=>a-b);return v.length?Math.max(0,v[v.length*.07|0]):0}

/* ---------- prognoza: siatka węzłów ---------- */
const nodes=new Map();const failed=new Map();let off_=new Set();try{off_=new Set(JSON.parse(localStorage.getItem("off")||"[]").filter(m=>MODELS[m]))}catch(e){}if(off_.size>=Object.keys(MODELS).length)off_.clear();
const latStep=k=>.2*2**k,lonStep=k=>.3*2**k,lvl=()=>clamp(10-map.getZoom(),0,2);
const nk=(k,i,j)=>(i*2**k)+"_"+(j*2**k);
const stale=n=>!n||Date.now()>n.exp;
function restore(){try{const s=JSON.parse(localStorage.getItem("chmury5")||"null");if(s&&s.day===today)for(const n of s.nodes)nodes.set(n.key,n)}catch(e){}}
function persist(){for(const n of[60,25,10])try{return localStorage.setItem("chmury5",JSON.stringify({day:today,nodes:[...nodes.values()].slice(-n)}))}catch(e){}try{localStorage.removeItem("chmury5")}catch(e){}}
// Open-Meteo odrzuca zbyt wiele równoczesnych zapytań z jednego adresu: najwyżej 3 naraz i ponowienie po odmowie
let omBusy=0;const omWait=[];
async function omFetch(q,force){
 if(omBusy>=3)await new Promise(r=>omWait.push(r));else omBusy++;
 try{for(let n=1;;n++){const r=await fetch((PROXY?"api/forecast?":"https://api.open-meteo.com/v1/forecast?")+q,{cache:force?"reload":"default",headers:PROXY&&force?{"X-Refresh":"1"}:{}});
  if(r.status!==429||n>4||!/concurrent/i.test(await r.clone().text()))return r;await new Promise(s=>setTimeout(s,400*n+Math.random()*400))}}
 finally{omWait.length?omWait.shift()():omBusy--}}
const baseVars=m=>{const M=MODELS[m],v=["cloud_cover_low","cloud_cover_mid","cloud_cover_high",...M.lv.map(l=>`cloud_cover_${l}hPa`)];
 if(M.h)v.push(...M.lv.map(l=>`geopotential_height_${l}hPa`));if(M.t)v.push(...M.lv.map(l=>`temperature_${l}hPa`));if(M.w)v.push(...M.w.map(l=>`wind_speed_${l}hPa`));return v};
// Nginx oddaje przeterminowaną kopię od razu, a nowszą pobiera w tle: pytamy o nią po chwili
const oldCopy=r=>/STALE|UPDATING/.test(r.headers.get("X-Cache")||"");
const SOON=8e3,later=(st,n)=>Math.min(6e5,Math.max(st.wait||0,SOON)*2**Math.min(n,6))+500; // kolejne nieudane próby coraz rzadziej, najwyżej co 10 minut
async function getModel(m,pts,force,vars=baseVars){
 const M=MODELS[m],v=vars(m);
 const q=`latitude=${pts.map(p=>p.lat.toFixed(2))}&longitude=${pts.map(p=>p.lon.toFixed(2))}&hourly=${v}&models=${M.id}&${RANGE}&timezone=${encodeURIComponent(TZ)}`;
 let r=await omFetch(q,force),kept=false;
 if(force&&r.status===429){const c=await omFetch(q);if(c.ok){r=c;kept=true}} // przy limicie odświeżanie nie może zabrać modelu, który mamy w pamięci serwera
 if(!r.ok){const e=new Error(r.status);e.status=r.status;e.reason=(await r.json().catch(()=>({}))).reason||"";
  const s=+r.headers.get("Retry-After");e.wait=r.status===429&&s>0?clamp(s,2,3600)*1e3+1e3:6e4;throw e}
 const d=await r.json(),at=Date.parse(r.headers.get("X-Data-Date")||"")||Date.now();return{at,kept,old:oldCopy(r),d:checkDay(Array.isArray(d)?d:[d])}}
const pull=(pts,force,st,vars)=>Promise.all(Object.keys(MODELS).map(m=>getModel(m,pts,force,vars).then(r=>{failed.delete(m);if(r.old)st.old=true;if(r.kept)st.kept=true;return r},e=>{st.wait=Math.max(st.wait||0,e.wait||6e4);if(e.status===429)st.limit=/minute/i.test(e.reason)?st.limit||"min":"long";if(/api.?key/i.test(e.reason))st.badKey=true;failed.set(m,e.status===429?"limit":"error");return null})));
function expiry(rs,st={}){const got=rs.filter(Boolean),at=Math.min(...got.map(r=>r.at));
 return{at,exp:!rs.every(Boolean)?Date.now()+(st.wait||6e4):got.some(r=>r.old)?Date.now()+SOON:Math.max(at+TTL,Date.now()+6e5)}}
function baseNode(p,i,rs,floor,x){const n={...p,...x,floor,m:{},H:{},T:{},W:{}};
 Object.keys(MODELS).forEach((m,q)=>{if(!rs[q])return;const h=rs[q].d[i].hourly,M=MODELS[m];
  n.m[m]={low:h.cloud_cover_low,mid:h.cloud_cover_mid,high:h.cloud_cover_high,c:M.lv.map(l=>h[`cloud_cover_${l}hPa`])};
  if(M.h)M.lv.forEach(l=>n.H[l]=h[`geopotential_height_${l}hPa`].map(x=>x==null?null:Math.round(x)));
  if(M.t)n.T[m]=M.lv.map(l=>h[`temperature_${l}hPa`]);
  if(M.w)M.w.forEach(l=>n.W[l]=h[`wind_speed_${l}hPa`])});return n}
const errText=st=>st.limit==="min"?`Chwilowy limit zapytań o pogodę. Prognoza pobierze się sama za ${Math.ceil((st.wait||6e4)/1e3)} s.`:st.limit?"Limit darmowych zapytań o pogodę jest wyczerpany. Spróbuję ponownie za kilka minut.":st.badKey?"Open-Meteo odrzuciło klucz API. Popraw albo usuń zmienną OPEN_METEO_API_KEY w kontenerze.":"Nie udało się pobrać prognozy. Sprawdź połączenie i naciśnij Odśwież.";
let loading=false,again=false,retryT,tries=0;
const retry=st=>{clearTimeout(retryT);retryT=setTimeout(ensure,later(st,tries++))}; // bez force: gotowe modele są już w pamięci serwera i nie zużywają limitu
async function ensure(force){
 if(loading){again=true;return}
 if(map.getZoom()<8){say("Przybliż mapę, żeby zobaczyć prognozę chmur");refresh();return}
 const k=lvl(),b=map.getBounds(),la=latStep(k),lo=lonStep(k),need=[],view=[];
 for(let i=Math.floor(b.getSouth()/la);i<=Math.floor(b.getNorth()/la)+1;i++)for(let j=Math.floor(b.getWest()/lo);j<=Math.floor(b.getEast()/lo)+1;j++){
  const key=nk(k,i,j);view.push({key,lat:i*la,lon:j*lo});if(force||stale(nodes.get(key)))need.push({key,lat:i*la,lon:j*lo})}
 const old=()=>layer==="sun"?[]:view.filter(p=>{const n=nodes.get(p.key);return n&&(force||!n.w||Date.now()>n.w.exp)}); // temperaturę, wiatr i opady pobieramy dopiero, gdy są potrzebne
 if(!need.length&&!old().length){say();refresh();return}
 if(force)for(const n of nodes.values()){n.exp=0;if(n.w)n.w.exp=0} // reszta odświeży się po przesunięciu mapy
 loading=true;say(force?"Odświeżam prognozę…":need.length?"Pobieram prognozę chmur…":"Pobieram temperaturę, wiatr i opady…");refresh();const st={};let done=false;
 try{for(let s=0;s<need.length;s+=45){
  const pts=need.slice(s,s+45),[floors,rs]=await Promise.all([Promise.all(pts.map(p=>valleyFloor(p.lat,p.lon))),pull(pts,force,st)]);
  if(!rs[Object.keys(MODELS).indexOf("gfs")])throw new Error("brak danych");
  pts.forEach((p,i)=>{const n=baseNode(p,i,rs,floors[i],expiry(rs,st)),w=nodes.get(p.key)?.w;if(w)n.w=w;nodes.delete(p.key);nodes.set(p.key,n)})}
  const ws=old();if(ws.length&&need.length){lut.clear();wlut.clear();version++;say("Pobieram temperaturę, wiatr i opady…")}
  for(let s=0;s<ws.length;s+=45){const pts=ws.slice(s,s+45),rs=await pull(pts,force,st,wxVars);if(!rs.some(Boolean))throw new Error("brak danych");
   pts.forEach((p,i)=>{const n=nodes.get(p.key);if(n)n.w=wxNode(rs,Object.keys(MODELS),i,expiry(rs,st))})}
  done=true;lut.clear();wlut.clear();version++;persist();say();if(st.wait||st.old)retry(st);else{tries=0;clearTimeout(retryT)}
  if(force)flash(failed.size?"Odświeżono, ale część modeli się nie wczytała.":st.kept?"Limit zapytań: część modeli pokazuje wcześniejszą prognozę.":"Prognoza odświeżona.")}
 catch(e){if(st.limit)retry(st);say(errText(st))}
 loading=false;refresh();if(again){again=false;if(done)ensure()}}
let sayT;function say(t){clearTimeout(sayT);$("status").hidden=!t;$("status").textContent=t||""}
function flash(t){say(t);sayT=setTimeout(say,3500)}

/* ---------- z profilu chmur na szansę słońca ---------- */
const lut=new Map();
function calibrate(c,idx,target,preferTop){ // kształt z profilu, wielkość z zachmurzenia liczonego przez model
 if(target==null||!idx.length)return;let mx=0,at=preferTop?idx[idx.length-1]:idx[0];
 for(const i of idx)if(c[i]>mx){mx=c[i];at=i}
 if(mx<.1){if(target>=.3)c[at]=target;else for(const i of idx)c[i]=Math.min(c[i],target);return}
 const f=Math.min(3,target/mx);for(const i of idx)c[i]=Math.min(1,c[i]*f)}
function profile(n,m,h){
 const M=MODELS[m],d=n.m[m];if(!d||d.low[h]==null)return null;const z=[],c=[],p=[];
 M.lv.forEach((l,i)=>{const H=n.H[l]?.[h],v=d.c[i][h];if(H==null||v==null||H<n.floor)return;z.push(H);c.push(clamp(v/100,0,1));p.push(l)});
 if(z.length<3)return null;const lo=[],mi=[];p.forEach((l,i)=>(l>=800?lo:mi).push(i));
 calibrate(c,lo,d.low[h]/100,false);calibrate(c,mi,(d.mid[h]??0)/100,true);
 return{z,c,high:(d.high[h]??0)/100}}
function getLut(n,h){
 const key=n.key+"@"+h;let L=lut.get(key);if(L)return L;
 L={sun:new Float32Array(NZ),sea:new Float32Array(NZ),c:new Float32Array(NZ),vis:new Float32Array(NZ),per:{},n:0};
 for(const m in MODELS){if(off_.has(m))continue;const P=profile(n,m,h);if(!P)continue;const wt=MODELS[m].wt||1;L.n+=wt;
  const C=new Float32Array(NZ),S=new Float32Array(NZ);let q=0;
  for(let i=0;i<NZ;i++){const z=i*STEP;while(q<P.z.length-2&&P.z[q+1]<z)q++;
   const f=clamp((z-P.z[q])/(P.z[q+1]-P.z[q]),0,1);C[i]=P.c[q]+(P.c[q+1]-P.c[q])*f}
  let up=0;for(let i=NZ-1;i>=0;i--){up=Math.max(up,C[i]);S[i]=(1-up)*(1-.4*P.high)}
  let dn=0;for(let i=0;i<NZ;i++){const j=i-3;if(j>=0&&j*STEP>=n.floor)dn=Math.max(dn,C[j]);L.sun[i]+=wt*S[i];L.sea[i]+=wt*S[i]*dn;L.c[i]+=wt*C[i]}
  let v=0;for(let i=NZ-1;i>=0;i--){if(i*STEP<=2600)v=Math.max(v,C[i]);L.vis[i]+=wt*(1-Math.max(v,C[i]))} // widok na niebo: bez niskich chmur na tej wysokości i nad nią
  L.per[m]=S}
 if(!L.n)L=null;else for(let i=0;i<NZ;i++){L.sun[i]/=L.n;L.sea[i]/=L.n;L.c[i]/=L.n;L.vis[i]/=L.n}
 if(lut.size>9000)lut.clear();lut.set(key,L);return L}
const ready=n=>!stale(n)&&(layer==="sun"||!!n.w&&Date.now()<=n.w.exp);
function around(la,lo){ // 4 węzły i wagi: najgęstsza siatka z aktualnymi danymi, a gdy takiej nie ma, ta pobrana najpóźniej
 let old=null,oldAt=-1;
 for(const k of[0,1,2]){const a=la/latStep(k),b=lo/lonStep(k),i=Math.floor(a),j=Math.floor(b),y=a-i,x=b-j;
  const r=[[i,j,(1-y)*(1-x)],[i,j+1,(1-y)*x],[i+1,j,y*(1-x)],[i+1,j+1,y*x]].map(([p,q,w])=>[nodes.get(nk(k,p,q)),w]);
  if(!r.every(q=>q[0]))continue;if(r.every(q=>ready(q[0])))return r;
  const at=layer!=="sun"&&r.some(q=>!q[0].w)?0:Math.min(...r.map(q=>q[0].at));if(at>oldAt){old=r;oldAt=at}}
 return old}
const zi=(A,z)=>{const f=clamp(z/STEP,0,NZ-1.001),i=f|0;return A[i]+(A[i+1]-A[i])*(f-i)};
function at(ns,z,h){if(!ns)return null;const o={sun:0,sea:0,c:0,vis:0,per:{}};
 for(const[n,w]of ns){const L=getLut(n,h);if(!L)return null;o.sun+=w*zi(L.sun,z);o.sea+=w*zi(L.sea,z);o.c+=w*zi(L.c,z);o.vis+=w*zi(L.vis,z);for(const m in L.per)o.per[m]=(o.per[m]||0)+w*zi(L.per[m],z)}
 return o}
function column(ns,h){const o=new Float32Array(NZ);for(const[n,w]of ns){const L=getLut(n,h);if(!L)return null;for(let i=0;i<NZ;i++)o[i]+=w*L.c[i]}return o}
function situation(o){if(o.sun>=.5)return o.sea/o.sun>=.5?"Słońce nad morzem chmur":"Przewaga słońca";
 if(o.c>=.5*(1-o.sun))return o.sun>=.35?"Na granicy chmur":"W chmurze, mgła";return o.sun>=.35?"Częściowe zachmurzenie":"Pod chmurami"}
function near(ns){return ns.reduce((a,b)=>b[1]>a[1]?b:a)[0]}
function levelsOf(n,h,arr,lv){const r=[];lv.forEach((l,i)=>{const H=n.H[l]?.[h],v=arr(l,i);if(H!=null&&v!=null&&H>=n.floor-150)r.push([H,v])});return r}
function interp(r,z){if(!r.length)return null;if(z<=r[0][0])return r[0][1];for(let i=1;i<r.length;i++)if(z<=r[i][0])return r[i-1][1]+(r[i][1]-r[i-1][1])*(z-r[i-1][0])/(r[i][0]-r[i-1][0]);return r[r.length-1][1]}
function temps(n,h){const m=n.T.icon&&n.T.icon[3][h]!=null?"icon":"gfs";return levelsOf(n,h,(l,i)=>n.T[m]?.[i][h],MODELS[m].lv)}
function inversion(n,h){const t=temps(n,h);let best=null;for(let i=0;i<t.length-1&&t[i][0]<2600;i++){let j=i;while(j+1<t.length&&t[j+1][1]>t[j][1])j++;const d=t[j][1]-t[i][1];if(d>=1&&(!best||d>best.d))best={d,a:t[i][0],b:t[j][0]};if(j>i)i=j-1}return best}
const cross=(A,i)=>Math.round((i-1+(.5-A[i-1])/(A[i]-A[i-1]))*STEP/10)*10; // wysokość, na której wartość przechodzi przez 50%, między sąsiednimi poziomami
function layers(col,floor){const r=[],i0=Math.ceil(floor/STEP);let s=null;for(let i=i0;i<=NZ;i++){const on=i<NZ&&col[i]>=.5;if(on&&s==null)s=i>i0?cross(col,i):Math.round(floor);if(!on&&s!=null){r.push([s,i<NZ?cross(col,i):(NZ-1)*STEP]);s=null}}return r}
const sunLine=m=>{const i=m.sun.findIndex(v=>v>=.5);return i<0?null:i?cross(m.sun,i):0};

/* ---------- mapa ---------- */
const RAMP=[[85,101,122],[216,216,210],[242,166,0]];
const rgb=s=>{s=clamp(s,0,1)*2;const i=s>=1?1:0,f=s-i,a=RAMP[i],b=RAMP[i+1];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]};
const css=s=>`rgb(${rgb(s).map(Math.round)})`;
const map=L.map("map",{zoomControl:false,minZoom:6,maxZoom:16});
L.control.zoom({position:"topright",zoomInTitle:"Przybliż",zoomOutTitle:"Oddal"}).addTo(map);
map.attributionControl.setPrefix(false);
const topo=L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",{maxZoom:17,className:"gray",opacity:.72,attribution:"© OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)"}).addTo(map);
const trails=L.tileLayer("https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png",{maxZoom:18,opacity:.75,zIndex:5,attribution:"Szlaki: Waymarked Trails"});
const satTime=()=>new Date(Math.floor((Date.now()-45*6e4)/6e5)*6e5); // najnowszy pełny obraz jest zwykle sprzed ok. 40 minut
const sat=L.tileLayer.wms("https://view.eumetsat.int/geoserver/wms",{layers:"mtg_fd:rgb_geocolour",format:"image/png",transparent:true,tileSize:512,time:satTime().toISOString().slice(0,19)+"Z",opacity:.85,zIndex:4,attribution:"Satelita: © EUMETSAT"});
map.createPane("cloud").style.zIndex=350;map.getPane("cloud").classList.add("leaflet-cloud-pane");
const S=128,tiles=new Map();
const Cloud=L.GridLayer.extend({createTile(c,done){const cv=document.createElement("canvas");cv.width=cv.height=S;
 const T={cv,k:this._tileCoordsToKey(c)};tiles.set(T.k,T);
 const n=2**c.z;T.lat=Array.from({length:S},(_,i)=>Math.atan(Math.sinh(Math.PI*(1-2*(c.y+(i+.5)/S)/n)))*180/Math.PI);T.lon=Array.from({length:S},(_,i)=>(c.x+(i+.5)/S)/n*360-180);
 demTile(c.z,c.x,c.y).then(d=>{if(d){T.e=new Int16Array(S*S);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*2*256+x*2;T.e[y*S+x]=Math.max(d[i],d[i+1],d[i+256],d[i+257])}paint(T)}done(null,cv)});return cv}});
const cloud=new Cloud({pane:"cloud",opacity:.8,maxNativeZoom:12,minZoom:8,attribution:"Prognoza: Open-Meteo (ICON, ARPEGE, UKMO, GFS, GEM, ECMWF) · Teren: Tilezen"});
cloud.on("tileunload",e=>tiles.delete(cloud._tileCoordsToKey(e.coords)));
function paint(T){if(!T.e)return;const g=T.cv.getContext("2d"),im=g.createImageData(S,S),D=im.data,k=lvl(),la=latStep(k),lo=lonStep(k),cache={},la_=layer,day=isDay(hour);
 const pick=n=>{if(la_==="sun")return getLut(n,hour);const w=getW(n,hour);if(!w||la_!=="all")return w;const s=getLut(n,hour);return s&&{...w,sun:s.sun}};
 const get=(i,j)=>{const q=i+"_"+j;if(!(q in cache)){const n=nodes.get(nk(k,i,j));cache[q]=n?pick(n):null}return cache[q]};
 for(let y=0;y<S;y++){const a=T.lat[y]/la,i=Math.floor(a),fy=a-i;let pj=null,A,B,C,E;
  for(let x=0;x<S;x++){const b=T.lon[x]/lo,j=Math.floor(b),fx=b-j;if(j!==pj){A=get(i,j);B=get(i,j+1);C=get(i+1,j);E=get(i+1,j+1);pj=j}
   if(!A||!B||!C||!E)continue;
   const zf=clamp(T.e[y*S+x]/STEP,0,NZ-1.001),q=zf|0,f=zf-q,w1=(1-fy)*(1-fx),w2=(1-fy)*fx,w3=fy*(1-fx),w4=fy*fx;
   const v=K=>w1*(A[K][q]+(A[K][q+1]-A[K][q])*f)+w2*(B[K][q]+(B[K][q+1]-B[K][q])*f)+w3*(C[K][q]+(C[K][q+1]-C[K][q])*f)+w4*(E[K][q]+(E[K][q+1]-E[K][q])*f);
   const o=(y*S+x)*4,hatch=(x+y)%8<1;let c;
   if(la_==="sun"){const s=v("sun");c=hatch&&s>=.5&&v("sea")/s>=.5?[168,84,0]:rgb(s)}
   else if(la_==="temp")c=scale(SC.temp,v("t"));else if(la_==="wind")c=scale(SC.wind,v("s"));
   else if(la_==="rain"){const r=v("pr");c=hatch&&r>=.05&&v("t")<1?[255,255,255]:scale(SC.rain,r)}
   else{const q=Math.max(kWind(v("s"),v("hi")),kChill(v("ch")),kRain(v("pr"),v("pp")),day?kSun(v("sun")):0);c=q===2&&hatch?[110,30,22]:KRGB[q]}
   D[o]=c[0];D[o+1]=c[1];D[o+2]=c[2];D[o+3]=255}}
 g.putImageData(im,0,0)}
cloud.addTo(map);
const layers_=L.control.layers(null,{"Prognoza":cloud,"Dodatkowe szlaki":trails,"Satelita":sat},{collapsed:innerWidth<900,position:"topright"}).addTo(map);
async function setupMapy(){ // klucz sprawdzamy przed użyciem, bo przy złym kluczu serwer zwraca kafelki z komunikatem błędu
 const key=encodeURIComponent(conf.mapyKey);
 try{const r=await fetch(`https://api.mapy.com/v1/maptiles/outdoor/tiles.json?apikey=${key}`);if(!r.ok)throw 0}catch(e){mapyBad=true;drawModels();return}
 const mk=(set,retina)=>L.tileLayer(`https://api.mapy.com/v1/maptiles/${set}/256${retina&&L.Browser.retina?"@2x":""}/{z}/{x}/{y}?apikey=${key}`,{maxZoom:19,className:"soft",attribution:'<a href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. i inni</a>'});
 const sum=mk("outdoor",true),win=mk("winter",false),logo=L.control({position:"bottomleft"});
 logo.onAdd=()=>{const a=el("a","mapylogo");a.href="https://mapy.com/";a.target="_blank";a.rel="noopener";const i=el("img");i.src="https://api.mapy.com/img/api/logo.svg";i.alt="Mapy.com";a.append(i);return a};
 for(const[l,n]of[[sum,"Mapy.com turystyczna"],[win,"Mapy.com zimowa"],[topo,"OpenTopoMap"]])layers_.addBaseLayer(l,n);
 let pref="0";try{pref=localStorage.getItem("base")||"0"}catch(e){}const all=[sum,win,topo],use=all[+pref]||sum;
 const sync=()=>map.hasLayer(topo)?logo.remove():logo.addTo(map);
 if(use!==topo){map.removeLayer(topo);use.addTo(map)}sync();
 map.on("baselayerchange",e=>{sync();try{localStorage.setItem("base",all.indexOf(e.layer))}catch(_){}})}
async function setup(){if(PROXY)try{const r=await fetch("config.json",{cache:"no-cache"});if(r.ok)conf=await r.json()}catch(e){}if(conf.mapyKey)setupMapy();loadMeta()}
map.on("overlayadd",e=>{if(e.layer===sat){map.removeLayer(cloud);sat.setParams({time:satTime().toISOString().slice(0,19)+"Z"})}if(e.layer===cloud)map.removeLayer(sat);if(e.layer===sat)flash(`Obraz satelitarny z ${clock(Date.parse(sat.wmsParams.time)/1e3)}. Białe pole to chmury albo śnieg.`);refresh()});map.on("overlayremove",()=>refresh());
const markers=L.layerGroup().addTo(map),routeLayer=L.layerGroup().addTo(map);

/* ---------- szczyty ---------- */
let shown=[],sel=null,route=null;
function pickPeaks(){const b=map.getBounds(),used=[],r=[];if(map.getZoom()<8)return r;
 for(const p of PEAKS){if(!b.contains([p[1],p[2]]))continue;const q=map.latLngToContainerPoint([p[1],p[2]]);
  q.w=76+p[0].length*7;if(used.some(u=>q.x<u.x+u.w&&u.x<q.x+q.w&&Math.abs(u.y-q.y)<30))continue;used.push(q);r.push({name:p[0],lat:p[1],lon:p[2],ele:p[3]});if(r.length>=45)break}
 return r}
function bestWindow(p,day){const ns=around(p.lat,p.lon);if(!ns)return null;let best=null;
 for(let h=day*24;h<day*24+22;h++){if(!isDay(h,p.lat,p.lon)||!isDay(h+2,p.lat,p.lon))continue;let s=0,ok=true;for(let i=0;i<3;i++){const o=at(ns,p.ele,h+i);if(!o){ok=false;break}s+=o.sun/3}if(ok&&(!best||s>best.v+.005))best={v:s,h:h%24}}
 return best}
const same=(a,b)=>!!a&&!!b&&a.lat===b.lat&&a.lon===b.lon;
function select(p,pan){route=null;aim=null;routeLayer.clearLayers();sel=p;refresh();requestAnimationFrame(()=>requestAnimationFrame(()=>{if(sel!==p)return;pan?map.panTo([p.lat,p.lon]):map.panInside([p.lat,p.lon],{padding:[60,45]});reveal()}))}
map.on("click",async e=>{const la=e.latlng.lat,lo=e.latlng.lng,z=await demAt(la,lo);if(z==null)return flash("Nie udało się odczytać wysokości tego miejsca. Kliknij jeszcze raz.");select({name:"Wybrane miejsce",lat:la,lon:lo,ele:Math.max(0,z)})});
let raf;function refresh(){cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{shown=pickPeaks();for(const T of tiles.values())paint(T);drawLayers();drawMarkers();drawAnswer();drawGap();drawPanel();drawTime();drawDrawer();drawModels();drawPano();ensureSky()})}
function drawMarkers(){markers.clearLayers();for(const p of shown){const x=val(around(p.lat,p.lon),p.ele,hour);const d=el("div",same(p,sel)?"pk on":"pk"),i=el("i");
  const f=x&&map.hasLayer(cloud);i.style.background=f?toCss(x.rgb):"#fff";d.append(i,p.name+(f?" "+x.txt:""));
  if(f&&layer==="wind"){const a=el("span","arr","↓");a.style.transform=`rotate(${Math.round(from(x.w))}deg)`;d.append(a)}
  L.marker([p.lat,p.lon],{icon:L.divIcon({html:d,className:"",iconSize:[0,0]}),keyboard:false}).on("click",()=>select(p)).addTo(markers)}
 if(sel&&!shown.some(p=>same(p,sel)))L.circleMarker([sel.lat,sel.lon],{radius:7,color:"#17332c",weight:3,fillColor:"#fff",fillOpacity:1}).addTo(markers)}
const fmtDay=(d,o)=>new Intl.DateTimeFormat("pl",{timeZone:TZ,...o}).format(new Date(t0+(d*24+12)*36e5));
const dateNum=d=>fmtDay(d,{day:"numeric",month:"numeric"}),dayRel=d=>["Dziś, ","Jutro, "][d]||"";
const dayDate=d=>fmtDay(d,{weekday:"short"})+" "+dateNum(d),dayName=d=>dayRel(d)+dayDate(d); // „czw. 24.12” i „Dziś, czw. 24.12”
const when=h=>{const d=h/24|0;return `${dayRel(d).toLowerCase()}${fmtDay(d,{weekday:"long"})} ${dateNum(d)}, ${h%24}:00`};
const cap=s=>s[0].toUpperCase()+s.slice(1);

/* ---------- odpowiedź: od jakiej wysokości jest słońce ---------- */
function viewMean(h){ // średni profil dla szczytów w widoku
 const sun=new Float32Array(NZ),c=new Float32Array(NZ);let n=0;
 for(const p of shown){const ns=around(p.lat,p.lon);if(!ns)continue;let ok=true;const Ls=ns.map(([q,w])=>{const L=getLut(q,h);if(!L)ok=false;return[L,w]});if(!ok)continue;n++;for(const[L,w]of Ls)for(let i=0;i<NZ;i++){sun[i]+=w*L.sun[i];c[i]+=w*L.c[i]}}
 if(!n)return null;for(let i=0;i<NZ;i++){sun[i]/=n;c[i]/=n}return{sun,c}}
let hiKey="",hi=null,version=0;
function highlights(){const key=version+"|"+[...off_]+"|"+shown.map(p=>p.name+p.lat).join()+"|"+skyKey(skyFocus())+(sky.get(skyKey(skyFocus()))?.set?1:0)+(sel?sel.lat:"");if(key===hiKey)return hi;hiKey=key;hi={sun:null,sea:null,sky:null};
 for(let d=0;d<DAYS;d++)for(const e of["rise","set"]){const o=skyEvent(d,e);if(o.level>=2&&o.h>nowH+(new Date).getMinutes()/60&&(!hi.sky||o.s>hi.sky.s+.03))hi.sky=o}
 for(let h=0;h<DAYS*24;h++){if(h<=nowH-1||!isDay(h))continue;let s=0,sea=0,n=0;for(const p of shown){const o=at(around(p.lat,p.lon),p.ele,h);if(!o)continue;n++;s+=o.sun;if(o.sun>=.5&&o.sea/o.sun>=.5)sea+=o.sea}
  if(!n)continue;s/=n;const v=s-Math.abs(h%24-11.5)*.006;if(s>=.5&&(!hi.sun||v>hi.sun.v))hi.sun={v,h}; // przy podobnej szansie wygrywa środek dnia
  if(sea>0&&(!hi.sea||sea>hi.sea.v+.05))hi.sea={v:sea,h}}
 return hi}
function drawAnswer(){const m=viewMean(hour),H=$("head"),S=$("sub"),J=$("jumps");J.replaceChildren();
 const add=(t,x)=>{if(!x)return;const b=el("button"),h=Math.floor(x.h);b.append(el("span","",t),el("b","",dayDate(h/24|0))," "+hm(x.h));b.setAttribute("aria-pressed",h===hour);b.onclick=()=>setHour(h);J.append(b)};
 if(m&&layer!=="sun"&&layerAnswer(H,S,add))return;
 if(!m||layer!=="sun"){H.textContent=loading?"Pobieram prognozę":"Brak prognozy dla tego widoku";S.textContent=map.getZoom()<8?"Przybliż mapę albo wybierz pasmo z listy.":loading?"To potrwa kilka sekund.":"Przesuń mapę nad góry albo odśwież prognozę.";return}
 const z=sunLine(m),top=Math.max(...shown.map(p=>p.ele)),night=!isDay(hour),W=night?"Czyste niebo":"Słońce";
 const up=shown.map(p=>({p,o:at(around(p.lat,p.lon),p.ele,hour)})).filter(x=>x.o&&x.o.sun>=.5).sort((a,b)=>b.o.sun-a.o.sun||b.p.ele-a.p.ele);
 const low=Math.min(...shown.map(p=>p.ele));let sub;
 if(z==null){H.textContent=up.length?`${W} tylko miejscami`:night?"Niebo zachmurzone":"Słońca raczej nie będzie";sub=up.length?"":"Chmury zalegają też wysoko ponad szczytami."}
 else if(z>top){H.textContent="Szczyty w chmurach";sub=`${W} dopiero od ok. ${z} m, a najwyższy szczyt w widoku ma ${top} m.`}
 else if(z<=low-150){H.textContent=`${W} od dolin po szczyty`;sub="Chmury nie powinny przeszkadzać na żadnej wysokości."}
 else{H.textContent=`${W} powyżej ok. ${z} m`;sub=""}
 if(!sub&&up.length){const n=up.length;sub=(n>3?`${up.slice(0,3).map(x=>x.p.name).join(", ")} i ${n-3} ${n-3===1?"inny szczyt":(n-3)%10>=2&&(n-3)%10<=4&&!((n-3)%100>=12&&(n-3)%100<=14)?"inne szczyty":"innych szczytów"}`:up.map(x=>x.p.name).join(", "))+(night?" z czystym niebem.":" z przewagą słońca.")}
 S.textContent=`${cap(when(hour))}. ${sub}`;
 const g=highlights();
 add("Dużo słońca",g.sun);add("Morze chmur",g.sea);add("Kolorowe niebo",g.sky)}

/* ---------- słupek wysokości i ranking ---------- */
let tab="alt";try{tab=localStorage.getItem("tab")||"alt"}catch(e){}
for(const t of["alt","rank"])$("tab-"+t).onclick=()=>{tab=t;try{localStorage.setItem("tab",t)}catch(e){}refresh()};
function drawPanel(){const r=tab==="rank";$("tab-alt").setAttribute("aria-selected",!r);$("tab-rank").setAttribute("aria-selected",r);$("alt").hidden=r;$("list").hidden=!r;r?drawList():drawAlt()}
function drawAlt(){const cvs=$("altcv"),box=$("altl"),w=$("alt").clientWidth,h=$("alt").clientHeight,R=devicePixelRatio||1;box.replaceChildren();if(!w||!h)return;
 cvs.width=w*R;cvs.height=h*R;const g=cvs.getContext("2d");g.scale(R,R);const m=viewMean(hour),mw=layer==="sun"?null:viewMeanW(hour);if(!shown.length||!m||layer!=="sun"&&!mw)return;
 const night=!isDay(hour),px_=z=>layer==="sun"?cl(zi(m.c,z)):layer==="temp"?scale(SC.temp,zi(mw.t,z)):layer==="wind"?scale(SC.wind,zi(mw.s,z)):layer==="rain"?scale(SC.rain,mw.pr[0]):KRGB[Math.max(kWind(zi(mw.s,z),zi(mw.hi,z)),kChill(zi(mw.ch,z)),kRain(mw.pr[0],mw.pp[0]),night?0:kSun(zi(m.sun,z)))];
 const top=Math.max(...shown.map(p=>p.ele)),low=Math.min(...shown.map(p=>p.ele)),z1=Math.ceil((top+350)/100)*100,z0=Math.max(0,Math.floor((low-250)/100)*100);
 const x0=46,x1=112,y0=12,y1=h-12,Y=z=>y1-(y1-y0)*(z-z0)/(z1-z0);
 for(let y=y0;y<y1;y++){g.fillStyle=toCss(px_(z1-(z1-z0)*(y-y0)/(y1-y0)));g.fillRect(x0,y,x1-x0,1.5)}
 g.font="13px 'Sofia Sans','Segoe UI',sans-serif";g.textBaseline="middle";g.textAlign="right";
 const st=z1-z0>1400?500:200;for(let z=Math.ceil(z0/st)*st;z<=z1;z+=st){g.fillStyle="#51645e";g.fillText(z,x0-9,Y(z));g.fillRect(x0-5,Y(z),5,1)}
 const s=layer==="sun"?sunLine(m):null;if(s!=null&&s>z0&&s<z1){g.fillStyle="#f2a600";g.fillRect(x0-5,Y(s)-1.5,x1-x0+10,3)}
 const max=Math.max(3,Math.floor((y1-y0)/25)),L0=shown.slice(0,max);if(sel&&!L0.some(p=>same(p,sel)))L0[L0.length<max?L0.length:max-1]=sel;
 const rows=L0.map(p=>({p,o:val(around(p.lat,p.lon),p.ele,hour),y:clamp(Y(p.ele),y0,y1)})).filter(r=>r.o).sort((a,b)=>b.p.ele-a.p.ele);
 rows.forEach((r,i)=>r.t=i?Math.max(r.y,rows[i-1].t+23):Math.max(r.y,y0));for(let i=rows.length-1,lim=y1;i>=0;i--){rows[i].t=Math.min(rows[i].t,lim);lim=rows[i].t-23}
 for(const r of rows){const on=same(r.p,sel);g.strokeStyle=on?"#17332c":"#a9b9b4";g.lineWidth=on?2:1;g.beginPath();g.moveTo(x1-9,r.y);g.lineTo(x1+6,r.y);g.lineTo(x1+20,r.t);g.lineTo(x1+27,r.t);g.stroke();
  g.beginPath();g.arc(x1-9,r.y,5.5,0,7);g.fillStyle=toCss(r.o.rgb);g.fill();g.strokeStyle="#fff";g.lineWidth=3.5;g.stroke();g.strokeStyle="#17332c";g.lineWidth=1.5;g.stroke();
  const b=el("button");b.style.top=r.t-11+"px";b.append(el("span","n",r.p.name),el("span","e",Math.round(r.p.ele)+" m"),el("span","p",r.o.sh));b.title=`${r.o.txt}. ${say_(r.o)}`;b.setAttribute("aria-current",on);b.onclick=()=>select(r.p,true);box.append(b)}}
function drawList(){const day=hour/24|0,L0=$("list"),top=L0.scrollTop;L0.replaceChildren();
 const r=shown.map(p=>({p,o:val(around(p.lat,p.lon),p.ele,hour)})).filter(x=>x.o).sort((a,b)=>b.o.good-a.o.good||b.p.ele-a.p.ele);
 for(const{p,o}of r){const li=el("li"),b=el("button"),n=el("span","n",p.name+" ");n.append(el("span","",p.ele+" m"));const bar=el("span","bar"),i=el("i");const part={sun:o.v,temp:(o.v+25)/50,wind:o.v/90,rain:Math.sqrt(o.v/4),all:1}[layer];let bg=toCss(o.rgb);if(layer==="all"){const c=[];for(let h=day*24;h<day*24+24;h++)if(isDay(h,p.lat,p.lon)){const x=val(around(p.lat,p.lon),p.ele,h);c.push(x?toCss(x.rgb):"#e9efed")}bg=stripes(c)}i.style.width=clamp(part,.01,1)*100+"%";i.style.background=bg;bar.append(i);
  const s=el("span","s");s.append(el("span","",say_(o)),el("span","",bestText(p,day)));
  b.append(n,el("span","p",o.txt),bar,s);b.setAttribute("aria-current",same(p,sel));b.onclick=()=>select(p,true);li.append(b);L0.append(li)}
 if(!r.length&&!loading)L0.append(el("li","empty","Brak szczytów z prognozą w tym widoku. Przesuń mapę albo wybierz pasmo z listy."));L0.scrollTop=top}

/* ---------- czas ---------- */
const focusAt=h=>{if(sel)return val(around(sel.lat,sel.lon),sel.ele,h);const v=shown.map(p=>val(around(p.lat,p.lon),p.ele,h)).filter(Boolean).sort((a,b)=>b.good-a.good);return v.length?v[v.length*(layer==="sun"||layer==="all"?.1:.5)|0]:null};
const stripes=c=>`linear-gradient(90deg,${c.map((x,k)=>`${x} ${k/c.length*100}% ${(k+1)/c.length*100}%`)})`;
function drawTime(){const day=hour/24|0,D=$("days"),H=$("hours"),hadFocus=H.contains(document.activeElement);D.replaceChildren();H.replaceChildren();
 const who=sel?sel.name:layer==="sun"||layer==="all"?"najlepsze szczyty w widoku":"typowy szczyt w widoku",what={sun:"szansa na słońce",temp:"temperatura",wind:"wiatr",rain:"opady",all:"ocena"}[layer];
 for(let d=0;d<DAYS;d++){const b=el("button"),st=[],vs=[];for(let h=d*24;h<d*24+24;h++)if(isDay(h)){const v=focusAt(h);st.push(v?toCss(v.rgb):"#e9efed");if(v)vs.push(v)}
  const m=dayText(vs),i=el("i");i.style.background=stripes(st);
  const nm=el("b");nm.append(el("span","long",cap(fmtDay(d,{weekday:"long"}))),el("span","short",cap(fmtDay(d,{weekday:"short"}))));const sm=el("small"),up=layer==="wind"&&m;if(up)sm.append(el("span","upto","do "),m.slice(3));else sm.append(m);b.append(nm,sm,el("span","date",dayRel(d)+dateNum(d)),i);b.title=dayName(d)+". "+(m?`${cap(what)} w dzień, ${who}: ${m}`:"Brak danych");b.setAttribute("aria-pressed",d===day);b.onclick=()=>setHour(d*24+(hour%24));D.append(b)}
 let a=24,z=0;for(let i=0;i<24;i++)if(isDay(day*24+i)){a=Math.min(a,i);z=Math.max(z,i)}if(a>z){a=0;z=23}a=Math.max(0,Math.min(a-2,hour%24));z=Math.min(23,Math.max(z+2,hour%24));
 for(let i=a;i<=z;i++){const h=day*24+i,v=focusAt(h),b=el("button",isDay(h)?"":"night",i);if(v){b.style.background=toCss(v.rgb);b.style.color=isDay(h)?ink(v.rgb):"";const s=el("small");s.append(el("span","wide",v.sh),el("span","nar",v.lo??v.sh));b.append(s)}b.title=`${i}:00`+(v?`, ${what}, ${who}: ${v.k!=null?KTXT[v.k]:v.txt}`:"")+(isDay(h)||layer!=="sun"?"":" (po zmroku: czyste niebo)");b.setAttribute("aria-label",b.title);b.setAttribute("aria-pressed",h===hour);b.onclick=()=>setHour(h);H.append(b)}
 drawSky(day,a,z);
 if(hadFocus)H.querySelector("[aria-pressed=true]")?.focus()}
function setHour(h){hour=clamp(h,0,DAYS*24-1);refresh()}
addEventListener("keydown",e=>{if(document.querySelector("dialog[open]"))return;if(e.key==="Escape"&&!$("mbox").hidden)return toggleModels(false);if(/SELECT|INPUT/.test(e.target.tagName)||e.target.id==="map")return;if(e.key==="ArrowRight")setHour(hour+1);else if(e.key==="ArrowLeft")setHour(hour-1);else return;e.preventDefault()});

/* ---------- modele ---------- */
const clock=s=>new Date(s*1e3).toLocaleTimeString("pl",{timeZone:TZ,hour:"2-digit",minute:"2-digit"});
const stamp=s=>{const D=x=>new Intl.DateTimeFormat("sv-SE",{timeZone:TZ}).format(x),d=new Date(s*1e3);return(D(d)===D(new Date())?"dziś ":D(d)===D(new Date(Date.now()-864e5))?"wczoraj ":new Intl.DateTimeFormat("pl",{timeZone:TZ,day:"numeric",month:"numeric"}).format(d)+", ")+clock(s)};
async function loadMeta(){await Promise.all(Object.entries(MODELS).map(async([m,M])=>{try{const r=await fetch(PROXY?`api/meta/${M.meta}`:`https://api.open-meteo.com/data/${M.meta}/static/meta.json`,{cache:"no-cache"});if(r.ok)meta[m]=await r.json()}catch(e){}}));drawModels()}
function viewNodes(){const s=new Set();for(const p of shown){const n=around(p.lat,p.lon);if(n)n.forEach(q=>s.add(q[0]))}return[...s]}
function modelState(m){const ns=viewNodes(),x=meta[m],have=ns.filter(n=>n.m[m]&&(layer==="sun"||n.w?.m[m]));if(!ns.length)return{k:"",t:loading?"Pobieram":"Brak danych"};
 if(!have.length&&loading)return{k:"",t:"Pobieram"};if(!have.length)return{k:"bad",t:failed.get(m)==="limit"?"Limit zapytań":"Nie wczytany"};
 const at=Math.min(...have.map(n=>n.at))/1e3,s={k:"ok",t:"Wczytany",at};const low=have[0].m[m].low;let e=low.length-1;while(e>0&&low[e]==null)e--;s.end=e;
 if(x){const ready=x.last_run_availability_time+600,fresh=at>=ready;s.run=fresh?x.last_run_initialisation_time:x.last_run_initialisation_time-x.update_interval_seconds;
  s.next=x.last_run_availability_time+x.update_interval_seconds;if(!fresh&&Date.now()/1e3>=ready){s.k="old";s.t="Jest nowszy"}}
 return s}
function drawModels(){const D=$("mdots"),U=$("mlist");D.replaceChildren();U.replaceChildren();let ok=0,old=0,run=0,at=Infinity;const tot=Object.keys(MODELS).length;
 for(const m in MODELS){const M=MODELS[m],s=modelState(m),used=!off_.has(m);D.append(el("i",used?s.k:""));if(s.k==="ok"||s.k==="old"){if(used)ok++;at=Math.min(at,s.at)}if(s.k==="old")old++;if(s.run)run=Math.max(run,s.run);
  const li=el("li"),l=el("label"),c=el("input"),b=el("b","",M.name);c.type="checkbox";c.checked=used;c.onchange=()=>{c.checked?off_.delete(m):off_.add(m);if(off_.size===tot){off_.delete(m);flash("Zostaw zaznaczony co najmniej jeden model.")}try{localStorage.setItem("off",JSON.stringify([...off_]))}catch(e){}lut.clear();wlut.clear();refresh()};
  b.append(el("span","",M.org));l.append(c,b,el("span","st "+(s.k==="ok"?"":s.k),s.t));
  if(s.at)l.append(el("small","",(s.run?`Przebieg: ${stamp(s.run)}. `:"")+`Pobrany: ${stamp(s.at)}. Sięga do: ${dayName(s.end/24|0).toLowerCase()}, ${s.end%24}:00.`+(s.k==="ok"&&s.next?` Następny ok. ${clock(Math.max(s.next,Date.now()/1e3+600))}.`:"")));
  else if(s.k==="bad")l.append(el("small","",failed.get(m)==="limit"?"Darmowy limit Open-Meteo jest chwilowo wyczerpany.":"Serwer nie odpowiedział. Użyj przycisku Odśwież."));
  li.append(l);U.append(li)}
 const T=$("mtext");T.replaceChildren(el("b","",ok?`Modele pogody: ${ok} z ${tot}`:"Modele pogody"),el("small","",loading?"Pobieram dane…":old?"Dostępny nowszy przebieg":ok?`Pobrane ${stamp(at)}`:"Brak danych dla widoku"));
 $("mrefresh").disabled=loading;$("mrefresh").classList.toggle("busy",loading);
 const K=$("mkeys");K.replaceChildren();const kv=(a,b)=>{const d=el("div");d.append(el("b","",a+" "),b);K.append(d)};
 kv("Dane pogodowe:",conf.openMeteoKey?"Open-Meteo z własnym kluczem API.":"Open-Meteo, bez klucza i logowania. Do użytku prywatnego wystarczy darmowy limit.");
 kv("Podkład mapy:",conf.mapyKey?(mapyBad?"klucz mapy.com został odrzucony, działa OpenTopoMap. Sprawdź klucz i dozwolone domeny.":"mapy.com, klucz działa."):PROXY?"OpenTopoMap. Aby mieć tu mapy.com, ustaw w kontenerze zmienną MAPY_API_KEY.":"OpenTopoMap.")}
/* ---------- brakujące modele: średnia bez nich potrafi się różnić o kilkanaście punktów ---------- */
const listed=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" i "+a[a.length-1];
const lacking=(ns,l)=>Object.keys(MODELS).filter(m=>!off_.has(m)&&ns.some(n=>!n.m[m]||l!=="sun"&&n.w&&!n.w.m[m]));
const gapText=g=>g.length?`Prognoza niepełna: brakuje ${g.length>1?"modeli":"modelu"} ${listed(g.map(m=>MODELS[m].name))}. Spróbuję ${g.length>1?"je":"go"} dociągnąć, liczby mogą się wtedy zmienić.`:"";
function drawGap(){if(loading)return;const G=$("gap"),t=gapText(lacking(viewNodes(),layer));if(G.textContent===t)return;G.textContent=t;G.hidden=!t}
function toggleModels(on){$("mbox").hidden=!on;$("mbtn").setAttribute("aria-expanded",on);if(on)loadMeta();else $("mbtn").focus()}
$("mbtn").onclick=()=>toggleModels($("mbox").hidden);$("mclose").onclick=()=>toggleModels(false);
document.addEventListener("pointerdown",e=>{if(!$("mbox").hidden&&!$("models").contains(e.target)){$("mbox").hidden=true;$("mbtn").setAttribute("aria-expanded",false)}});
$("mrefresh").onclick=()=>{loadMeta();ensure(true);ensureSky(true);SNOW.clear();if(sel)loadSnow(sel,true)};

/* ---------- przekrój ---------- */
const cv=$("cv");let view=null;
function cl(c){const a=[228,239,247],b=[85,101,122];c=clamp(c,0,1);return a.map((x,i)=>x+(b[i]-x)*c)}
function plot(cols,x0,zmin,zmax){const r=devicePixelRatio||1,w=cv.clientWidth,h=cv.clientHeight;cv.width=w*r;cv.height=h*r;const g=cv.getContext("2d");g.scale(r,r);g.font="12px 'Sofia Sans','Segoe UI',sans-serif";
 const V={g,x0,x1:w-8,y0:18,y1:h-32,zmin,zmax,cols};V.X=i=>V.x0+(V.x1-V.x0)*i/cols.length;V.Y=z=>V.y1-(V.y1-V.y0)*(z-zmin)/(zmax-zmin);return V}
function field(cols,zmin,zmax){const V=plot(cols,46,zmin,zmax),g=V.g;
 const H=100,o=document.createElement("canvas");o.width=cols.length;o.height=H;const og=o.getContext("2d"),im=og.createImageData(cols.length,H);
 cols.forEach((c,x)=>{for(let y=0;y<H;y++){const q=(y*cols.length+x)*4;if(!c)continue;const k=layerPx(c,zmax-(zmax-zmin)*(y+.5)/H);im.data[q]=k[0];im.data[q+1]=k[1];im.data[q+2]=k[2];im.data[q+3]=255}});
 og.putImageData(im,0,0);g.imageSmoothingEnabled=true;g.drawImage(o,V.x0,V.y0,V.x1-V.x0,V.y1-V.y0);
 g.fillStyle="#51645e";g.textAlign="right";g.textBaseline="middle";for(let z=Math.ceil(zmin/500)*500;z<=zmax;z+=500){g.fillText(z+" m",V.x0-5,V.Y(z));g.fillStyle="rgba(23,51,44,.12)";g.fillRect(V.x0,V.Y(z),V.x1-V.x0,1);g.fillStyle="#51645e"}
 return V}
function strip(V,vals){vals.forEach((v,i)=>{if(v==null)return;V.g.fillStyle=toCss(v);V.g.fillRect(V.X(i),V.y1+3,V.X(i+1)-V.X(i)+.4,9)})}
function link(t,u){const a=el("a","",t);a.href=u;a.target="_blank";a.rel="noopener";return a}
function closeBtn(){const b=el("button","x","×");b.setAttribute("aria-label","Zamknij przekrój");b.onclick=()=>{sel=null;route=null;routeLayer.clearLayers();if(backY!=null)glide(backY);refresh()};return b}
// Na telefonie przekrój leży pod mapą, poza ekranem: przewijamy do niego, a po zamknięciu wracamy
let backY=null;const glide=y=>scrollTo({top:y,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});
function reveal(){const D=$("drawer");if(innerWidth>820||D.hidden)return;const bar=$("time").offsetHeight,y=D.getBoundingClientRect().top;
 if(y>=bar-1&&y<bar+(innerHeight-bar)*.4)return;if(backY==null)backY=scrollY;glide(scrollY+y-bar)}
function openDrawer(on){$("drawer").hidden=!on;if(!on)backY=null}
const facts=(...a)=>$("df").replaceChildren(...a.filter(Boolean).map(([t,v])=>{const d=el("div"),x=el("dd");x.append(v);d.append(el("dt","",t),x);return d}));
function drawDrawer(){view=null;drawSnow(!route&&sel);if(route)return drawRoute();if(!sel)return openDrawer(false);openDrawer(true);
 const p=sel,ns=around(p.lat,p.lon),o=at(ns,p.ele,hour),x=val(ns,p.ele,hour,layer,true),W=wAt(ns,p.ele,hour,true);$("dt").textContent=`${p.name}, ${Math.round(p.ele)} m`;
 $("dl").replaceChildren(link("Pokaż w mapy.com",`https://mapy.com/pl/turisticka?x=${p.lon.toFixed(5)}&y=${p.lat.toFixed(5)}&z=14&source=coor&id=${p.lon.toFixed(5)}%2C${p.lat.toFixed(5)}`),closeBtn());
 if(!o||!x){$("db").textContent=loading?"Czekam na prognozę…":"Brak prognozy dla tego miejsca i godziny.";facts();cv.width=cv.width;return}
 $("db").textContent={sun:()=>`${situation(o)}, szansa na słońce ${pct(o.sun)}`,temp:()=>`${x.txt}, odczuwalna ${deg(W.ch)}`,wind:()=>`Wiatr ${x.txt}, kierunek ${compassDeg(W)}`,rain:()=>cap(wetTxt(W)),all:()=>`${cap(KTXT[x.k])}${x.k?": "+why(x).map(r=>r[2]).join(", "):""}`}[layer]();
 const n=near(ns),ly=layers(column(ns,hour),n.floor),t=W?W.t:interp(temps(n,hour),p.ele),w=W?W.s:interp(levelsOf(n,hour,l=>n.W[l]?.[hour],MODELS.gfs.w),p.ele),inv=inversion(n,hour);
 const per=el("span"),key={temp:"t",wind:"s",rain:"pr",all:"s"}[layer],vs=layer==="sun"?Object.entries(o.per):Object.entries(W.per).filter(q=>q[1][key]!=null).map(([m,q])=>[m,q[key]]);
 const fm={sun:pct,temp:deg,wind:kmh,rain:dry,all:kmh}[layer],col=v=>layer==="sun"?css(v):toCss(scale(SC[layer==="all"?"wind":layer],v));
 for(const[m,v]of vs){const s=el("span","m"),i=el("i");i.style.background=col(v);s.append(i,`${MODELS[m].name} ${fm(v)}`);per.append(s)}
 const nums=vs.map(v=>v[1]),gap=Math.max(...nums)-Math.min(...nums),differ=layer==="rain"?Math.max(...nums)>=.1&&Math.min(...nums)<.05:gap>{sun:.4,temp:4,wind:20,all:20}[layer];
 const ls=localSun(p,hour/24|0);
 facts(["Kiedy",cap(when(hour))],ls!==undefined&&["Słońce nad górami",ls?`${hm(ls.rise)}–${hm(ls.set)}`:"cały dzień zasłonięte"],["Warstwa chmur",ly.length?ly.map(l=>`${l[0]}–${l[1]>=(NZ-1)*STEP?"ponad 4800":l[1]} m`).join(", "):"brak do 4800 m"],layer==="sun"&&["Chmury na tej wysokości",pct(o.c)],layer!=="sun"&&["Szansa na słońce",pct(o.sun)],t!=null&&["Temperatura",deg(t)+(W?`, odczuwalna ${deg(W.ch)}`:"")],w!=null&&["Wiatr",kmh(w)+(W?`, ${compassDeg(W)}`:"")],W&&["Opady",wetTxt(W)],(layer==="sun"||layer==="temp")&&["Inwersja",inv?`${Math.round(inv.a)}–${Math.round(inv.b)} m, +${deg(inv.d)}`:"brak wyraźnej"],[(layer==="all"?"Wiatr według modeli. ":"")+(vs.length<2?"Jeden model":differ?"Modele się różnią, prognoza niepewna":"Modele są zgodne"),per]);
 if(layer==="all")return drawRows(p,ns);
 const cols=Array.from({length:DAYS*24},(_,h)=>layerCol(ns,h)),vals=cols.map((c,h)=>c&&val(ns,p.ele,h)),V=field(cols,Math.max(0,Math.floor(n.floor/100)*100),Math.max(3000,Math.ceil((p.ele+700)/500)*500)),g=V.g;
 strip(V,vals.map(x=>x&&x.rgb));dayAxis(V,p);
 g.fillStyle="#fff";g.fillRect(V.x0,V.Y(p.ele)-2,V.x1-V.x0,4);g.fillStyle="#a85400";g.fillRect(V.x0,V.Y(p.ele)-1,V.x1-V.x0,2);
 g.strokeStyle="#17332c";g.lineWidth=2;g.strokeRect(V.X(hour),V.y0,V.X(hour+1)-V.X(hour),V.y1-V.y0+13);
 const tipAt={temp:(c,z)=>`${deg(zi(c,z))} na ${Math.round(z/10)*10} m`,wind:(c,z)=>`${kmh(zi(c,z))} na ${Math.round(z/10)*10} m`}[layer]||((c,z)=>`chmury na ${Math.round(z/10)*10} m: ${pct(zi(c,z))}`);
 view={V,tip:(i,z)=>vals[i]?`${when(i)}\n${tipAt(cols[i],z)}\n${Math.round(p.ele)} m: ${layer==="sun"?"szansa na słońce ":""}${vals[i].txt}`:when(i)+"\nbrak danych",click:i=>setHour(i)}}
function dayAxis(V,p){const g=V.g;for(let d=0;d<DAYS;d++){const rs=riseSet(p.lat,p.lon,d);g.fillStyle="#f2a600";g.fillRect(V.X(rs.rise),V.y0-3,V.X(rs.set)-V.X(rs.rise),3);g.fillStyle="#17332c";if(d)g.fillRect(V.X(d*24),V.y0,1,V.y1-V.y0);g.textAlign="left";g.fillText(dayDate(d),V.X(d*24)+3,V.y0-9);g.fillStyle="#51645e";g.textAlign="center";for(const q of[6,12,18])g.fillText(q,V.X(d*24+q+.5),V.y1+22)}}
function drawRows(p,ns){ // ocena ogólna: jeden wiersz na każdy limit
 const X=Array.from({length:DAYS*24},(_,h)=>val(ns,p.ele,h)),V=plot(X,82,0,1),g=V.g;
 const R=[["Ocena",x=>x.k],["Słońce",x=>x.sun==null?null:kSun(x.sun)],["Wiatr",x=>kWind(x.w.s,x.w.hi)],["Odczuwalna",x=>kChill(x.w.ch)],["Opady",x=>kRain(x.w.pr,x.w.pp)]],H=(V.y1-V.y0)/R.length;
 R.forEach(([t,f],i)=>{const y=V.y0+i*H+2,hh=H-(i?4:3);g.fillStyle="#17332c";g.textAlign="right";g.textBaseline="middle";g.fillText(t,V.x0-7,y+hh/2);
  X.forEach((x,h)=>{const k=x&&f(x);g.fillStyle=k==null?"#e9efed":toCss(KRGB[k]);g.globalAlpha=k==null||isDay(h,p.lat,p.lon)?1:.35;g.fillRect(V.X(h),y,V.X(h+1)-V.X(h)-.6,hh);g.globalAlpha=1})});
 dayAxis(V,p);g.strokeStyle="#17332c";g.lineWidth=2;g.strokeRect(V.X(hour),V.y0,V.X(hour+1)-V.X(hour),V.y1-V.y0);
 view={V,tip:i=>{const x=X[i];return x?`${when(i)}: ${KTXT[x.k]}\n${x.sun==null?"noc":"słońce "+pct(x.sun)}\nwiatr ${kmh(x.w.s)}, ${compassDeg(x.w)}\n${deg(x.w.t)}, odczuwalna ${deg(x.w.ch)}\n${wetTxt(x.w)}`:when(i)+"\nbrak danych"},click:i=>setHour(i)}}
cv.addEventListener("pointermove",e=>{const T=$("tip");if(!view)return T.hidden=true;const r=cv.getBoundingClientRect(),V=view.V,x=e.clientX-r.left,y=e.clientY-r.top;if(x<V.x0||x>=V.x1)return T.hidden=true;
 T.textContent=view.tip(Math.floor((x-V.x0)/(V.x1-V.x0)*V.cols.length),V.zmin+(V.zmax-V.zmin)*clamp((V.y1-y)/(V.y1-V.y0),0,1));T.hidden=false;T.style.left=Math.min(e.clientX+14,innerWidth-T.offsetWidth-8)+"px";T.style.top=e.clientY-T.offsetHeight-10+"px"});
cv.addEventListener("pointerleave",()=>$("tip").hidden=true);
cv.addEventListener("click",e=>{if(!view?.click)return;const r=cv.getBoundingClientRect(),V=view.V,i=Math.floor((e.clientX-r.left-V.x0)/(V.x1-V.x0)*V.cols.length);if(i>=0&&i<V.cols.length)view.click(i)});

/* ---------- trasa GPX ---------- */
$("gpxbtn").onclick=()=>$("gpx").click();
$("gpx").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(f)loadGpx(await f.text(),f.name)};
async function loadGpx(txt,fname){
 const fail=flash;
 const x=new DOMParser().parseFromString(txt,"application/xml");let q=[...x.getElementsByTagNameNS("*","trkpt")];if(!q.length)q=[...x.getElementsByTagNameNS("*","rtept")];
 const raw=q.map(p=>({lat:+p.getAttribute("lat"),lon:+p.getAttribute("lon"),ele:parseFloat(p.getElementsByTagNameNS("*","ele")[0]?.textContent)})).filter(p=>isFinite(p.lat)&&isFinite(p.lon));
 if(raw.length<2)return fail("W tym pliku nie ma trasy. Wyeksportuj z mapy.com zaplanowaną trasę jako GPX.");
 let d=0;raw[0].d=0;for(let i=1;i<raw.length;i++)raw[i].d=d+=map.distance([raw[i-1].lat,raw[i-1].lon],[raw[i].lat,raw[i].lon]);
 if(!d)return fail("Trasa w tym pliku ma zerową długość.");
 const N=clamp(Math.round(d/60),40,400),pts=[];let j=0;
 for(let i=0;i<=N;i++){const t=d*i/N;while(j<raw.length-2&&raw[j+1].d<t)j++;const a=raw[j],b=raw[j+1],f=b.d>a.d?(t-a.d)/(b.d-a.d):0;pts.push({lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f,ele:a.ele+(b.ele-a.ele)*f,d:t})}
 for(const p of pts)if(!isFinite(p.ele)||p.ele===0)p.ele=await demAt(p.lat,p.lon)??0;
 let h=0;pts[0].h=0;for(let i=1;i<pts.length;i++){const up=pts[i].ele-pts[i-1].ele;pts[i].h=h+=(pts[i].d-pts[i-1].d)/4500+(up>0?up/600:-up/1800)} // 4,5 km/h i godzina na 600 m podejścia
 rs.value="";route={name:x.querySelector("trk > name, rte > name, metadata > name")?.textContent.trim()||fname,pts};sel=null;
 openDrawer(true);drawRoute();map.invalidateSize({pan:false});map.fitBounds(L.latLngBounds(pts.map(p=>[p.lat,p.lon])),{padding:[40,40]});refresh();requestAnimationFrame(()=>requestAnimationFrame(reveal))}
function drawRoute(){openDrawer(true);routeLayer.clearLayers();const P=route.pts,last=P[P.length-1];
 L.polyline(P.map(p=>[p.lat,p.lon]),{color:"#17332c",weight:9}).addTo(routeLayer);
 const R=P.map(p=>{const h=Math.floor(hour+p.h);if(h>=DAYS*24)return null;const ns=around(p.lat,p.lon);const x=val(ns,p.ele,h);return x&&{x,h,col:layerCol(ns,h)}});
 for(let i=1;i<P.length;i++)L.polyline([[P[i-1].lat,P[i-1].lon],[P[i].lat,P[i].lon]],{color:R[i]?toCss(R[i].x.rgb):"#fff",weight:5,interactive:false}).addTo(routeLayer);
 $("dt").textContent=route.name;$("dl").replaceChildren(closeBtn());const ok=R.filter(Boolean);
 const dur=`${Math.floor(last.h)} h ${String(Math.round(last.h%1*60)).padStart(2,"0")} min`;
 if(!ok.length){$("db").textContent=loading?"Czekam na prognozę…":"Brak prognozy dla tej trasy i godziny.";facts()}
 else{const xs=ok.map(r=>r.x),vs=xs.map(x=>x.v),a=Math.min(...vs),b=Math.max(...vs),bad=ok.filter(r=>r.x.k===b);
  $("db").textContent={sun:()=>`${pct(vs.filter(v=>v>=.5).length/vs.length)} trasy z przewagą słońca`,temp:()=>`Od ${num(a)} do ${deg(b)}, odczuwalna do ${deg(Math.min(...xs.map(x=>x.w.ch)))}`,wind:()=>`Wiatr do ${kmh(b)}`,rain:()=>b<.05?"Sucho na całej trasie":`Do ${mm(b)} na godzinę, ${chance(maxPp(xs.map(x=>x.w)),"do ")}`,
   all:()=>b?`${cap(KTXT[b])} na ${Math.max(1,Math.round(100*bad.length/ok.length))}% trasy: ${dayWhy(bad)}`:"Cała trasa w granicach limitów"}[layer]();
  let t=0;P.forEach((p,i)=>{if(p.ele>P[t].ele)t=i});
  facts(["Start (zmienisz na pasku godzin)",cap(when(hour))],["Długość",`${dec(last.d/1000,2)} km`],["Marsz bez przerw",dur],R[t]&&[`Najwyższy punkt, ${Math.round(P[t].ele)} m`,`ok. ${R[t].h%24}:00, ${say_(R[t].x).toLowerCase()}`+(layer==="all"?"":` (${R[t].x.txt})`)])}
 const es=P.map(p=>p.ele),mn=Math.min(...es),mx=Math.max(...es),V=field(R.map(r=>r&&r.col),Math.max(0,Math.floor((mn-150)/100)*100),Math.max(Math.ceil((mx+500)/100)*100,mn+1200)),g=V.g;
 g.beginPath();g.moveTo(V.x0,V.y1);P.forEach((p,i)=>g.lineTo(V.X(i+.5),V.Y(p.ele)));g.lineTo(V.x1,V.y1);g.closePath();g.fillStyle="#3c4a3f";g.fill();strip(V,R.map(r=>r&&r.x.rgb));
 g.fillStyle="#51645e";g.textAlign="center";const st=Math.max(1,Math.round(last.d/1000/8));for(let k=st;k<last.d/1000;k+=st)g.fillText(k+" km",V.x0+(V.x1-V.x0)*k*1000/last.d,V.y1+22);
 view={V,tip:(i,z)=>R[i]?`${dec(P[i].d/1000,2)} km, ${Math.round(P[i].ele)} m, ok. ${R[i].h%24}:00\n${layer==="sun"?"szansa na słońce: ":""}${R[i].x.k!=null?KTXT[R[i].x.k]:R[i].x.txt}\n${say_(R[i].x)}`:"brak danych"}}

/* ---------- start ---------- */
const rs=$("region");rs.append(new Option("Inny obszar",""));REGIONS.forEach((r,i)=>rs.append(new Option(r[0],i)));
rs.onchange=()=>{if(rs.value==="")return;goRegion(+rs.value)};
function goRegion(i){const r=REGIONS[i];sel=null;route=null;routeLayer.clearLayers();rs.value=i;aimAt([r[1],r[2]],Math.max(10,r[3]-(innerWidth<=820?1:0)))}
// dopóki użytkownik nie ruszy mapy, środek zostaje na wybranym paśmie, choć nagłówek zmienia wysokość
let aim=null;const aimAt=(c,z)=>{map.setView(c,z);aim=c};map.on("dragstart zoomstart",()=>aim=null);
new ResizeObserver(()=>{map.invalidateSize({pan:false});if(aim&&!sel&&!route)map.panTo(aim,{animate:false});if(sel)map.panInside([sel.lat,sel.lon],{padding:[60,45]})}).observe($("map"));
let mt;map.on("moveend",()=>{clearTimeout(mt);mt=setTimeout(ensure,350);refresh()});
map.on("dragend",()=>rs.value="");
addEventListener("resize",refresh);
document.fonts?.ready.then(refresh);
// karta zostawiona otwarta: nowa doba przesuwa oś czasu, a po 90 minutach dane są pobierane ponownie
document.addEventListener("visibilitychange",()=>{if(document.hidden)return;if(dayOver())return location.reload();loadMeta();ensure()});
setInterval(()=>{if(!document.hidden)loadMeta()},15*6e4);
setInterval(()=>{if(!document.hidden&&dayOver())location.reload()},6e4); // karta widoczna o północy
restore();setupSettings();setupCompare();setupPano();setupSnow();
if(settings.region==="@old"&&settings.view){rs.value="";aimAt(settings.view.slice(0,2),settings.view[2])}else goRegion(Math.max(0,REGIONS.findIndex(r=>r[0]===settings.region)));
setup();
