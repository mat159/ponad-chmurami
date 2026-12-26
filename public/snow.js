"use strict";
/* Śnieg w wybranym miejscu: pokrywa i świeży opad z każdego modelu osobno.
   Ładowany przed app.js, korzysta z jego funkcji dopiero po starcie. */
const SNOW=new Map(),SNOWH=[24,72],SHORT={icon:"ICON",ukmo:"UKMO",arp:"ARPEGE",gfs:"GFS",gem:"GEM",ecmwf:"ECMWF"};
const snowKey=p=>p.lat.toFixed(2)+"_"+p.lon.toFixed(2);
async function loadSnow(p,force){const k=snowKey(p);SNOW.set(k,{...SNOW.get(k),busy:true,exp:Date.now()+6e4}); // blokada powtórek, także po błędzie
 const ids=Object.keys(MODELS),q=`latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&hourly=snow_depth,snowfall&models=${ids.map(m=>MODELS[m].id)}&${RANGE}&timezone=${encodeURIComponent(TZ)}`;
 try{const r=await omFetch(q,force);if(!r.ok)throw new Error(r.status);const[d]=checkDay([await r.json()]);
  if(SNOW.size>60)SNOW.clear();SNOW.set(k,{exp:Date.now()+(oldCopy(r)?6e4:TTL),m:Object.fromEntries(ids.map(m=>[m,{d:d.hourly["snow_depth_"+MODELS[m].id],f:d.hourly["snowfall_"+MODELS[m].id]}]))})}
 catch(e){const old=SNOW.get(k);SNOW.set(k,{m:old?.m,err:true,exp:Date.now()+6e4});setTimeout(()=>{if(sel&&snowKey(sel)===k)refresh()},61e3)}
 refresh()}

/* ---------- wartości w centymetrach; null = model nie podaje albo prognoza tam nie sięga ---------- */
const snowDepth=(x,h)=>x?.d?.[h]==null?null:x.d[h]*100;
function snowSum(x,h,n){ // opad jest sumą z poprzedniej godziny, więc od 14:00 liczymy wartości z 15:00 i dalszych
 if(!x?.f||h+n>=x.f.length)return null;let s=0;for(let i=h+1;i<=h+n;i++){if(x.f[i]==null)return null;s+=x.f[i]}return s}
const cmD=v=>dec(v,0),cmF=v=>dec(v,1);
function snowRange(vs,f){const v=vs.filter(x=>x!=null);if(!v.length)return null;const a=f(Math.min(...v)),b=f(Math.max(...v));return(a===b?a:`${a}–${b}`)+" cm"}

function drawSnow(p){const B=$("snow");B.hidden=!p;if(!p)return;const S=SNOW.get(snowKey(p));if(!S||!S.busy&&Date.now()>S.exp)loadSnow(p);
 const T=$("snowt"),H=$("snowh"),N=$("snown"),say=t=>{H.replaceChildren(el("b","","Śnieg"),el("span","",t));T.replaceChildren();N.textContent=""};
 if(!S?.m)return say(S?.err?"Nie udało się pobrać danych. Spróbuję ponownie za minutę.":"Pobieram…");
 const ids=Object.keys(MODELS).filter(m=>!off_.has(m)),R=[["Pokrywa",m=>snowDepth(S.m[m],hour),cmD],...SNOWH.map(n=>[`${n} h`,m=>snowSum(S.m[m],hour,n),cmF])],V=R.map(r=>ids.map(r[1])),rg=R.map((r,i)=>snowRange(V[i],r[2]));
 const part=(t,v)=>{const s=el("span","",t+" ");s.append(el("b","",v));return s};
 H.replaceChildren(el("b","","Śnieg"),part("pokrywa",rg[0]||"brak danych"),...SNOWH.map((n,i)=>part(`${i?"":"świeży opad przez "}${n} h`,rg[i+1]||"poza prognozą")));
 const top=el("tr");top.append(el("th","","cm"),...ids.map(m=>{const t=el("th","",SHORT[m]);t.scope="col";t.title=MODELS[m].name;return t}));
 T.replaceChildren(top,...R.map((r,i)=>{const tr=el("tr"),th=el("th","",i?"+"+r[0]:r[0]);th.scope="row";if(i)th.title=`Świeży śnieg w ciągu ${SNOWH[i-1]} godzin od wybranej pory`;tr.append(th,...V[i].map(v=>el("td",v==null?"na":"",v==null?"–":r[2](v))));return tr}));
 N.textContent=`Pokrywa: ${when(hour)}. Świeży opad: od tej godziny. Wartości dotyczą pól siatki 7–25 km, a nie szlaku; w terenie śniegu może być dużo więcej lub mniej. „–”: model tego nie podaje albo prognoza tam nie sięga.`}
function setupSnow(){const D=$("snow");let on=innerHeight>=1000||innerWidth<=820; // w niskim oknie tabela zabrałaby miejsce mapie
 try{const s=localStorage.getItem("snieg");if(s)on=s==="1"}catch(e){}D.open=on;
 $("snowh").addEventListener("click",()=>{try{localStorage.setItem("snieg",D.open?"0":"1")}catch(e){}})} // klik następuje przed zmianą stanu
