"use strict";
/* Wrocław albo miejsce wybrane doraźnie: pobieranie danych i obliczenia, bez rysowania.
   Ładowany po sky.js (wschody i zachody), przed wroclaw.js. */
const DAYS=7,PROXY=location.protocol!=="file:"; // plik z dysku pyta źródła wprost
const clamp=(v,a,b)=>v<a?a:v>b?b:v,avg=a=>a.reduce((x,y)=>x+y,0)/a.length,sum=a=>a.reduce((x,y)=>x+y,0),ok=v=>v!=null&&Number.isFinite(v);
/* ---------- miejsce ---------- */
// Wybrane miejsce jest w adresie po znaku #, więc przetrwa odświeżenie i nie trafia na serwer razem ze stroną. Bez niego otwiera się Wrocław.
const HOME={name:"Wrocław",lat:51.11,lon:17.03,ele:120,tz:"Europe/Warsaw"};
const zoneOk=z=>{try{new Intl.DateTimeFormat("pl",{timeZone:z});return !!z}catch(e){return false}};
function readPlace(hash){const q=new URLSearchParams((hash||"").replace(/^#/,"")),n=k=>/^-?\d+(\.\d+)?$/.test(q.get(k)||"")?+q.get(k):null,lat=n("lat"),lon=n("lon");
 if(lat==null||lon==null||Math.abs(lat)>90||Math.abs(lon)>180)return HOME;
 return{name:(q.get("n")||"").trim().slice(0,70)||`${lat}, ${lon}`,lat,lon,ele:n("h"),tz:zoneOk(q.get("tz"))?q.get("tz"):HOME.tz}}
const placeHash=p=>"#"+new URLSearchParams({lat:+(+p.lat).toFixed(3),lon:+(+p.lon).toFixed(3),...(ok(p.ele)?{h:Math.round(p.ele)}:{}),tz:p.tz,n:p.name});
const km=(a,b)=>{const r=Math.PI/180,s=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;return 12742*Math.asin(Math.sqrt(s))};
const PLACE=readPlace(location.hash),CITY=PLACE,TZ=PLACE.tz,isHome=PLACE===HOME,NORMAL=km(PLACE,HOME)<20&&Math.abs((PLACE.ele??120)-120)<80; // normy policzyliśmy tylko dla Wrocławia
const MODELS={
 d2:{name:"ICON-D2",org:"DWD, siatka 2 km, 2 doby",id:"icon_d2"},
 icon:{name:"ICON-EU",org:"DWD, 7 km",id:"icon_eu"},
 ukmo:{name:"UKMO",org:"Met Office, 10 km",id:"ukmo_seamless"},
 arp:{name:"ARPEGE",org:"Météo-France, 11 km",id:"meteofrance_arpege_europe"},
 gfs:{name:"GFS",org:"NOAA, 25 km",id:"gfs_seamless"},
 gem:{name:"GEM",org:"Kanada, 15 km",id:"gem_seamless"},
 ecmwf:{name:"ECMWF",org:"Europa, 25 km",id:"ecmwf_ifs025"}},MK=Object.keys(MODELS);

/* ---------- czas ---------- */
const isoDay=t=>new Intl.DateTimeFormat("sv-SE",{timeZone:TZ}).format(t),addDays=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
const today=isoDay(new Date()),hourNow=()=>+new Intl.DateTimeFormat("en-GB",{timeZone:TZ,hour:"2-digit",hourCycle:"h23"}).format(new Date());
const offOf=zone=>{const d=new Date(),f=z=>new Date(d.toLocaleString("en-US",{timeZone:z}));return Math.round((f(zone)-f("UTC"))/9e5)/4},off=offOf(TZ),offPL=offOf("Europe/Warsaw"); // IMGW i GIOŚ podają czas polski także dla miejsc w innej strefie
const t0=Date.parse(today+"T00:00Z")-off*36e5; // północ w wybranym miejscu; godziny prognozy liczymy od niej
const doy=d=>Math.round((Date.parse("2020-"+addDays(today,d).slice(5))-Date.parse("2020-01-01"))/864e5);

/* ---------- źródła: przez nginx albo wprost ---------- */
const IMGW="https://danepubliczne.imgw.pl/api/data/",GIOS="https://api.gios.gov.pl/pjp-api/v1/rest/",AVW="https://aviationweather.gov/api/data/";
const SRC={prognoza:["api/forecast","https://api.open-meteo.com/v1/forecast"],teraz:["api/wro/teraz","https://api.open-meteo.com/v1/forecast"],
 powietrze:["api/wro/powietrze","https://air-quality-api.open-meteo.com/v1/air-quality"],przeszle:["api/wro/przeszle","https://previous-runs-api.open-meteo.com/v1/forecast"],
 historia:["api/wro/historia/","https://data.meteostat.net/hourly/"],stacje:["api/wro/stacje",IMGW+"meteo"],synop:["api/wro/synop",IMGW+"synop"],
 ostrzezenia:["api/wro/ostrzezenia",IMGW+"warningsmeteo"],pyl:["api/wro/pyl/",GIOS+"data/getData/"],gios:["api/wro/gios",GIOS+"station/findAll?size=500"],stanowiska:["api/wro/stanowiska/",GIOS+"station/sensors/"],
 powiat:["api/wro/powiat?xy=","https://uldk.gugik.gov.pl/?request=GetCountyByXY&result=teryt,county,voivodeship&xy="],szukaj:["api/wro/szukaj","https://geocoding-api.open-meteo.com/v1/search"],nazwa:["api/wro/nazwa","https://nominatim.openstreetmap.org/reverse"],wysokosc:["api/wro/wysokosc","https://api.open-meteo.com/v1/elevation"],metar:["api/wro/metar",AVW+"metar"],taf:["api/wro/taf",AVW+"taf"],
 mapa:["api/wro/mapa","https://www.dwd.de/DWD/wetter/wv_spez/hobbymet/wetterkarten/bwk_bodendruck_na_ana.png"],sondaz:["api/wro/sondaz/","https://weather.uwyo.edu/wsgi/sounding?id=12425&src=UNKNOWN&type=TEXT:CSV&datetime="],
 wiazka:["api/wro/wiazka","https://ensemble-api.open-meteo.com/v1/ensemble"],satelita:["api/wro/satelita/","https://view.eumetsat.int/geoserver/"],radar:["api/wro/radar","https://api.rainviewer.com/public/weather-maps.json"]};
// Open-Meteo odrzuca zbyt wiele równoczesnych zapytań z jednego adresu: najwyżej 3 naraz i ponowienie po odmowie
let omBusy=0;const omWait=[],OM=new Set(["prognoza","teraz","powietrze","przeszle","wiazka"]);
async function pull(src,tail="",force){const go=()=>fetch(SRC[src][PROXY?0:1]+tail,{cache:force?"reload":"default",headers:PROXY&&force?{"X-Refresh":"1"}:{}});let r;
 if(!OM.has(src))r=await go();else{if(omBusy>=3)await new Promise(f=>omWait.push(f));else omBusy++;
  try{for(let n=1;;n++){r=await go();if(r.status!==429||n>4||!/concurrent/i.test(await r.clone().text()))break;await new Promise(f=>setTimeout(f,400*n+Math.random()*400))}}finally{omWait.length?omWait.shift()():omBusy--}}
 if(!r.ok){const e=new Error(src+" "+r.status);e.status=r.status;e.body=await r.text().catch(()=>"");throw e}return r}
const json=(...a)=>pull(...a).then(r=>r.json());
const ask=(p,vars,more={})=>"?"+Object.entries({latitude:p.lat,longitude:p.lon,...vars,...more,timezone:more.timezone||TZ}).map(([k,v])=>`${k}=${k==="timezone"?encodeURIComponent(v):v}`).join("&");

/* ---------- prognoza godzinowa ---------- */
const VARS={t:"temperature_2m",a:"apparent_temperature",h:"relative_humidity_2m",p:"precipitation",pp:"precipitation_probability",sn:"snowfall",c:"cloud_cover",cl:"cloud_cover_low",cm:"cloud_cover_mid",ch:"cloud_cover_high",
 w:"wind_speed_10m",wd:"wind_direction_10m",g:"wind_gusts_10m",pr:"pressure_msl",vis:"visibility",uv:"uv_index",sun:"sunshine_duration",code:"weather_code"};
function parseForecast(d){const H=d?.hourly;if(H?.time?.[0]!==today+"T00:00")throw new Error("prognoza z innego dnia");
 return Object.fromEntries(MK.map(m=>[m,Object.fromEntries(Object.entries(VARS).map(([k,v])=>[k,H[v+"_"+MODELS[m].id]||[]]))]).filter(([,x])=>x.t.some(ok)))}
const loadForecast=async force=>{const r=await pull("prognoza",ask(CITY,{hourly:Object.values(VARS)},{start_date:today,end_date:addDays(today,DAYS),models:MK.map(m=>MODELS[m].id)}),force);
 return{m:parseForecast(await r.json()),at:Date.parse(r.headers.get("X-Data-Date")||"")||Date.now(),old:/STALE|UPDATING/.test(r.headers.get("X-Cache")||"")}};

/* ---------- pomiary z przeszłości i trafność modeli ---------- */
const CHECK={t:{v:"temperature_2m",col:4},h:{v:"relative_humidity_2m",col:6},w:{v:"wind_speed_10m",col:14}},PAST=30;
function parseHistory(csv,obs={t:{},h:{},w:{}}){ // dwd_mosmix to prognoza dopisana tam, gdzie brakuje pomiaru, więc ją pomijamy
 for(const l of csv.trim().split(/\r?\n/).slice(1)){const c=l.split(","),k=`${c[0]}-${c[1].padStart(2,"0")}-${c[2].padStart(2,"0")}T${c[3].padStart(2,"0")}:00`;
  for(const q in CHECK){const i=CHECK[q].col;if(c[i]!==""&&c[i]!=null&&!/mosmix/.test(c[i+1]))obs[q][k]=+c[i]}}return obs}
async function gunzip(r){const b=new Uint8Array(await r.arrayBuffer());if(b[0]!==31||b[1]!==139)return new TextDecoder().decode(b); // serwer mógł rozpakować plik sam
 return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text()}
const mae=a=>a.length?sum(a.map(Math.abs))/a.length:null;
/* Poprawka modelu to jego średni błąd o danej porze doby (8 przedziałów po 3 godziny), przyciągany do średniej z całej doby, gdy pomiarów jest mało.
   Waga rośnie, gdy po poprawce model myli się mniej. Sprawdzone na lipcu–grudniu 2026: błąd mniejszy o 4% (temperatura), 5% (wilgotność), 9% (wiatr). */
function learn(E,skip=-1){const e=[],by=Array.from({length:8},()=>[]);E.forEach((x,i)=>{if(x==null||(i/24|0)===skip)return;e.push(x);by[i%24/3|0].push(x)});
 if(e.length<100)return null;const b=avg(e),bias=by.map(z=>(sum(z)+b*20)/(z.length+20));let s=0;E.forEach((x,i)=>{if(x!=null&&(i/24|0)!==skip)s+=Math.abs(x-bias[i%24/3|0])});return{bias,w:1/Math.max(.05,s/e.length)**2}}
function score(past,obs){const time=past.hourly.time,out={};
 for(const q in CHECK){const E={},R={m:{},raw:null,fixed:null,n:0};
  for(const m of MK){const f=past.hourly[`${CHECK[q].v}_previous_day1_${MODELS[m].id}`]||[];E[m]=time.map((t,i)=>ok(f[i])&&ok(obs[q][t])?f[i]-obs[q][t]:null);const L=learn(E[m]),e=E[m].filter(ok);if(L)R.m[m]={...L,mae:mae(e),mean:avg(e)}}
  const raw=[],fixed=[],ms=Object.keys(R.m); // poprawkę oceniamy na dniu, którego nie użyto do jej policzenia
  for(let d=0;d<time.length/24;d++){const L=Object.fromEntries(ms.map(m=>[m,learn(E[m],d)]));
   for(let i=d*24;i<d*24+24;i++){const x=ms.filter(m=>ok(E[m][i])&&L[m]);if(!x.length)continue;raw.push(avg(x.map(m=>E[m][i])));const W=sum(x.map(m=>L[m].w));fixed.push(sum(x.map(m=>L[m].w*(E[m][i]-L[m].bias[i%24/3|0])))/W)}}
  R.n=raw.length;R.raw=mae(raw);R.fixed=mae(fixed);out[q]=R.n?R:null}
 return out}
async function loadScore(force){ // doby UTC, bo tak zapisane są pomiary
 const[all,syn]=await imgw(),st=archiveStation(all,syn);if(!st)return null;
 const end=addDays(today,-1),start=addDays(today,-PAST),years=[...new Set([start.slice(0,4),end.slice(0,4)])],obs={t:{},h:{},w:{}};
 const[past,...files]=await Promise.all([json("przeszle",ask({lat:st.lat,lon:st.lon},{hourly:Object.values(CHECK).map(c=>c.v+"_previous_day1")},{start_date:start,end_date:end,models:MK.map(m=>MODELS[m].id),timezone:"UTC"}),force),
  ...years.map(y=>pull("historia",`${y}/${st.wmo}${PROXY?"":".csv.gz"}`,force).then(gunzip).catch(()=>null))]);
 files.filter(Boolean).forEach(f=>parseHistory(f,obs));return{...score(past,obs),station:st}}

/* ---------- jedna prognoza z wielu modeli ---------- */
function blend(F,S,k,h){ // średnia ważona po poprawce, razem z rozrzutem modeli
 const q=S?.[k],v=[];for(const m in F){const x=F[m][k][h];if(!ok(x))continue;const s=q?.m[m],y=x-(s?s.bias[((h-off)%24+24)%24/3|0]:0);v.push([m,k==="h"?clamp(y,0,100):k==="w"?Math.max(0,y):y,q?s?.w??Math.min(...Object.values(q.m).map(z=>z.w)):1])}
 if(!v.length)return null;const W=sum(v.map(x=>x[2])),y=v.map(x=>x[1]);return{v:sum(v.map(x=>x[1]*x[2]))/W,lo:Math.min(...y),hi:Math.max(...y),per:Object.fromEntries(v)}}
const dewPoint=(t,h)=>{const g=Math.log(Math.max(h,1)/100)+17.62*t/(243.12+t);return 243.12*g/(17.62-g)};
function hourly(F,S){const out=[];
 for(let h=0;h<DAYS*24;h++){const T=blend(F,S,"t",h);if(!T){out.push(null);continue}
  const g=(k,i=h)=>Object.keys(F).map(m=>F[m][k][i]??(i>h?F[m][k][h]:null)).filter(ok),a=(k,i)=>{const v=g(k,i);return v.length?avg(v):null};
  const H=blend(F,S,"h",h),W=blend(F,S,"w",h),n=h+1,P=g("p",n),G=g("g",n),dr=g("wd").map(x=>x*RAD),code=g("code"),feel=a("a"),raw=a("t"); // opad, porywy i słońce to wartości z poprzedniej godziny, więc dla 14:00–15:00 bierzemy 15:00
  out.push({h,t:T.v,tlo:T.lo,thi:T.hi,a:feel==null?T.v:feel+T.v-raw,hum:H?.v??null,hlo:H?.lo,hhi:H?.hi,dew:H?dewPoint(T.v,H.v):null,
   p:P.length?avg(P):null,phi:P.length?Math.max(...P):null,wet:P.filter(x=>x>=.1).length,n:P.length,pp:a("pp",n),sn:a("sn",n),c:a("c"),cl:a("cl"),cm:a("cm"),ch:a("ch"),
   w:W?.v??null,g:G.length?avg(G):null,ghi:G.length?Math.max(...G):null,wd:dr.length?(Math.atan2(sum(dr.map(Math.sin)),sum(dr.map(Math.cos)))/RAD+360)%360:null,
   pr:a("pr"),vis:a("vis"),uv:a("uv",n),sun:a("sun",n)==null?null:clamp(a("sun",n)/60,0,60),storm:code.filter(c=>c>=95).length,fog:code.filter(c=>c===45||c===48).length})}
 return out}
function daily(F,S,X,d,from=0){ // from: pierwsza godzina doby, którą bierzemy pod uwagę
 const x=X.slice(d*24+from,d*24+24).filter(Boolean);if(!x.length)return null;const{rise,set}=riseSet(CITY.lat,CITY.lon,d),light=x.filter(o=>o.h+1>rise&&o.h<set);
 const full=Object.keys(F).filter(m=>{for(let i=d*24;i<d*24+24;i++)if(!ok(F[m].t[i]))return false;return true}),per=(k,f,shift=1)=>full.map(m=>{const v=[];for(let i=d*24+from;i<d*24+24;i++)v.push(F[m][k][i+shift]??F[m][k][i]);return v.every(ok)?f(v):null}).filter(ok);
 const mx=x.reduce((a,b)=>b.t>a.t?b:a),mn=x.reduce((a,b)=>b.t<a.t?b:a),rain=per("p",sum),top=full.map(m=>{const v=x.map(o=>blend({[m]:F[m]},S,"t",o.h)?.v).filter(ok);return v.length?Math.max(...v):null}).filter(ok),m=(k,l=x)=>{const v=l.map(o=>o[k]).filter(ok);return v.length?avg(v):null},peak=k=>x.filter(o=>ok(o[k])).reduce((a,b)=>!a||b[k]>a[k]?b:a,null);
 return{d,models:full.length,max:mx.t,min:mn.t,maxAt:mx.h%24,tlo:top.length?Math.min(...top,mx.t):mx.tlo,thi:top.length?Math.max(...top,mx.t):mx.thi,feel:Math.min(...x.map(o=>o.a)),feelHi:Math.max(...x.map(o=>o.a)),rain:rain.length?avg(rain):sum(x.map(o=>o.p||0)),rlo:rain.length?Math.min(...rain):null,rhi:rain.length?Math.max(...rain):null,rainy:rain.filter(v=>v>=.5).length,rn:rain.length,
  snow:sum(x.map(o=>o.sn||0)),c:m("c",light.length?light:x),hum:m("hum"),sun:sum(x.map(o=>o.sun||0))/60,g:peak("g"),ghi:peak("ghi"),uv:peak("uv"),vis:x.map(o=>o.vis).filter(ok).sort((a,b)=>a-b)[0]??null,pr:m("pr"),storm:Math.max(...x.map(o=>o.storm)),fog:x.filter(o=>o.fog>=2).length,rise,set,light:light.length,norm:NORMAL?NORMY.max[doy(d)]:null,normMin:NORMAL?NORMY.min[doy(d)]:null,hours:x}}

/* ---------- tendencja i zakres wykresów ---------- */
// Próg, poniżej którego zmiana to „bez zmian”, liczba miejsc po przecinku i jednostka. IMGW podaje tylko bieżący pomiar, więc tendencja pochodzi z prognozy.
const TREND={t:[.5,1,"°"],hum:[5,0," pkt"],w:[3,0," km/h"],p:[.1,1," mm/h"],c:[10,0," pkt"],pr:[1,0," hPa"],pm:[3,0," µg/m³"]},TRENDH=3;
const trendOf=(k,a,b)=>{if(!ok(a)||!ok(b))return null;const d=b-a;return{dir:Math.abs(d)<TREND[k][0]-1e-9?0:Math.sign(d),by:Math.abs(d)}};
const MINR=6,fitRange=(a,b,max=DAYS*24)=>{const n=clamp(Math.round(b-a),MINR,max),f=clamp(Math.round(a),0,max-n);return[f,f+n]};
const hourStep=px=>[3,6,12].find(s=>s*px>=40)||24; // odstęp podpisów godzin, żeby się nie stykały
const ticks=(lo,hi,q)=>Array.from({length:Math.floor(hi/q+1e-9)-Math.ceil(lo/q-1e-9)+1},(_,i)=>(Math.ceil(lo/q-1e-9)+i)*q);
function tempScale(lo,hi,low){ // zero jest na osi, chyba że najniższa temperatura przekracza 10°: wtedy tylko spłaszczałoby krzywą
 const zero=low<=10||lo<0;if(zero){lo=Math.min(lo,0);hi=Math.max(hi,0)}const p=Math.max(.5,(hi-lo)*.05);lo-=p;hi+=p;if(zero){lo=Math.min(lo,-1);hi=Math.max(hi,1)}
 return{lo,hi,zero,step:hi-lo<=15?1:hi-lo<=30?2:5}}

/* ---------- zdanie na górze ---------- */
const spans=(l,f)=>{const r=[];for(const o of l){if(!f(o))continue;const z=r[r.length-1];z&&z[1]===o.h?z[1]=o.h+1:r.push([o.h,o.h+1])}return r}; // ciągi godzin [od, do)
function verdict(D){ // dwie najważniejsze rzeczy: niebo albo zagrożenie i opady
 const g=D.g?.g||0,snowy=D.snow>=.5&&D.max<4,r=D.rain,wet=r>=1||D.rainy>D.rn/2;
 const A=D.storm>=2?"możliwe burze":g>=70?"bardzo silny wiatr":g>=50?"wietrznie":D.max>=30?"upalnie":D.max<0?"mróz cały dzień":D.fog>=3?"mgliście":D.light&&D.c<30?"słonecznie":D.light&&D.c<65?"słońce i chmury":D.c<30?"bezchmurnie":"pochmurno";
 const B=wet?snowy?r>=5?"dużo śniegu":"śnieg":r>=15?"ulewnie":r>=5?"deszczowo":"trochę deszczu":r>=.2||D.rhi>=1?"prawie bez opadów":"sucho";
 const bad=/burze|wiatr|wietrznie|mgliście|pochmurno|mróz/.test(A),good=!wet;return{A,B,join:bad===good?", ale ":D.storm>=2||/ i /.test(A)?", ":" i "}}

/* ---------- kiedy wyjść: 0 dobrze, 1 na granicy, 2 poza limitem ---------- */
const ACT0={rower:{name:"Rower",g:45,cold:-5,p:.2},bieg:{name:"Bieganie",g:60,cold:-10,p:.5},spacer:{name:"Spacer",g:65,cold:-10,p:.3}},COMMON0={hot:32,pm:50};
function rate(o,L,C,pm){const r=[],add=(k,t)=>k&&r.push([k,t]);
 add(o.storm>=2?2:o.storm?1:0,"burza");add(o.g>L.g?2:o.g>.8*L.g?1:0,"porywy");add(o.a<L.cold?2:o.a<L.cold+3?1:0,"zimno");add(o.a>C.hot?2:o.a>C.hot-3?1:0,"upał");
 add(o.p>L.p?2:o.p>L.p/2||o.wet>o.n/2?1:0,"opady");add(ok(pm)?pm>C.pm?2:pm>C.pm/2?1:0:0,"smog");
 r.sort((a,b)=>b[0]-a[0]);return{k:r.length?r[0][0]:0,why:r.map(x=>x[1])}}
function bestTime(hs){ // hs: [{h, k}] z jednej doby; najdłuższy dobry ciąg między 6:00 a 22:00
 const l=hs.filter(o=>o.h%24>=6&&o.h%24<22),pick=k=>spans(l,o=>o.k<=k).sort((a,b)=>b[1]-b[0]-(a[1]-a[0]))[0];if(!l.length)return{k:null};
 const a=pick(0);if(a&&a[1]-a[0]>=2)return{k:0,from:a[0],to:a[1],all:a[1]-a[0]===l.length};const b=pick(1);if(b)return{k:1,from:b[0],to:b[1],all:b[1]-b[0]===l.length};return{k:2}}

/* ---------- słońce poza miastem: ten sam sposób liczenia co na mapie gór ---------- */
const SUNDAYS=5,HOMESPOTS=[{name:"Wrocław",lat:51.11,lon:17.03,ele:120,floor:115},{name:"Ślęża",lat:50.8641,lon:16.7075,ele:718,floor:160},{name:"Wielka Sowa",lat:50.6803,lon:16.4856,ele:1015,floor:330},{name:"Śnieżka",lat:50.736,lon:15.7396,ele:1603,floor:420}];
function pickSpots(peaks,p){ // najbliższy szczyt, najwyższy do 60 km i najwyższy do 120 km
 const l=peaks.map(([name,lat,lon,ele])=>({name,lat,lon,ele,km:km(p,{lat,lon})})).filter(x=>x.km<=120&&x.ele>=(p.ele??0)+300).sort((a,b)=>a.km-b.km),top=a=>a.reduce((x,y)=>!x||y.ele>x.ele?y:x,null);
 const r=[...new Set([l[0],top(l.filter(x=>x.km<=60)),top(l)].filter(Boolean))].sort((a,b)=>a.ele-b.ele);return r.length?[{...p,ele:p.ele??0,km:0},...r]:[]}
async function addFloors(l){ // dno doliny: niski percentyl terenu wokół, tak jak na mapie gór; niżej model liczy już pod ziemią
 const g=[-2,-1,0,1,2],pts=l.flatMap(p=>g.flatMap(a=>g.map(b=>[p.lat+a*.05,p.lon+b*.075]))),e=(await json("wysokosc",`?latitude=${pts.map(x=>x[0].toFixed(3))}&longitude=${pts.map(x=>x[1].toFixed(3))}`)).elevation;
 return l.map((p,i)=>({...p,floor:Math.max(0,e.slice(i*25,i*25+25).sort((a,b)=>a-b)[1])}))}
const CLOUD={icon:["icon_eu",[950,925,900,850,800,700,600,500]],ukmo:["ukmo_global_deterministic_10km",[950,925,900,850,800,750,700,650,600,500]],arp:["meteofrance_arpege_europe",[950,925,900,850,800,750,700,650,600,500]],
 gfs:["gfs_seamless",[950,925,900,875,850,825,800,775,750,700,650,600,500]],gem:["gem_global",[950,925,900,875,850,800,750,700,650,600,500]],ecmwf:["ecmwf_ifs025",[925,850,700,600,500],.5]}; // trzecia liczba: waga
async function loadSpots(SPOTS,force){const rs=await Promise.all(Object.entries(CLOUD).map(([m,[id,lv]])=>{const v=["cloud_cover_low","cloud_cover_mid","cloud_cover_high",...lv.map(l=>`cloud_cover_${l}hPa`),...(m==="gfs"?lv.map(l=>`geopotential_height_${l}hPa`):[])];
  return json("prognoza",ask({lat:SPOTS.map(p=>p.lat),lon:SPOTS.map(p=>p.lon)},{hourly:v},{start_date:today,end_date:addDays(today,SUNDAYS-1),models:id}),force).then(d=>[m,d.map(x=>x.hourly)]).catch(()=>null)}));
 const M=Object.fromEntries(rs.filter(Boolean));if(!M.gfs)throw new Error("brak wysokości poziomów");return SPOTS.map((p,i)=>Array.from({length:SUNDAYS*24},(_,h)=>sunChance(Object.fromEntries(Object.entries(M).map(([m,d])=>[m,d[i]])),p,h)))}
function sunChance(M,p,h){let s=0,W=0;
 for(const m in M){const[,lv,wt=1]=CLOUD[m],x=M[m],z=[],c=[],lo=[],mi=[];if(!ok(x.cloud_cover_low[h]))continue;
  for(const l of lv){const H=Math.round(M.gfs[`geopotential_height_${l}hPa`][h]),v=x[`cloud_cover_${l}hPa`][h];if(!ok(v)||H<p.floor)continue;(l>=800?lo:mi).push(z.length);z.push(H);c.push(clamp(v/100,0,1))}
  if(z.length<3)continue;
  const fit=(ix,target,top)=>{if(!ix.length)return;let mx=0,at=top?ix[ix.length-1]:ix[0];for(const i of ix)if(c[i]>mx){mx=c[i];at=i}
   if(mx<.1){if(target>=.3)c[at]=target;else for(const i of ix)c[i]=Math.min(c[i],target);return}const f=Math.min(3,target/mx);for(const i of ix)c[i]=Math.min(1,c[i]*f)};
  fit(lo,x.cloud_cover_low[h]/100,false);fit(mi,(x.cloud_cover_mid[h]??0)/100,true);
  const C=q=>{let i=0;while(i<z.length-2&&z[i+1]<q)i++;const f=clamp((q-z[i])/(z[i+1]-z[i]),0,1);return c[i]+(c[i+1]-c[i])*f};
  const S=q=>{let up=0;for(let y=97*50;y>=q;y-=50)up=Math.max(up,C(y));return(1-up)*(1-.4*(x.cloud_cover_high[h]??0)/100)},a=Math.floor(p.ele/50)*50,f=(p.ele-a)/50; // jak na mapie: co 50 m, między nimi liniowo
  s+=wt*(S(a)*(1-f)+S(a+50)*f);W+=wt}
 return W?s/W:null}

/* ---------- przekrój chmur: wysokość × czas ---------- */
const LV=[1000,975,950,925,900,850,800,700,600,500,400,300,250,200],ROWS=60,KMS=[0,1.5,3.5,6,9,12]; // oś wysokości: równe odstępy między tymi kilometrami, więc niskie chmury mają więcej miejsca
const zOfU=u=>{const x=clamp(u,0,1)*(KMS.length-1),i=Math.min(KMS.length-2,Math.floor(x));return(KMS[i]+(KMS[i+1]-KMS[i])*(x-i))*1e3},uOfZ=z=>{const k=clamp(z/1e3,0,KMS[KMS.length-1]),i=Math.min(KMS.length-2,KMS.filter(v=>v<=k).length-1);return(i+(k-KMS[i])/(KMS[i+1]-KMS[i]))/(KMS.length-1)};
function profile(z,c){ // zachmurzenie na równych krokach osi; poza poziomami modelu zostaje skrajna wartość
 if(z.length<3)return null;let i=0;return Array.from({length:ROWS+1},(_,r)=>{const q=zOfU(r/ROWS);while(i<z.length-2&&z[i+1]<q)i++;return c[i]+(c[i+1]-c[i])*clamp((q-z[i])/(z[i+1]-z[i]),0,1)})}
// Jeden model, a nie średnia: modele widzą warstwy na trochę innych wysokościach i uśrednione się rozmywają
const SECM=[["icon_seamless","ICON"],["gfs_seamless","GFS"]];
function section(H){if(H?.time?.[0]!==today+"T00:00")throw new Error("przekrój z innego dnia");let n=0;
 const r=Array.from({length:DAYS*24},(_,h)=>{const z=[],c=[];for(const l of LV){const g=H[`geopotential_height_${l}hPa`]?.[h],v=H[`cloud_cover_${l}hPa`]?.[h];if(ok(g)&&ok(v)&&!(g<=z[z.length-1])){z.push(g);c.push(clamp(v,0,100))}}const p=profile(z,c);if(p)n++;return p});if(n<24)throw new Error("przekrój bez danych");return r}
async function loadSection(force){let err;for(const[id,name]of SECM)try{const d=await json("prognoza",ask(CITY,{hourly:LV.flatMap(l=>[`cloud_cover_${l}hPa`,`geopotential_height_${l}hPa`])},{start_date:today,end_date:addDays(today,DAYS-1),models:id}),force);return{name,p:section(d.hourly)}}catch(e){err=e}throw err}
function layers(p,min=50,floor=0){const r=[];p?.forEach((v,i)=>{const z=zOfU(i/ROWS);if(v<min||z<floor)return;const l=r[r.length-1];l&&l.i===i-1?(l.i=i,l.hi=z):r.push({i,lo:z,hi:z})});return r.filter(l=>l.hi>l.lo).map(l=>[l.lo,l.hi])}

/* ---------- lotnisko: METAR i TAF ---------- */
const WX={DZ:"mżawka",RA:"deszcz",SN:"śnieg",SG:"śnieg ziarnisty",PL:"deszcz lodowy",GR:"grad",GS:"krupa śnieżna",IC:"kryształki lodu",UP:"opad nieokreślony",BR:"zamglenie",FG:"mgła",FU:"dym",HZ:"zmętnienie",DU:"pył",SA:"piasek",VA:"pył wulkaniczny",SQ:"szkwał",FC:"trąba powietrzna",PO:"wiry pyłowe",SS:"burza piaskowa",DS:"burza pyłowa"},
 WXS={NSW:"bez opadów i mgły",FZFG:"marznąca mgła",MIFG:"niska mgła",BCFG:"płaty mgły",PRFG:"mgła na części lotniska",BLSN:"zamieć śnieżna wysoka",DRSN:"zamieć śnieżna niska",VCSH:"przelotny opad w pobliżu",VCTS:"burza w pobliżu",VCFG:"mgła w pobliżu",TS:"burza"};
function wxText(s){return(s||"").split(/\s+/).filter(Boolean).map(w=>{if(WXS[w])return WXS[w];const m=/^(\+|-|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:[A-Z]{2})+)$/.exec(w),n=m&&m[3].match(/../g).map(k=>WX[k]);if(!n||n.includes(undefined))return w; // nieznany skrót zostaje, jaki był
  const a=[{"-":"słaby","+":"silny"}[m[1]],{SH:"przelotny",FZ:"marznący"}[m[2]]].filter(Boolean).join(" "),wet=/DZ|RA|SN|SG|PL|GR|GS|IC|UP/.test(m[3]),t=n.join(" i ");return(m[2]==="TS"?"burza, ":"")+(a&&wet?`${a} opad: ${t}`:t)+(m[1]==="VC"?" w pobliżu":"")}).join(", ")}
const SKY={FEW:"pojedyncze chmury",SCT:"rozproszone chmury",BKN:"przewaga chmur",OVC:"pełne zachmurzenie",OVX:"niebo niewidoczne"};
function skyText(l,raw){if(/\bCAVOK\b/.test(raw||""))return"bez chmur poniżej 1500 m";const c=(l||[]).filter(x=>SKY[x.cover]);if(c.length)return c.map(x=>SKY[x.cover]+(ok(x.base)?` od ${Math.round(x.base*.3048/10)*10} m`:"")+(x.type==="CB"?" (burzowe)":"")).join(", ");return(l||[]).some(x=>x.cover==="NSC")||/\bNSC\b/.test(raw||"")?"bez istotnych chmur":/\b(NCD|CLR|SKC)\b/.test(raw||"")?"bez chmur":""}
const visText=v=>v===""||v==null?"":/\+$/.test(v)?"ponad 10 km":+v*1.609>=10?"ponad 10 km":+v*1.609<5?`${Math.round(+v*16.09)*100} m`:`${Math.round(+v*1.609)} km`;
async function loadAirport(force){const a=(s,q)=>pull(s,`?format=json&${q}`,force).then(r=>r.status===204?[]:r.json()); // 204: brak meldunku
 if(isHome){const[m,t]=await Promise.all([a("metar","ids=EPWR"),a("taf","ids=EPWR").catch(()=>[])]);return m.length?{m:m[0],taf:t[0]||null,km:km(PLACE,m[0])}:null}
 const{lat,lon}=PLACE,w=Math.min(5,1/Math.max(.2,Math.cos(lat*Math.PI/180))),l=await a("metar",`bbox=${[clamp(lat-1,-90,90),clamp(lon-w,-180,180),clamp(lat+1,-90,90),clamp(lon+w,-180,180)].map(x=>x.toFixed(2))}`),m=l.map(s=>({...s,km:km(PLACE,s)})).filter(s=>s.km<=100).sort((x,y)=>x.km-y.km)[0];
 return m?{m,taf:(await a("taf",`ids=${encodeURIComponent(m.icaoId)}`).catch(()=>[]))[0]||null,km:m.km}:null}

/* ---------- mapa synoptyczna DWD ---------- */
// Mapa jest w rzucie stereograficznym biegunowym. Stałe odczytane z siatki 50–70°N wzdłuż południka 10°E, w pikselach obrazu o tym rozmiarze.
const CHART={w:4389,h:3114,x0:2791,y0:-617,k:6614,lon0:10};
function chartXY(lat,lon){const r=CHART.k*Math.tan((90-lat)*Math.PI/360),a=(lon-CHART.lon0)*Math.PI/180,x=CHART.x0+r*Math.sin(a),y=CHART.y0+r*Math.cos(a);return x>=0&&y>=0&&x<=CHART.w&&y<=CHART.h?[x,y]:null}
// Analiza powstaje co 6 godzin i jest gotowa 1–3 godziny później, więc termin wynika z czasu publikacji pliku
const chartTerm=t=>Math.floor(t/216e5)*216e5;
async function loadChart(force){const r=await pull("mapa","",force),t=Date.parse(r.headers.get("Last-Modified")||"");return{blob:await r.blob(),term:ok(t)?chartTerm(t):null}}

/* ---------- profil pionowy: sondaż i prognoza ---------- */
const SONDE={name:"Wrocław",lat:51.114,lon:16.882},SKM=100,hasSonde=km(PLACE,SONDE)<=SKM;
const vap=t=>6.112*Math.exp(17.67*t/(t+243.5)),mixOf=(e,p)=>.62197*e/(p-e),dewOfMix=(w,p)=>{const l=Math.log(w*p/(.62197+w)/6.112);return 243.5*l/(17.67-l)}; // prężność pary w hPa, stosunek zmieszania w kg/kg
const KAP=.2857,dryT=(th,p)=>(th+273.15)*(p/1000)**KAP-273.15,thetaOf=(t,p)=>(t+273.15)*(1000/p)**KAP-273.15,virt=(t,w)=>(t+273.15)*(1+.61*w);
function moistStep(t,p,q){const f=(t,p)=>{const K=t+273.15,w=mixOf(vap(t),p);return(287.05*K+2.501e6*w)/(p*(1005.7+2.501e6**2*w*.62197/(287.05*K*K)))},d=q-p,a=f(t,p);return t+d*f(t+a*d/2,p+d/2)} // adiabata wilgotna, krok od p do q
function parseSonde(csv){const[h,...r]=csv.trim().split(/\r?\n/),H=h.split(",").map(x=>x.trim()),i=Object.fromEntries(Object.entries({at:"time",p:"pressure_hPa",z:"geopotential height_m",t:"temperature_C",td:"dew point temperature_C",wd:"wind direction_degree",ws:"wind speed_m/s"}).map(([k,n])=>[k,H.indexOf(n)]));
 if(["at","p","z","t"].some(k=>i[k]<0))throw new Error("sondaż w innym formacie");const L=[];
 for(const l of r){const c=l.split(","),n=k=>{const s=c[i[k]]?.trim();return s?+s:NaN},o={p:n("p"),z:n("z"),t:n("t"),td:n("td"),wd:n("wd"),ws:n("ws")},q=L[L.length-1];if(ok(o.p)&&ok(o.z)&&ok(o.t)&&(!q||o.p<q.p*.997&&o.z>q.z))L.push(o)} // co ok. 25 m wystarczy
 if(L.length<20||L[L.length-1].p>500)throw new Error("sondaż niepełny");return{at:Date.parse(r[0].split(",")[i.at].trim().replace(" ","T")+"Z"),L}}
// Balon startuje ok. 45 minut przed pełnym terminem 00 albo 12 UTC
const sondeTerms=(t=Date.now())=>{const a=Math.floor((t-36e5/4)/432e5)*432e5;return[a,a-432e5,a-864e5]};
async function loadSonde(force){let err;for(const t of sondeTerms()){const s=new Date(t).toISOString(),d=s.slice(0,10),h=s.slice(11,13);
  for(let n=0;n<3;n++)try{return{term:t,...parseSonde(await(await pull("sondaz",PROXY?`${d}/${h}`:encodeURIComponent(`${d} ${h}:00:00`),force)).text())}}catch(e){err=e;if(e.status!==503)break;await new Promise(f=>setTimeout(f,3e3))}} // 503: serwer zajęty; 400: tego sondażu jeszcze nie ma
 throw err}
const PLV=[1000,975,950,925,900,850,800,700,600,500,400,300,250,200,150,100],PV={t:"temperature",h:"relative_humidity",ws:"wind_speed",wd:"wind_direction",z:"geopotential_height"},PS=["temperature_2m","dew_point_2m","surface_pressure","wind_speed_10m","wind_direction_10m"];
function modelSonde(d,h){const H=d.hourly,g=k=>H[k]?.[h],ps=g("surface_pressure"),L=[];if(!ok(ps)||!ok(g("temperature_2m")))return null;
 L.push({p:ps,z:d.elevation??0,t:g("temperature_2m"),td:g("dew_point_2m")??NaN,wd:g("wind_direction_10m")??NaN,ws:(g("wind_speed_10m")??NaN)/3.6});
 for(const l of PLV){const v=k=>g(`${PV[k]}_${l}hPa`);if(l<ps-4&&ok(v("t"))&&ok(v("z"))&&v("z")>L[L.length-1].z)L.push({p:l,z:v("z"),t:v("t"),td:ok(v("h"))?Math.min(v("t"),dewPoint(v("t"),Math.max(1,v("h")))):NaN,wd:v("wd")??NaN,ws:(v("ws")??NaN)/3.6})}return L.length>8?L:null}
async function loadModelSonde(force){let err;for(const[id,name]of SECM)try{const d=await json("prognoza",ask(CITY,{hourly:[...PS,...PLV.flatMap(l=>Object.values(PV).map(v=>`${v}_${l}hPa`))]},{start_date:today,end_date:addDays(today,DAYS-1),models:id}),force);if(d.hourly?.time?.[0]!==today+"T00:00"||!modelSonde(d,12))throw new Error("profil bez danych");return{name,d}}catch(e){err=e}throw err}
function levelAt(L,p){if(p>L[0].p||p<L[L.length-1].p)return null;let i=0;while(i<L.length-2&&L[i+1].p>p)i++;const a=L[i],b=L[i+1],f=Math.log(a.p/p)/Math.log(a.p/b.p),m=k=>a[k]+(b[k]-a[k])*f;return{p,z:m("z"),t:m("t"),td:m("td")}}
function soundingStats(L){const s=L[0],top=L[L.length-1].p,mix=o=>ok(o.td)?mixOf(vap(o.td),o.p):0,wind=z=>L.reduce((a,b)=>Math.abs(b.z-s.z-z)<Math.abs(a.z-s.z-z)?b:a);
 let pw=0;for(let i=1;i<L.length;i++)pw+=(mix(L[i])+mix(L[i-1]))/2*(L[i-1].p-L[i].p)*100/9.81;
 const zero=[];for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i];if(a.t>0!==b.t>0)zero.push(a.z+(b.z-a.z)*a.t/(a.t-b.t))}
 let inv=null,lo=s,hi=s;for(const o of L){if(o.z-s.z>3e3)break;if(o.t>hi.t)hi=o;else if(o.t<hi.t-.3||o.t<lo.t)lo=hi=o;if(hi.t-lo.t>=1&&(!inv||hi.t-lo.t>inv.dt))inv={lo:lo.z,hi:hi.z,dt:hi.t-lo.t}} // najsilniejszy wzrost temperatury z wysokością
 // Cząstka powietrza wymieszana z dolnych 500 m, tak jak w zestawieniach Uniwersytetu Wyoming
 let n=0,th=0,w=0;for(let p=s.p;p>top;p-=2){const o=levelAt(L,p);if(o.z-s.z>500)break;if(!ok(o.td))continue;n++;th+=thetaOf(o.t,p);w+=mix(o)}if(!n)return{pw,zero,inv,wind,path:[],lcl:null,cape:null,cin:null};th/=n;w/=n;
 const t0=dryT(th,s.p),K=t0+273.15,D=dewOfMix(w,s.p)+273.15,TL=1/(1/(D-56)+Math.log(K/D)/800)+56,pl=Math.min(s.p,s.p*(Math.min(TL,K)/K)**(1/KAP)),path=[[s.p,t0],[pl,dryT(th,pl)]],base=levelAt(L,pl);
 const en=[];let cape=0,t=dryT(th,pl),q=pl;for(let p=s.p-5;p>pl;p-=5){const e=levelAt(L,p),b=virt(dryT(th,p),w)-virt(e.t,mix(e));en.push(287.05*b*Math.log((p+5)/p))}
 for(let p=pl-5;p>top;p-=5){t=moistStep(t,q,p);const e=levelAt(L,p),b=virt(t,mixOf(vap(t),p))-virt(e.t,mix(e));const E=287.05*b*Math.log(q/p);en.push(E);if(E>0)cape+=E;q=p;path.push([p,t])}
 // CIN: praca potrzebna, żeby dojść do najgrubszej warstwy, w której powietrze unosi się samo
 let run=0,from=0,best=0,at=0;en.forEach((e,i)=>{if(e>0){if(!run)from=i;run+=e;if(run>best){best=run;at=from}}else run=0});const cin=best?-sum(en.slice(0,at).filter(e=>e<0)):null;
 return{pw,zero,inv,wind,path,lcl:base&&{z:base.z-s.z,p:pl,t:dryT(th,pl)},cape,cin}}

/* ---------- wiatr z wysokością i indeksy burzowe ---------- */
const uv=(wd,ws)=>{const a=wd*Math.PI/180;return[-ws*Math.sin(a),-ws*Math.cos(a)]}; // składowe: na wschód i na północ
function windAt(L,z){const W=L.filter(o=>ok(o.ws)&&ok(o.wd));if(W.length<2||z>W[W.length-1].z-L[0].z)return null;z+=L[0].z;if(z<=W[0].z)return uv(W[0].wd,W[0].ws);let i=0;while(W[i+1].z<z)i++;const a=uv(W[i].wd,W[i].ws),b=uv(W[i+1].wd,W[i+1].ws),f=(z-W[i].z)/(W[i+1].z-W[i].z);return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}
function stormStats(L,st){const w=Array.from({length:91},(_,i)=>windAt(L,i*100)),mean=(a,b)=>{const q=w.slice(a,b+1);return q.every(Boolean)?[avg(q.map(x=>x[0])),avg(q.map(x=>x[1]))]:null},shear=z=>w[z]&&Math.hypot(w[z][0]-w[0][0],w[z][1]-w[0][1]);
 let rm=null;const m=mean(0,60),a=mean(0,5),b=mean(55,60);if(m&&a&&b){const s=[b[0]-a[0],b[1]-a[1]],n=Math.hypot(...s);if(n>.5)rm=[m[0]+7.5*s[1]/n,m[1]-7.5*s[0]/n]} // Bunkers: burza skręcająca w prawo, 7,5 m/s w bok od uskoku
 const srh=z=>{if(!rm||!w[z])return null;let t=0;for(let i=0;i<z;i++)t+=(w[i+1][0]-rm[0])*(w[i][1]-rm[1])-(w[i][0]-rm[0])*(w[i+1][1]-rm[1]);return t};
 const A=levelAt(L,850),B=levelAt(L,700),C=levelAt(L,500),wet=o=>o&&ok(o.td),k=wet(A)&&wet(B)&&C?A.t-C.t+A.td-(B.t-B.td):null,tt=wet(A)&&C?A.t+A.td-2*C.t:null;
 const Q=st.path.find(x=>Math.abs(x[0]-500)<2.5),li=Q&&C?virt(C.t,wet(C)?mixOf(vap(C.td),500):0)-virt(Q[1],mixOf(vap(Q[1]),500)):null;
 return{w,rm,s1:shear(10),s3:shear(30),s6:shear(60),h1:srh(10),h3:srh(30),k,tt,li}}

/* ---------- przekroje czas–wysokość ---------- */
const ZKM=[0,1.5,3,5.5,8,11,15],CROWS=64,zAt=u=>{const x=clamp(u,0,1)*(ZKM.length-1),i=Math.min(ZKM.length-2,Math.floor(x));return(ZKM[i]+(ZKM[i+1]-ZKM[i])*(x-i))*1e3},uAt=z=>{const k=clamp(z/1e3,0,15),i=Math.min(ZKM.length-2,ZKM.filter(v=>v<=k).length-1);return(i+(k-ZKM[i])/(ZKM[i+1]-ZKM[i]))/(ZKM.length-1)};
const rhOf=(t,td)=>ok(td)?clamp(100*Math.exp(17.62*td/(243.12+td)-17.62*t/(243.12+t)),0,100):NaN;
function atHeight(L,z){if(z<L[0].z||z>L[L.length-1].z)return null;let i=0;while(i<L.length-2&&L[i+1].z<z)i++;const a=L[i],b=L[i+1],f=(z-a.z)/(b.z-a.z),m=(x,y)=>x+(y-x)*f,A=uv(a.wd,a.ws),B=uv(b.wd,b.ws),u=m(A[0],B[0]),v=m(A[1],B[1]);return{z,t:m(a.t,b.t),rh:m(rhOf(a.t,a.td),rhOf(b.t,b.td)),w:Math.hypot(u,v)*3.6,wd:(Math.atan2(-u,-v)*180/Math.PI+360)%360}}
const crossGrid=d=>Array.from({length:DAYS*24},(_,h)=>{const L=modelSonde(d,h);return L&&Array.from({length:CROWS+1},(_,r)=>atHeight(L,clamp(zAt(r/CROWS),L[0].z,L[L.length-1].z)))});

/* ---------- wiązka: 51 wariantów ECMWF ---------- */
const ENSD=14,ENSV={t8:"temperature_850hPa",t:"temperature_2m",g:"wind_gusts_10m",p:"precipitation"},quant=(a,q)=>{const s=[...a].sort((x,y)=>x-y),i=q*(s.length-1),j=Math.floor(i);return s[j]+((s[j+1]??s[j])-s[j])*(i-j)},
 spread=v=>v.length<20?null:{lo:quant(v,.1),q1:quant(v,.25),md:quant(v,.5),q3:quant(v,.75),hi:quant(v,.9),n:v.length};
function parseEnsemble(d){const H=d?.hourly;if(H?.time?.[0]!==today+"T00:00")throw new Error("wiązka z innego dnia");const r={},n=ENSD*8+1;
 for(const k in ENSV){const M=Object.keys(H).filter(q=>q===ENSV[k]||q.startsWith(ENSV[k]+"_member")).map(q=>H[q]);r[k]=k==="p"?{M:M.map(m=>Array.from({length:ENSD},(_,d)=>{const v=m.slice(d*24+1,d*24+25);return v.length===24&&v.every(ok)?Math.max(0,sum(v.map(x=>Math.max(0,x)))):null}))}:{M:M.map(m=>Array.from({length:n},(_,i)=>k==="g"?(v=>v.length?Math.max(...v):null)(m.slice(Math.max(0,i*3-2),i*3+1).filter(ok)):m[i*3]??null))};
  r[k].S=Array.from({length:k==="p"?ENSD:n},(_,i)=>spread(r[k].M.map(m=>m[i]).filter(ok)))} // dane są godzinowe, a na wykres idzie co trzecia godzina; opad z 01:00 to suma od północy
 r.p.S.forEach((s,i)=>{if(s)s.wet=r.p.M.filter(m=>m[i]>=1).length/s.n});if(!r.t.S[8])throw new Error("wiązka bez danych");
 const w=i=>r.t8.S[i]&&r.t8.S[i].hi-r.t8.S[i].lo>5;let split=null;for(let i=0;i+3<n;i++)if(w(i)&&w(i+1)&&w(i+2)&&w(i+3)){split=i*3;break}return{...r,split}} // split: odkąd rozrzut przez 12 godzin przekracza 5°
const loadEnsemble=force=>json("wiazka",ask(CITY,{hourly:Object.values(ENSV)},{start_date:today,end_date:addDays(today,ENSD),models:"ecmwf_ifs025"}),force).then(parseEnsemble);

/* ---------- satelita EUMETSAT ---------- */
// Termin trzeba podawać zawsze: bez niego serwer skleja kafelki z różnych godzin
const WMS="https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&crs=EPSG:3857",SAT={ir:["mtg_fd/ir105_hrfi",10],fog:["mtg_fd/rgb_fog",10],geo:["mtg_fd/rgb_geocolour",10],air:["msg_fes/rgb_airmass",15]},SATH=3;
const merc=(lat,lon)=>[lon*111319.4908,6378137*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))],satSees=p=>Math.cos(p.lat*Math.PI/180)*Math.cos(p.lon*Math.PI/180)>.37; // satelita wisi nad 0°N 0°E
const satBox=(p=PLACE)=>{const[x,y]=merc(p.lat,p.lon);return[x-16e5,y-1e6,x+16e5,y+1e6].map(Math.round)},satUrl=(layers,t,png,box=satBox())=>`${WMS}&bbox=${box}&width=1200&height=750&styles=&format=image/${png?"png&transparent=true":"jpeg"}&layers=${layers.replaceAll("/",":")}${t?`&time=${new Date(t).toISOString()}`:""}`;
const parseSatTime=x=>{const t=Date.parse(/<Dimension[^>]*name="time"[^>]*default="([^"]+)"/.exec(x)?.[1]||"");if(!ok(t))throw new Error("satelita bez terminu");return t};
async function loadSatTimes(k,force){const[l,step]=SAT[k],t=parseSatTime(await(await pull("satelita",l+(PROXY?"":"/ows?service=WMS&version=1.3.0&request=GetCapabilities"),force)).text());return Array.from({length:SATH*60/step+1},(_,i)=>t-(SATH*60/step-i)*step*6e4)}

/* ---------- teraz: stacje, pył, ostrzeżenia, najbliższe godziny ---------- */
const utc=s=>s?Date.parse(s.replace(" ","T")+"Z"):NaN,fresh=(t,min)=>Date.now()-t<min*6e4,n_=v=>v==null||v===""?null:+v;
function parseStation(a){const s=Array.isArray(a)?a[0]:a;if(!s)return null;const g=(k,min=90)=>{const t=utc(s[k+"_data"]),v=n_(s[k]);return ok(v)&&fresh(t,min)?{v,at:t}:null}; // czas na stacjach jest w UTC
 return{t:g("temperatura_powietrza"),ground:g("temperatura_gruntu"),hum:g("wilgotnosc_wzgledna"),w:g("wiatr_srednia_predkosc"),g:g("wiatr_poryw_10min"),gmax:g("wiatr_predkosc_maksymalna"),wd:g("wiatr_kierunek"),p:g("opad_10min",40)}}
function mergeStations(l){const r={};for(const s of l)for(const k in s||{})r[k]??=s[k];return r} // lotnisko, a gdy czegoś nie podaje, druga stacja
const STKM=30,STUP=150,nameCase=t=>t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase());
const place_=s=>({name:nameCase(s.nazwa_stacji||""),kod:String(s.kod_stacji),lat:+s.lat,lon:+s.lon,ele:n_(s.wysokosc_npm)});
const around_=(l,p,max,up=STUP)=>l.map(s=>({...s,km:km(p,s)})).filter(s=>s.km<=max&&(!ok(s.ele)||!ok(p.ele)||Math.abs(s.ele-p.ele)<=up)).sort((a,b)=>a.km-b.km);
const nearStations=(all,p=PLACE)=>around_((all||[]).map(s=>({...place_(s),src:s})),p,STKM).map(({src,...s})=>({...s,...parseStation(src)})).filter(s=>s.t).slice(0,3);
// Kod stacji synoptycznej zaczyna się od 3, a kończy trzema cyframi numeru WMO: 351160424 to 12424
const wmoOf=(all,syn)=>{const ids=new Set((syn||[]).map(s=>s.id_stacji));return(all||[]).filter(s=>/^3/.test(s.kod_stacji)).map(s=>({...place_(s),wmo:"12"+String(s.kod_stacji).slice(-3)})).filter(s=>ids.has(s.wmo))};
const archiveStation=(all,syn,p=PLACE)=>around_(wmoOf(all,syn),p,50)[0]||null;
function parseSynop(s){if(!s)return null;const at=utc(`${s.data_pomiaru} ${String(s.godzina_pomiaru).padStart(2,"0")}:00:00`);return ok(n_(s.cisnienie))&&fresh(at,240)?{at,pr:+s.cisnienie}:null}
const nearPressure=(all,syn,p=PLACE)=>{for(const w of around_(wmoOf(all,syn),p,60,1e4).filter(w=>ok(w.ele)&&w.ele<500)){const r=parseSynop(syn.find(s=>s.id_stacji===w.wmo));if(r)return{...r,name:w.name,km:w.km}}return null}; // ciśnienie jest sprowadzone do poziomu morza; w górach to przeliczenie zawodzi
let lists=null,listsAt=0;const imgw=force=>{if(!lists||force||Date.now()-listsAt>3e5){listsAt=Date.now();lists=Promise.all([json("stacje","",force),json("synop","",force)]).then(l=>{if(!l.every(Array.isArray))throw new Error("lista stacji");return l});lists.catch(()=>lists=null)}return lists};
async function loadCounty(){if(isHome)return{teryt:"0264",woj:"dolnośląskie"};if(PLACE.lat<48.9||PLACE.lat>55||PLACE.lon<14||PLACE.lon>24.3)return null;const r=await(await pull("powiat",`${PLACE.lon},${PLACE.lat},4326`)).text(),[t,,woj]=(r.split("\n")[1]||"").split("|");if(/^\d{4}$/.test(t))return{teryt:t,woj};if(/^-1/.test(r))return null;throw new Error("powiat")} // null: poza Polską
function parseWarnings(a,teryt="0264"){const day=s=>Date.parse(s.replace(" ","T")+"Z")-offPL*36e5,now=Date.now(); // pusta lista to brak ostrzeżeń, a inna odpowiedź to awaria źródła
 if(!Array.isArray(a)){if(/brak|no products/i.test(a?.message||""))return{city:[],region:[]};throw new Error("ostrzeżenia")}
 const l=a.map(w=>({name:w.nazwa_zdarzenia,level:+w.stopien,from:day(w.obowiazuje_od),to:day(w.obowiazuje_do),text:w.tresc,prob:w.prawdopodobienstwo,teryt:w.teryt||[]})).filter(w=>w.to>now).sort((a,b)=>b.level-a.level||a.from-b.from);
 return{city:l.filter(w=>w.teryt.includes(teryt)),region:l.filter(w=>!w.teryt.includes(teryt)).map(w=>({...w,n:w.teryt.filter(t=>t.startsWith(teryt.slice(0,2))).length})).filter(w=>w.n)}}
function parseDust(d){const l=(d?.["Lista danych pomiarowych"]||[]).filter(x=>ok(x["Wartość"])).map(x=>({v:x["Wartość"],at:utc(x.Data)-offPL*36e5})).sort((a,b)=>b.at-a.at);return l[0]&&fresh(l[0].at,300)?l[0]:null} // GIOŚ podaje czas lokalny
async function loadDust(force){ // dwie najbliższe stacje GIOŚ, które podają pył na bieżąco
 const l=around_(((await json("gios"))["Lista stacji pomiarowych"]||[]).map(s=>({id:s["Identyfikator stacji"],name:s["Ulica"]?`${s["Nazwa miasta"]}, ${s["Ulica"]}`:s["Nazwa stacji"],lat:+s["WGS84 φ N"],lon:+s["WGS84 λ E"]})),PLACE,20).slice(0,5);
 const r=await Promise.all(l.map(async s=>{try{const q=(await json("stanowiska",s.id))["Lista stanowisk pomiarowych dla podanej stacji"]||[],get=async c=>(await Promise.all(q.filter(x=>x["Wskaźnik - kod"]===c).map(x=>json("pyl",x["Identyfikator stanowiska"],force).then(parseDust).catch(()=>null)))).find(Boolean)||null; // stanowiska ręczne odpowiadają błędem
  const[pm25,pm10]=await Promise.all([get("PM2.5"),get("PM10")]);return pm25||pm10?{...s,pm25,pm10}:null}catch(e){return null}}));return r.filter(Boolean).slice(0,2)}
const PMIX={pm25:[13,35,55,75,110],pm10:[20,50,80,110,150]},PMTXT=["bardzo dobre","dobre","umiarkowane","dostateczne","złe","bardzo złe"],pmClass=(k,v)=>{const i=PMIX[k].findIndex(x=>v<=x);return i<0?5:i};
function parseNowcast(d){const M=d.minutely_15,H=d.hourly,now=Date.now(),t=s=>Date.parse(s+"Z")-off*36e5; // wartość z 14:15 to suma od 14:00
 const q=M.time.map((x,i)=>({from:t(x)-9e5,to:t(x),p:M.precipitation[i],sn:M.snowfall?.[i]||0})).filter(x=>x.to>now&&ok(x.p)),i=q.findIndex(x=>x.p>=.05),j=i<0?-1:q.findIndex((x,k)=>k>i&&x.p<.05);
 const k=H.time.findIndex(x=>t(x)>now-36e5);if(!q.length)return null;return{q,start:i<0?null:q[i].from<=now?0:q[i].from,stop:j<0?null:q[j].from,snow:i>=0&&q[i].sn>0,until:q.length?q[q.length-1].to:null,c:H.cloud_cover[k]??null}}
const POLLEN={alder_pollen:"olsza",birch_pollen:"brzoza",grass_pollen:"trawy",mugwort_pollen:"bylica",ragweed_pollen:"ambrozja"};
function parseAir(d){const H=d.hourly;if(H.time[0]!==today+"T00:00")throw new Error("prognoza z innego dnia");return{pm25:H.pm2_5,pm10:H.pm10,o3:H.ozone,no2:H.nitrogen_dioxide,pollen:Object.entries(POLLEN).map(([k,name])=>({name,v:H[k]||[]}))}}
const loadAir=force=>json("powietrze",ask(CITY,{hourly:["pm2_5","pm10","ozone","nitrogen_dioxide",...Object.keys(POLLEN)]},{start_date:today,end_date:addDays(today,3)}),force).then(parseAir);
async function loadWarnings(force){const c=await loadCounty();if(!c)return{abroad:true};const a=await json("ostrzezenia","",force).catch(e=>{if(e.status===404)return JSON.parse(e.body);throw e});return{...parseWarnings(a,c.teryt),woj:c.woj}}
async function loadNow(force){const soft=p=>p.catch(()=>null),[l,warn,next,dust]=await Promise.all([soft(imgw(force)),soft(loadWarnings(force)),
  soft(json("teraz",ask(CITY,{minutely_15:["precipitation","snowfall"],hourly:["cloud_cover"]},{past_hours:1,forecast_hours:3,forecast_minutely_15:24,models:"icon_d2"}),force).then(parseNowcast)),soft(loadDust(force))]);
 const near=l?nearStations(l[0]):[];return{st:mergeStations(near),stations:l&&near,synop:l&&nearPressure(...l),warn,next,dust:dust||[]}}

/* ---------- wyszukiwanie miejsca ---------- */
const woj=t=>(t||"").replace(/^Województwo /i,"");
async function findPlaces(q){const d=await json("szukaj",`?name=${encodeURIComponent(q)}&count=8&language=pl&format=json`);
 return(d.results||[]).map(r=>({name:r.name,lat:r.latitude,lon:r.longitude,ele:r.elevation>-500&&r.elevation<9000?r.elevation:null,tz:r.timezone||HOME.tz,info:[woj(r.admin1),r.admin3&&r.admin3!==r.name?r.admin3:"",r.country_code==="PL"?"":r.country].filter(Boolean).join(", ")}))}
function osmName(d){const a=d?.address||{},main=a.city||a.town||a.village||a.municipality||a.county,loc=a.village||a.hamlet||a.suburb||a.quarter||a.neighbourhood;return main&&loc&&loc!==main?`${loc}, ${main}`:main||d?.name||""}
async function describePoint(lat,lon){ // punkt z mapy: strefa i wysokość są potrzebne, nazwa nie
 lat=+lat.toFixed(3);lon=+(((lon+540)%360+360)%360-180).toFixed(3);const[m,n]=await Promise.all([json("teraz",ask({lat,lon},{hourly:"temperature_2m"},{forecast_hours:1,timezone:"auto"})),json("nazwa",`?lat=${lat}&lon=${lon}&zoom=14&format=jsonv2&accept-language=pl`).catch(()=>null)]);
 return{name:osmName(n)||`${String(lat).replace(".",",")}° ${String(lon).replace(".",",")}°`,lat,lon,ele:m.elevation??null,tz:zoneOk(m.timezone)?m.timezone:HOME.tz}}
