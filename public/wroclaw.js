"use strict";
/* Wrocław albo miejsce wybrane doraźnie: rysowanie strony. Dane i obliczenia są w wro-dane.js. */
const $=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e},svg=(w,h,s)=>`<svg viewBox="0 0 ${w} ${h}" height="${h}" aria-hidden="true">${s}</svg>`;
const dec=(v,n=1)=>{const s=v.toFixed(n);return(+s?s:s.replace("-","")).replace("-","−").replace(".",",")},deg=(v,n=1)=>ok(v)?dec(v,n)+"°C":"brak",unit=(v,u,n=0)=>ok(v)?`${dec(v,n)}${u==="%"?"":" "}${u}`:"brak";
const COMPASS=["płn.","płn.-wsch.","wsch.","płd.-wsch.","płd.","płd.-zach.","zach.","płn.-zach."],compass=d=>COMPASS[Math.round(d/45)%8],cap=s=>s[0].toUpperCase()+s.slice(1);
const fmt=(d,o)=>new Intl.DateTimeFormat("pl",{timeZone:TZ,...o}).format(new Date(t0+(d*24+12)*36e5)),dateNum=d=>fmt(d,{day:"numeric",month:"numeric"}),dayWord=d=>["Dziś","Jutro"][d]||cap(fmt(d,{weekday:"long"}));
const clock=t=>new Date(t).toLocaleTimeString("pl",{timeZone:TZ,hour:"2-digit",minute:"2-digit"}),hh=h=>`${h%24}:00`,till=h=>`${h%24||24}:00`,range=(lo,hi,n=1)=>dec(lo,n)===dec(hi,n)?dec(lo,n):`${dec(lo,n)} do ${dec(hi,n)}`;
const KC=["#3f9e78","#f3c74f","#a63a2c"],KT=["dobrze","na granicy","poza limitem"],KS=["","!","×"];

let SPOTS=isHome?HOMESPOTS:null,F=null,at=0,S=null,X=[],NOW=null,AIR=null,SPOT=null,scoreState="wait",day=hourNow()<17?0:1,hour=day?12:hourNow(),busy=false,failed=false;
const DEF=()=>JSON.parse(JSON.stringify({act:ACT0,common:COMMON0})),cfg=DEF();
try{const s=JSON.parse(localStorage.getItem("wroclaw")||"null");if(s){for(const k in cfg.act)for(const q of["g","cold","p"])if(ok(s.act?.[k]?.[q]))cfg.act[k][q]=s.act[k][q];for(const q in cfg.common)if(ok(s.common?.[q]))cfg.common[q]=s.common[q]}}catch(e){}
const pmAt=h=>AIR?.pm25[h]??null,firstHour=d=>d?0:hourNow();

/* ---------- odpowiedź ---------- */
function drawAnswer(){const D=X.length&&daily(F,S,X,day,firstHour(day));
 if(!D){$("whead").textContent=busy?"Pobieram prognozę":"Nie udało się pobrać prognozy";$("wsub").textContent=busy?"To potrwa kilka sekund.":"Sprawdź połączenie i naciśnij Odśwież.";return}
 const v=verdict(D),late=!day&&hourNow()>=18,diff=ok(D.norm)?D.max-D.norm:0,full=!day&&hourNow()>=13;
 $("whead").textContent=`${day?dayWord(day):late?"Dziś wieczorem":"Dziś"} ${v.A}${v.join}${v.B}`;
 const p=[`${day>1?"":cap(fmt(day,{weekday:"long"}))+" "}${day>1?cap(dateNum(day)):dateNum(day)}.`,`${full?"Do końca dnia":"Najwyżej"} ${full?range(D.min,D.max)+"°C":deg(D.max)}${full||Math.abs(diff)<1?"":`, czyli ${dec(Math.abs(diff))}° ${diff>0?"powyżej":"poniżej"} normy`}.`];
 if(D.g&&D.g.g>=35)p.push(`Porywy do ${dec(D.g.g,0)} km/h ok. ${hh(D.g.h)}${D.ghi.ghi>D.g.g+8?`, w najostrzejszym modelu ${dec(D.ghi.ghi,0)}`:""}.`);
 if(D.rain>=.05||D.rhi>=.5){const w=spans(D.hours,o=>o.wet>o.n/2&&o.p>=.1);p.push(`${D.snow>=.5?"Opady":"Deszcz"}: ${dec(D.rain)} mm${D.rn?` (modele ${range(D.rlo,D.rhi)})`:""}${w.length&&w.length<4?", najpewniej "+w.map(([a,b])=>`${hh(a)}–${till(b)}`).join(" i "):""}.`)}
 $("wsub").textContent=p.join(" ")}
const span_=(a,b)=>{const f=t=>new Intl.DateTimeFormat("pl",{timeZone:TZ,weekday:"short",hour:"2-digit",minute:"2-digit"}).format(t);return`${a<Date.now()?"teraz":f(a)} – ${f(b)}`};
function drawWarn(){const B=$("wwarn");B.replaceChildren();if(!NOW)return;const W=NOW.warn;
 if(!W){const p=el("p","region","Nie udało się sprawdzić ostrzeżeń IMGW. Zobacz je na ");const a=el("a","","meteo.imgw.pl");a.href="https://meteo.imgw.pl/";p.append(a,".");B.append(p);return}
 if(W.abroad)return B.append(el("p","region","Ostrzeżenia IMGW obejmują tylko Polskę. Sprawdź ostrzeżenia miejscowej służby."));
 for(const w of W.city){const d=el("div","warn l"+w.level),p=el("p","",w.text);d.append(el("i","",w.level+"°"),el("b","",`${w.name}, ${span_(w.from,w.to)}`),p);B.append(d)}
 const r=new Map();for(const w of W.region)r.set(w.name+w.level,{...w,n:(r.get(w.name+w.level)?.n||0)+w.n});
 B.append(el("p","region",(W.city.length?"":(isHome?"Dla Wrocławia nie ma ostrzeżeń IMGW. ":"Dla tego powiatu nie ma ostrzeżeń IMGW. "))+(r.size?`W innych powiatach województwa ${({"dolnośląskie":"dolnośląskiego"})[W.woj]||(W.woj||"").replace(/ie$/,"iego")}: ${[...r.values()].map(w=>`${w.name.toLowerCase()} (${w.level}. stopień, ${w.n} ${w.n===1?"powiat":w.n%10>1&&w.n%10<5&&(w.n<10||w.n>20)?"powiaty":"powiatów"})`).join(", ")}.`:"")))}

/* ---------- teraz ---------- */
const tile=(t,v,s)=>{const d=el("div"),x=el("dd","",v);if(s)x.append(el("small","",s));d.append(el("dt","",t),x);return d};
function drawNow(){const B=$("wnow"),h=hourNow(),o=X[h]||{},s=NOW?.st||{},m=(x,f)=>x?f(x.v):null,src=(x,t="")=>(x?`${t?t+", ":""}pomiar ${clock(x.at)}`:"z prognozy"),dust=NOW?.dust.find(d=>d.pm25),p=dust?.pm25;
 const t=s.t?.v??o.t,gust=s.g&&s.gmax?(s.g.v>s.gmax.v?s.g:s.gmax):s.g||s.gmax,wv=s.w?s.w.v*3.6:o.w;
 const hum=s.hum?.v??o.hum,dew=ok(t)&&ok(hum)?dewPoint(t,hum):null,c=NOW?.next?.c??o.c;
 const e=ok(hum)&&ok(t)?hum/100*6.105*Math.exp(17.27*t/(237.7+t)):null,feel=ok(o.a)&&ok(t)?o.a-o.t+t:null;
 B.replaceChildren(tile("Temperatura",deg(t),`odczuwalna ok. ${deg(feel,0)}, ${src(s.t)}`),tile("Wilgotność",unit(hum,"%"),`punkt rosy ${deg(dew)}, ${src(s.hum)}`),
  tile("Wiatr",unit(wv,"km/h"),`${gust?`do ${dec(gust.v*3.6,0)} km/h, `:ok(o.g)?`porywy ok. ${dec(o.g,0)}, `:""}${s.wd||ok(o.wd)?compass(s.wd?.v??o.wd)+", ":""}${src(s.w)}`),
  tile("Opad",s.p?unit(s.p.v,"mm",1):unit(o.p,"mm/h",1),s.p?`w 10 minut, ${src(s.p)}`:"z prognozy"),tile("Zachmurzenie",unit(c,"%"),"z prognozy"),
  tile("Ciśnienie",unit(NOW?.synop?.pr??o.pr,"hPa",NOW?.synop?1:0),NOW?.synop?`${trend(h)}, pomiar ${clock(NOW.synop.at)}`:"z prognozy"),tile("Pył PM2,5",p?unit(p.v,"µg/m³"):unit(pmAt(h),"µg/m³"),p?`${PMTXT[pmClass("pm25",p.v)]}, ${src(p)}`:"z prognozy"));
 const N=NOW?.next,q=N&&(N.start==null?`Bez opadów co najmniej do ${clock(N.until)}.`:`${N.snow?"Śnieg":"Deszcz"} ${N.start===0?"pada teraz":`od ok. ${clock(N.start)}`}${N.stop?`, przerwa ok. ${clock(N.stop)}`:""}.`);$("wnext").textContent=q?q+" Według ICON-D2, co 15 minut.":"";
 const L=NOW?.stations;$("wsrc").hidden=!NOW||isHome&&!!L?.length;$("wsrc").textContent=!NOW?"":!L?"Nie udało się pobrać pomiarów IMGW, więc widzisz wartości z prognozy.":L.length?`Pomiary: ${L[0].name}, ${dec(L[0].km,0)} km stąd${ok(L[0].ele)?`, na wysokości ${L[0].ele} m`:""}${s.hum&&!L[0].hum||s.w&&!L[0].w?" (brakujące wartości z kolejnej najbliższej stacji)":""}.${NOW.synop?` Ciśnienie: ${NOW.synop.name}, ${dec(NOW.synop.km,0)} km.`:""}`:`W promieniu ${STKM} km nie ma stacji IMGW na podobnej wysokości, więc widzisz wartości z prognozy.`;const no=F&&!isHome?MK.filter(m=>!F[m]):[];if(no.length&&NOW)$("wsrc").append(` Prognoza z ${MK.length-no.length} modeli, tego miejsca nie obejmuje ${no.map(m=>MODELS[m].name).join(", ")}.`)}
const trend=h=>{const a=X[h]?.pr,b=X[h+3]?.pr;if(!ok(a)||!ok(b))return"";const d=b-a;return Math.abs(d)<1?"stabilne":`${d>0?"wzrośnie":"spadnie"} o ${dec(Math.abs(d),0)} w 3 h`};

/* ---------- dni ---------- */
const P_={sun:"M16 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M7.5 24.5l2-2M22.5 9.5l2-2",cloud:"M9.5 21a4.5 4.5 0 0 1 .3-9 6.5 6.5 0 0 1 12.3-.6A4.9 4.9 0 0 1 22.500 21z",part:"M11 9.500a4 4 0 0 1 7.300-2M6 8.500 4.500 7M14 3v2M21 5l-1.500 1.500M9.500 24a4.500 4.500 0 0 1 .3-9 6.500 6.500 0 0 1 12.300-.6A4.900 4.900 0 0 1 22.500 24z"},LOW={rain:"M11 24l-1.500 4M17 24l-1.500 4M23 24l-1.500 4",snow:"M10.500 25v3M9 26.500h3M16 25v3M14.500 26.500h3M21.500 25v3M20 26.500h3",storm:"M17 22l-3 4h4l-3 4",fog:"M8 25h16M10 28h12"};
function icon(D){const low=D.storm>=2?"storm":D.rain>=1||D.rainy>D.rn/2?D.snow>=.5&&D.max<4?"snow":"rain":D.fog>=3?"fog":"",k=low?"cloud":D.c<30?"sun":D.c<70?"part":"cloud";return`<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="${P_[k]}"/>${low?`<path d="${LOW[low]}"/>`:""}</svg>`}
function drawDays(){const B=$("wdays");B.replaceChildren();for(let d=0;d<DAYS;d++){const D=daily(F,S,X,d);if(!D)continue;const b=el("button"),n=el("span","n",d<2?dayWord(d):fmt(d,{weekday:"short"}));n.append(el("span",""," "+dateNum(d)));b.innerHTML=icon(D);b.prepend(n);
  const x=el("div"),t=el("div","t",dec(D.max,0)+"° ");t.append(el("span","",dec(D.min,0)+"°"));x.append(t,el("small","",D.rain<.05?"sucho":dec(D.rain)+" mm"));b.append(x);b.setAttribute("aria-pressed",d===day);b.title=`${dayWord(d)} ${dateNum(d)}: od ${deg(D.min)} do ${deg(D.max)}, modele dają najwyżej ${range(D.tlo,D.thi)}°C. Opady ${dec(D.rain)} mm. Modele z całą dobą: ${D.models}.`;
  b.onclick=()=>{day=d;if(!d&&hour<hourNow())hour=hourNow();draw()};B.append(b)}}

/* ---------- kiedy wyjść ---------- */
const setHour=h=>{hour=clamp(h,0,23);drawHour()};
function drawOut(){const B=$("wout"),H=X.slice(day*24,day*24+24),f=firstHour(day);B.replaceChildren();
 for(const k in cfg.act){const L=cfg.act[k],r=H.map(o=>o&&{h:o.h,...rate(o,L,cfg.common,pmAt(o.h))}),b=bestTime(r.filter(o=>o&&o.h%24>=f)),d=el("div","act"),s=el("div","strip");
  const main=()=>{const c={};r.filter(o=>o&&o.h%24>=Math.max(6,f)&&o.h%24<22&&o.k).forEach(o=>o.why.slice(0,1).forEach(w=>c[w]=(c[w]||0)+1));return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]).join(", ")};
  const t=b.k==null?"na dziś już po wszystkim":b.k===2?`raczej nie (${main()})`:`${b.k?"na granicy":"dobrze"} ${b.all?day?"cały dzień":"do wieczora":`${hh(b.from)}–${till(b.to)}`}${b.k||!b.all?main()?`, poza tym: ${main()}`:"":""}`;
  d.append(el("b","",L.name),el("span","",t),s);H.forEach((o,i)=>{const q=r[i],c=el("button",q?"k"+q.k+(i<f?" past":""):"",q?KS[q.k]:"");if(q){c.style.background=KC[q.k];c.title=c.ariaLabel=`${L.name}, ${i}:00: ${KT[q.k]}${q.why.length?" ("+q.why.join(", ")+")":""}`}c.dataset.h=i;c.tabIndex=-1;c.onclick=()=>setHour(i);s.append(c)});B.append(d)}
 const p=el("p","wkey");KT.forEach((t,i)=>{const k=el("span","key"),c=el("i","",KS[i]);c.style.background=KC[i];if(i===2)c.style.color="#fff";k.append(c,t);p.append(k)});p.append("Liczą się porywy, odczuwalna, opady, burze i pył. ");const l=el("button","lnk","Zmień limity");l.onclick=openSettings;p.append(l);B.append(p)}

/* ---------- wykresy: wspólna oś godzin ---------- */
const PL=38,PR=4;let CW=0;const xx=i=>PL+(i+.5)*(CW-PL-PR)/24,bw=()=>(CW-PL-PR)/24;
const nice=(lo,hi,n=3)=>{const s=(hi-lo)/n||1,p=10**Math.floor(Math.log10(s)),q=[1,2,5,10].find(m=>m*p>=s)*p;return Array.from({length:Math.floor(hi/q+1e-9)-Math.ceil(lo/q-1e-9)+1},(_,i)=>(Math.ceil(lo/q-1e-9)+i)*q)};
function plot(H,lo,hi,body,{n=3,f=v=>dec(v,0),axis=true}={}){const top=8,bot=H-(axis?20:5),y=v=>bot-(v-lo)/(hi-lo)*(bot-top),{rise,set}=riseSet(CITY.lat,CITY.lon,day),sx=h=>PL+clamp(h-day*24,0,24)*bw();
 const g=nice(lo,hi,n).map(v=>`<line x1="${PL}" x2="${CW-PR}" y1="${y(v)}" y2="${y(v)}" stroke="#dfe7e4"/><text x="${PL-6}" y="${y(v)+4}" text-anchor="end">${f(v)}</text>`).join("");
 const night=`<rect x="${PL}" y="${top}" width="${sx(rise)-PL}" height="${bot-top}" fill="#eef2f5"/><rect x="${sx(set)}" y="${top}" width="${CW-PR-sx(set)}" height="${bot-top}" fill="#eef2f5"/>`;
 return svg(CW,H,night+g+body(y,top,bot)+(axis?(CW<500?[0,6,12,18]:[0,3,6,9,12,15,18,21]).map(h=>`<text x="${PL+h*bw()}" y="${H-4}" text-anchor="${h?"middle":"start"}">${h}:00</text>`).join(""):"")+`<line class="cur" y1="${top}" y2="${bot}" stroke="#17332c" stroke-width="1.5"/>`)}
const line=(H,k,y)=>{let s="",on=false;H.forEach((o,i)=>{if(o&&ok(o[k])){s+=(on?"L":"M")+xx(i).toFixed(1)+" "+y(o[k]).toFixed(1);on=true}else on=false});return s};
const band=(H,a,b,y)=>{const q=H.map((o,i)=>o&&ok(o[a])&&ok(o[b])?i:-1).filter(i=>i>=0);return q.length?`M${q.map(i=>xx(i).toFixed(1)+" "+y(H[i][b]).toFixed(1)).join("L")}L${q.reverse().map(i=>xx(i).toFixed(1)+" "+y(H[i][a]).toFixed(1)).join("L")}Z`:""};
const ext=(H,...k)=>{const v=H.filter(Boolean).flatMap(o=>k.map(q=>o[q])).filter(ok);return[Math.min(...v),Math.max(...v)]},col=(H,f)=>H.map((o,i)=>o?f(o,i):"").join("");
const stroke=(d,c,x="")=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
const wetName=o=>o.sn>=.05&&o.t<2?"śnieg":"opady";
const PANELS=[
 ["Temperatura",(H)=>{const[a,b]=ext(H,"tlo","thi","a","dew"),p=Math.max(1,(b-a)*.06);return plot(170,a-p,b+p,y=>`<path d="${band(H,"tlo","thi",y)}" fill="#f2a600" opacity=".25"/>`+stroke(line(H,"dew",y),"#23746f",'stroke-dasharray="1 5"')+stroke(line(H,"a",y),"#55657a",'stroke-dasharray="7 5"')+stroke(line(H,"t",y),"#a85400"),{n:4,f:v=>dec(v,0)+"°",axis:false})},
  o=>[["",deg(o.t)],["odczuwalna (kreski)",deg(o.a)],["punkt rosy (kropki)",deg(o.dew)],["modele (pas)",range(o.tlo,o.thi)+"°C"]]],
 ["Opady",H=>{const b=Math.max(1,ext(H,"phi")[1]*1.1);return plot(110,0,b,(y,t,z)=>col(H,(o,i)=>ok(o.p)?`<rect x="${xx(i)-bw()*.36}" y="${y(o.p)}" width="${bw()*.72}" height="${Math.max(0,z-y(o.p))}" rx="1.500" fill="#3577ab"/>${o.phi>=.1?`<line x1="${xx(i)-bw()*.36}" x2="${xx(i)+bw()*.36}" y1="${y(o.phi)}" y2="${y(o.phi)}" stroke="#184a86" stroke-width="1.500"/>`:""}`:""),{n:2,f:v=>dec(v,v%1?1:0),axis:false})},
  o=>[["",unit(o.p,"mm",2)],["najwyższy model (kreska)",unit(o.phi,"mm",1)],["",`${o.wet} z ${o.n} modeli widzi ${wetName(o)}`],["szansa",unit(o.pp,"%")],...(o.sn>=.05?[["śnieg",unit(o.sn,"cm",1)]]:[]),...(o.storm?[["burza w modelach",String(o.storm)]]:[])]],
 ["Zachmurzenie",H=>{const R=[["ch","wys."],["cm","śred."],["cl","nis."],["c","razem"]];return svg(CW,82,R.map(([k,n],r)=>`<text x="0" y="${r*19+(r===3?20:16)}">${n}</text>`+col(H,(o,i)=>`<rect x="${xx(i)-bw()/2+.5}" y="${r*19+(r===3?7:3)}" width="${bw()-1}" height="17" fill="${ok(o[k])?cloudCol(o[k]):"none"}"/>`)).join("")+'<line class="cur" y1="2" y2="81" stroke="#17332c" stroke-width="1.5"/>')},
  o=>[["",unit(o.c,"%")],["wysokie",unit(o.ch,"%")],["średnie",unit(o.cm,"%")],["niskie",unit(o.cl,"%")],["słońce w tej godzinie",unit(o.sun,"min")]]],
 ["Wilgotność",H=>{const a=Math.min(40,Math.floor((ext(H,"hlo")[0]-3)/10)*10);return plot(110,a,100,y=>`<path d="${band(H,"hlo","hhi",y)}" fill="#23746f" opacity=".16"/>`+stroke(line(H,"hum",y),"#23746f"),{n:3,f:v=>dec(v,0)+"%",axis:false})},
  o=>[["",unit(o.hum,"%")],["modele",ok(o.hlo)?range(o.hlo,o.hhi,0)+"%":"brak"],["widzialność",ok(o.vis)?(o.vis>=1e4?"ponad 10 km":unit(o.vis/1e3,"km",1)):"brak"],...(o.fog?[["mgła w modelach",String(o.fog)]]:[])]],
 ["Wiatr",H=>{const b=Math.max(30,ext(H,"ghi")[1]*1.05);return plot(140,0,b,(y,t,z)=>col(H,(o,i)=>ok(o.g)?`<rect x="${xx(i)-bw()*.36}" y="${y(o.g)}" width="${bw()*.72}" height="${z-y(o.g)}" rx="1.500" fill="#cdc4e3"/><line x1="${xx(i)-bw()*.36}" x2="${xx(i)+bw()*.36}" y1="${y(o.ghi)}" y2="${y(o.ghi)}" stroke="#8b7bb8" stroke-width="1.500"/>`:"")+stroke(line(H,"w",y),"#36205f")+col(H,(o,i)=>ok(o.wd)&&(CW>600||i%2===0)?`<path transform="translate(${xx(i)} ${z-9}) rotate(${Math.round(o.wd)})" d="M0-5V5M-3 2 0 5 3 2" fill="none" stroke="#36205f" stroke-width="1.300"/>`:""),{n:3,axis:false})},
  o=>[["średni (linia)",unit(o.w,"km/h")],["porywy (słupki)",unit(o.g,"km/h")],["najwyższy model (kreska)",unit(o.ghi,"km/h")],["kierunek",ok(o.wd)?compass(o.wd):"brak"]]],
 ["Ciśnienie",H=>{let[a,b]=ext(H,"pr");const m=(a+b)/2;if(b-a<8){a=m-4;b=m+4}return plot(104,a-1,b+1,y=>stroke(line(H,"pr",y),"#51645e"),{n:2})},o=>[["",unit(o.pr,"hPa")],["indeks UV",ok(o.uv)?dec(o.uv,0):"brak"]]]];
const cloudCol=v=>{const f=v/100,m=(a,b)=>Math.round(a+(b-a)*f);return`rgb(${m(226,85)},${m(238,101)},${m(247,122)})`};
function drawCharts(){const B=$("wcharts"),H=X.slice(day*24,day*24+24);CW=Math.max(300,B.clientWidth);B.replaceChildren();if(!H.some(Boolean))return;
 for(const[name,f]of PANELS){const d=el("div","pan"),h=el("header");d.innerHTML=f(H);d.prepend(h);h.append(el("b","",name),el("span"));const s=d.querySelector("svg"),pick=e=>{const r=s.getBoundingClientRect();setHour(Math.floor(((e.clientX-r.left)/r.width*CW-PL)/bw()))};s.onclick=pick;s.onpointermove=e=>{if(e.pointerType==="mouse")pick(e)};B.append(d)}
 const C=[["Godz.",o=>hh(o.h)],["Temp. °C",o=>dec(o.t)],["Odcz. °C",o=>dec(o.a)],["Wilg. %",o=>f0(o.hum)],["P. rosy °C",o=>f1(o.dew)],["Opad mm",o=>ok(o.p)?dec(o.p,2):"–"],["Szansa %",o=>f0(o.pp)],["Śnieg cm",o=>f1(o.sn)],["Chmury %",o=>f0(o.c)],["Niskie %",o=>f0(o.cl)],["Średnie %",o=>f0(o.cm)],["Wysokie %",o=>f0(o.ch)],["Słońce min",o=>f0(o.sun)],["Wiatr km/h",o=>f0(o.w)],["Porywy km/h",o=>f0(o.g)],["Kierunek",o=>ok(o.wd)?compass(o.wd):"–"],["Ciśn. hPa",o=>f0(o.pr)],["Widz. km",o=>ok(o.vis)?o.vis>=1e4?">10":dec(o.vis/1e3):"–"],["UV",o=>f0(o.uv)],["PM2,5",o=>f0(pmAt(o.h))]];
 const T=$("wtable"),th=el("thead"),tr=el("tr"),tb=el("tbody");C.forEach(c=>{const t=el("th","",c[0]);t.scope="col";tr.append(t)});th.append(tr);H.filter(Boolean).forEach(o=>{const r=el("tr");r.dataset.h=o.h%24;C.forEach((c,i)=>{const t=el(i?"td":"th","",c[1](o));if(!i)t.scope="row";r.append(t)});tb.append(r)});T.replaceChildren(th,tb)}
const f0=v=>ok(v)?dec(v,0):"–",f1=v=>ok(v)?dec(v):"–";
function drawHour(){const o=X[day*24+hour];$("whour").value=hour;$("whlab").textContent=`${dayWord(day)}, ${hour}:00`;$("whour").setAttribute("aria-valuetext",`${hour}:00`+(o?`, ${deg(o.t)}, opady ${unit(o.p,"mm",1)}, wiatr ${unit(o.w,"km/h")}`:""));
 document.querySelectorAll(".pan .cur").forEach(l=>{l.setAttribute("x1",xx(hour));l.setAttribute("x2",xx(hour))});
 document.querySelectorAll(".pan header").forEach((h,i)=>{while(h.children.length>1)h.lastChild.remove();if(o)for(const[t,v]of PANELS[i][2](o)){const s=el("span","",t?t+" ":"");s.append(el("strong","",v));h.append(s)}});
 document.querySelectorAll("#wout [data-h]").forEach(b=>b.setAttribute("aria-pressed",+b.dataset.h===hour));document.querySelectorAll("#wtable tbody tr").forEach(r=>r.classList.toggle("on",+r.dataset.h===hour));
 document.querySelectorAll("#wspot [data-h]").forEach(b=>b.classList.toggle("on",+b.dataset.h===hour))}

/* ---------- doba w liczbach ---------- */
const row=(t,v,s)=>{const d=el("div"),x=el("dd","",v);if(s)x.append(el("small","",s));d.append(el("dt","",t),x);return d};
function drawSum(){const D=daily(F,S,X,day),B=$("wsum");B.replaceChildren();if(!D)return;const len=D.set-D.rise,at=o=>o?`ok. ${hh(o.h)}`:"";
 B.append(row("Najwyższa temperatura",deg(D.max),`modele ${range(D.tlo,D.thi)}°C${ok(D.norm)?`, norma ${deg(D.norm)}`:""}`),row("Najniższa temperatura",deg(D.min),ok(D.normMin)?`norma ${deg(D.normMin)}`:""),row("Odczuwalna",range(D.feel,D.feelHi)+"°C"),
  row("Suma opadów",unit(D.rain,"mm",1),D.rn?`modele ${range(D.rlo,D.rhi)} mm, pada w ${D.rainy} z ${D.rn}`:""),...(D.snow>=.1?[row("Świeży śnieg",unit(D.snow,"cm",1))]:[]),row("Średnia wilgotność",unit(D.hum,"%")),row("Zachmurzenie w dzień",unit(D.c,"%")),row("Słońce",`${dec(D.sun)} h`,`z ${dec(len)} h dnia`),
  row("Największe porywy",unit(D.g?.g,"km/h"),D.g?`${at(D.g)}, najwyższy model ${dec(D.ghi.ghi,0)}`:""),row("Średnie ciśnienie",unit(D.pr,"hPa")),row("Najsłabsza widzialność",ok(D.vis)?D.vis>=1e4?"ponad 10 km":unit(D.vis/1e3,"km",1):"brak"),row("Najwyższy indeks UV",D.uv?dec(D.uv.uv,0):"brak"),row("Wschód i zachód",`${hm(D.rise)} – ${hm(D.set)}`));
 if(D.models<5)B.append(el("p","",`Ten dzień liczy tylko ${D.models} z ${MK.length} modeli, więc prognoza jest mniej pewna.`))}

/* ---------- słońce poza miastem ---------- */
const RAMP=[[85,101,122],[216,216,210],[242,166,0]],ramp=s=>{s=clamp(s,0,1)*2;const i=s>=1?1:0,f=s-i;return`rgb(${RAMP[i].map((a,q)=>Math.round(a+(RAMP[i+1][q]-a)*f))})`};
function drawSpots(){const B=$("wspot"),T=$("wspott");B.replaceChildren();$("wspots").hidden=!!SPOTS&&!SPOTS.length;if(!SPOT||!SPOTS){T.textContent=SPOT===null?"Liczę chmury na różnych wysokościach…":"Nie udało się pobrać chmur na wysokościach. Spróbuję przy następnym odświeżeniu.";return}
 if(day>=SUNDAYS){T.textContent=`Chmury według wysokości liczę na ${SUNDAYS} dni. Wybierz bliższy dzień.`;return}
 const{rise,set}=riseSet(CITY.lat,CITY.lon,day),f=firstHour(day),L=[];for(let h=Math.ceil(rise-.5);h<set-.5;h++)L.push(h);const todo=L.filter(h=>h%24>=f);
 const A=SPOTS.map((p,i)=>{const v=todo.map(h=>SPOT[i][h]).filter(ok);return v.length?avg(v):null});
 if(A[0]==null)T.textContent="Dziś słońce już zaszło. Wybierz następny dzień.";else{const j=A.slice(1).findIndex((v,i)=>v>=.5&&v>=A[0]+.2)+1,b=A.indexOf(Math.max(...A));
  const here=isHome?"W mieście":"Na miejscu";T.textContent=A[0]>=.5?`${here} też szansa na słońce: średnio ${dec(A[0]*100,0)}%.`:j?`${here} szaro, a słońce powinno być już od ${SPOTS[j].ele} m: ${SPOTS[j].name}, średnio ${dec(A[j]*100,0)}%.`:b&&A[b]>=A[0]+.1?`Trochę lepiej wyżej: ${SPOTS[b].name}, średnio ${dec(A[b]*100,0)}%, ${here.toLowerCase()} ${dec(A[0]*100,0)}%.`:"Wyjazd w góry niewiele zmieni: chmury sięgają też ponad szczyty."}
 const G=el("div","sun4");SPOTS.forEach((p,i)=>{const s=el("i");L.forEach(h=>{const v=SPOT[i][h],c=el("span");c.dataset.h=h%24;c.style.background=ok(v)?ramp(v):"#e9efed";if(h%24<f)c.style.opacity=.35;c.title=`${p.name}, ${h%24}:00: ${ok(v)?dec(v*100,0)+"%":"brak danych"}`;s.append(c)});const n=el("span","",p.name);n.title=`${p.name}, ${Math.round(p.ele)} m${p.km?`, ${dec(p.km,0)} km stąd`:""}`;G.append(n,s,el("b","",A[i]==null?"–":dec(A[i]*100,0)+"%"))});
 const k=el("small");k.append(el("span","",`${L[0]%24}:00`),el("span","",`${L[L.length-1]%24+1}:00`));G.append(k);const p=el("p");p.append("Szansa na słońce w ciągu dnia. ");const a=el("a","","Pokaż na mapie gór");a.href="./";p.append(a);p.style.marginTop="8px";B.append(G,p)}

const script=src=>new Promise((res,rej)=>{const e=el("script");e.src=src;e.onload=res;e.onerror=()=>rej(new Error(src));document.head.append(e)});
async function findSpots(){if(SPOTS)return SPOTS;await script("peaks.js");const l=pickSpots(PEAKS,PLACE);return SPOTS=l.length?await addFloors(l):l} // lista szczytów jest potrzebna tylko poza Wrocławiem

/* ---------- powietrze i pyłki ---------- */
function drawAir(){const B=$("wair");B.replaceChildren();for(const d of NOW?.dust||[]){const v=["pm25","pm10"].filter(k=>d[k]).map(k=>`${k==="pm25"?"PM2,5":"PM10"} ${dec(d[k].v,0)} µg/m³`).join(", "),c=Math.max(...["pm25","pm10"].filter(k=>d[k]).map(k=>pmClass(k,d[k].v))),x=el("div","air");x.append(el("b","",cap(PMTXT[c])),el("span","",isHome?d.name:`${d.name} (${dec(d.km,0)} km)`));B.append(x,el("p","",`${v}, pomiar ${clock((d.pm25||d.pm10).at)}.`))}
 if(NOW&&!NOW.dust.length)B.append(el("p","",isHome?"Stacje GIOŚ nie podają teraz świeżych pomiarów pyłu.":"W promieniu 20 km żadna stacja GIOŚ nie podaje teraz pyłu."));
 if(AIR===false)return B.append(el("p","","Nie udało się pobrać prognozy powietrza."));if(!AIR)return;
 B.append(el("h3","","Prognoza na wybrany dzień"));const H=k=>AIR[k].slice(day*24,day*24+24).filter(ok),p=H("pm25");
 if(!p.length){B.append(el("p","","Prognoza powietrza sięga 4 dni. Wybierz bliższy dzień."));return}
 const hi=Math.max(...p),h=AIR.pm25.slice(day*24,day*24+24).indexOf(hi);B.append(el("p","",`PM2,5: średnio ${dec(avg(p),0)}, najwyżej ${dec(hi,0)} µg/m³ ok. ${h}:00 (${PMTXT[pmClass("pm25",hi)]}). PM10: najwyżej ${dec(Math.max(...H("pm10")),0)}. ${[["o3","Ozon"],["no2","NO₂"]].filter(([k])=>H(k).length).map(([k,n])=>`${n}: najwyżej ${dec(Math.max(...H(k)),0)}.`).join(" ")}`));
 B.append(el("h3","","Pyłki"));const q=AIR.pollen.map(x=>({name:x.name,v:x.v.slice(day*24,day*24+24).filter(ok)})),P=q.filter(x=>x.v.length).map(x=>({name:x.name,v:Math.max(...x.v)})).filter(x=>x.v>=1).sort((a,b)=>b.v-a.v);
 B.append(el("p","",!q.some(x=>x.v.length)?"Na ten dzień nie ma prognozy pyłków.":P.length?`Najwyżej w ciągu dnia, ziaren na m³: ${P.map(x=>`${x.name} ${dec(x.v,0)}`).join(", ")}.`:"Nic nie pyli: olsza, brzoza, trawy, bylica i ambrozja poniżej 1 ziarna na m³."))}

/* ---------- trafność ---------- */
function drawScore(){const B=$("wscore"),T=$("wscoret");B.replaceChildren();if(!S){T.textContent=scoreState==="none"?"W promieniu 50 km nie ma stacji z archiwum pomiarów na podobnej wysokości. Prognoza jest tu zwykłą średnią modeli, bez poprawek.":scoreState==="wait"?"Porównuję prognozy z pomiarami z ostatnich 30 dni…":"Nie udało się pobrać pomiarów z przeszłości. Prognoza jest teraz zwykłą średnią modeli, bez poprawek.";return}
 T.textContent=`Średni błąd prognozy sprzed doby z ostatnich ${PAST} dni, względem stacji ${S.station.name}${S.station.km>=1&&!isHome?` (${dec(S.station.km,0)} km stąd)`:""}. Im krótszy pasek, tym lepiej. Z tych błędów strona liczy poprawki i wagi modeli.`;
 for(const[q,name,u,n,hi,lo]of[["t","Temperatura","°C",2,"za ciepło","za zimno"],["h","Wilgotność","pkt %",1,"za wilgotno","za sucho"],["w","Wiatr średni","km/h",1,"za mocno","za słabo"]]){const R=S[q],d=el("div");d.append(el("h3","",`${name}, ${u}`));B.append(d);if(!R){d.append(el("p","","Brak pomiarów."));continue}
  const l=[["Ta strona",R.fixed,null,1],["Zwykła średnia",R.raw,null],...Object.entries(R.m).map(([m,x])=>[MODELS[m].name,x.mae,x.mean]).sort((a,b)=>a[1]-b[1])],mx=Math.max(...l.map(x=>x[1]));
  for(const[t,v,b,me]of l){const r=el("div",me?"sc me":"sc"),i=el("i");i.style.width=v/mx*100+"%";r.append(el("span","",t),i,el("span","",dec(v,n)));if(b!=null)r.title=`${t}: średnio ${dec(Math.abs(b),n)} ${u} ${b>0?hi:lo}`;d.append(r)}
  const w=Object.entries(R.m).filter(([,x])=>Math.abs(x.mean)>.6*x.mae).map(([m,x])=>`${MODELS[m].name} ${x.mean>0?hi:lo} o ${dec(Math.abs(x.mean),n)}`);if(w.length)d.append(el("p","",`Stałe odchylenia: ${w.join(", ")}.`))}}

/* ---------- radar ---------- */
let rmap=null,frames=[],rl=[],rt=null,radarAt=0;
async function loadRadar(force){if(!window.L)return;if(!rmap){rmap=L.map("wmap",{scrollWheelZoom:false,minZoom:6,maxZoom:10}).setView([CITY.lat,CITY.lon],8);rmap.attributionControl.setPrefix(false);
  L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",{className:"gray",opacity:.7,attribution:"© OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)"}).addTo(rmap);L.circleMarker([CITY.lat,CITY.lon],{radius:6,color:"#17332c",weight:3,fillColor:"#fff",fillOpacity:1,interactive:false}).addTo(rmap)}
 try{const d=await json("radar","",force),f=(d.radar?.past||[]).slice(-13);if(!f.length)throw 0;radarAt=Date.now();stop();rl.forEach(l=>l.remove());frames=f;
  rl=f.map(x=>L.tileLayer(`${d.host}${x.path}/512/{z}/{x}/{y}/2/1_1.png`,{tileSize:512,zoomOffset:-1,maxNativeZoom:8,opacity:0,zIndex:10,attribution:"Radar: RainViewer"}));$("wframe").max=f.length-1;show(f.length-1);$("wradt").textContent="Ostatnie 2 godziny, co 10 minut. Radar nie widzi najsłabszej mżawki."}
 catch(e){if(!frames.length)$("wradt").textContent="Nie udało się pobrać obrazu z radaru."}}
function show(i){rl.forEach((l,k)=>{if(k===i&&!rmap.hasLayer(l))l.addTo(rmap);l.setOpacity(k===i?.75:0)});$("wframe").value=i;$("wtime").textContent=clock(frames[i].time*1e3)}
function stop(){clearInterval(rt);rt=null;$("wplay").ariaLabel="Odtwórz radar";$("wplay").querySelector("path").setAttribute("d","M6 4l10 6-10 6z")}
$("wplay").onclick=()=>{if(rt)return stop();if(!frames.length)return;rl.forEach(l=>{if(!rmap.hasLayer(l))l.addTo(rmap)});$("wplay").ariaLabel="Zatrzymaj radar";$("wplay").querySelector("path").setAttribute("d","M6 4v12M13 4v12");rt=setInterval(()=>show((+$("wframe").value+1)%frames.length),600)};
$("wframe").oninput=e=>{stop();if(frames.length)show(+e.target.value)};

/* ---------- ustawienia ---------- */
const FIELDS=[["g","Porywy do, km/h",10,120,5],["cold","Odczuwalna od, °C",-30,20,1],["p","Opady do, mm/h",0,5,.1]],COMM=[["hot","Odczuwalna do, °C",20,45,1],["pm","PM2,5 do, µg/m³",10,150,5]];
function fillSettings(c){const T=$("wlim"),h=el("tr"),inp=(k,v,[,t,a,b,s],who)=>{const i=el("input");Object.assign(i,{type:"number",min:a,max:b,step:s,value:v,required:true,name:k});i.setAttribute("aria-label",who+": "+t);return i},td=x=>{const d=el("td");d.append(x);return d};h.append(el("th"),...Object.values(c.act).map(a=>el("th","",a.name)));const H=el("thead"),B=el("tbody");H.append(h);
 for(const f of FIELDS){const r=el("tr");r.append(el("th","",f[1]),...Object.entries(c.act).map(([k,a])=>td(inp(k+"."+f[0],a[f[0]],f,a.name))));B.append(r)}for(const f of COMM){const r=el("tr");r.append(el("th","",f[1]),td(inp("common."+f[0],c.common[f[0]],f,"Wszystkie")));r.append(el("td","","dla wszystkich"));r.lastChild.colSpan=2;B.append(r)}T.replaceChildren(H,B)}
function openSettings(){$("werr").hidden=true;fillSettings(cfg);$("wdlg").showModal()}
$("wset").onclick=openSettings;$("wcancel").onclick=()=>$("wdlg").close();$("wreset").onclick=()=>fillSettings(DEF());
$("wform").onsubmit=e=>{for(const i of $("wlim").querySelectorAll("input")){const[a,b]=i.name.split(".");(a==="common"?cfg.common:cfg.act[a])[b]=+i.value}
 try{localStorage.setItem("wroclaw",JSON.stringify(cfg))}catch(x){e.preventDefault();$("werr").textContent="Przeglądarka nie pozwala zapisać ustawień. Zadziałają do zamknięcia karty.";$("werr").hidden=false}draw()};

/* ---------- wybór miejsca ---------- */
let lmap=null,lmark=null,picked=null,askNo=0,findT=null,found=[];
const go=p=>{scrollTo(0,0);$("wloc").close();if(km(p,HOME)<.5&&p.name===HOME.name)return isHome||(location.href="wroclaw.html");location.hash=placeHash(p)}; // zmiana adresu przeładowuje stronę, a Wstecz wraca do poprzedniego miejsca
addEventListener("hashchange",()=>location.reload());
$("wname").textContent=PLACE.name;$("whome").hidden=isHome;document.title=`${PLACE.name} – Ponad chmurami`;$("wele").textContent=isHome?"":[ok(PLACE.ele)?`${Math.round(PLACE.ele)} m n.p.m.`:"",TZ!==HOME.tz&&off!==offPL?"godziny według czasu miejscowego":""].filter(Boolean).join(", ");
function mark(lat,lon){lmark?lmark.setLatLng([lat,lon]):lmark=L.circleMarker([lat,lon],{radius:8,color:"#17332c",weight:3,fillColor:"#f2a600",fillOpacity:1,interactive:false}).addTo(lmap)}
function choose(p,t){picked=p;$("wsel").textContent=t;$("wgo").hidden=!p}
$("wpick").onclick=()=>{$("wloc").showModal();$("wq").value="";$("wres").replaceChildren();$("wqs").textContent="";found=[];choose(null,"Nic nie zaznaczono.");$("wq").focus();if(!window.L)return;
 if(!lmap){lmap=L.map("wlmap",{minZoom:3,maxZoom:15});lmap.attributionControl.setPrefix(false);L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",{className:"gray",maxZoom:17,attribution:"© OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)"}).addTo(lmap);lmap.on("click",e=>pickPoint(e.latlng.lat,e.latlng.lng))}
 lmap.invalidateSize();lmap.setView([PLACE.lat,PLACE.lon],9);mark(PLACE.lat,PLACE.lon)};
async function pickPoint(lat,lon){const no=++askNo;mark(lat,lon);clearTimeout(findT);found=[];$("wres").replaceChildren();$("wqs").textContent="";choose(null,"Sprawdzam to miejsce…");try{const p=await describePoint(lat,lon);if(no===askNo)choose(p,`${p.name}${ok(p.ele)?`, ${Math.round(p.ele)} m n.p.m.`:""}`)}catch(e){if(no===askNo)choose(null,"Nie udało się sprawdzić tego miejsca. Kliknij jeszcze raz.")}}
$("wgo").onclick=()=>picked&&go(picked);$("wlocx").onclick=()=>$("wloc").close();
async function find(){const q=$("wq").value.trim(),no=++askNo,R=$("wres");clearTimeout(findT);if(q.length<2){found=[];R.replaceChildren();$("wqs").textContent="";return}
 $("wqs").textContent="Szukam…";let l;try{l=await findPlaces(q)}catch(e){if(no===askNo){found=[];R.replaceChildren();$("wqs").textContent="Wyszukiwarka nie odpowiada. Wybierz miejsce na mapie."}return}
 if(no!==askNo)return;found=l;$("wqs").textContent=l.length?"":`Nie znalazłem „${q}”. Sprawdź pisownię albo wybierz miejsce na mapie.`;
 R.replaceChildren(...l.map(p=>{const i=el("li"),b=el("button");b.type="button";b.append(el("b","",p.name),el("span","",[p.info,ok(p.ele)?Math.round(p.ele)+" m":""].filter(Boolean).join(", ")));b.onclick=()=>go(p);i.append(b);return i}))}
$("wq").oninput=()=>{clearTimeout(findT);found=[];askNo++;findT=setTimeout(find,350)};
$("wfind").onsubmit=async e=>{e.preventDefault();if(!found.length)await find();if(found.length===1)go(found[0]);else $("wres").querySelector("button")?.focus()}; // przy kilku wynikach Enter przechodzi na listę, bo nazwy się powtarzają

/* ---------- całość i odświeżanie ---------- */
const safe=f=>{try{f()}catch(e){console.error(e)}}; // błąd jednej części nie może zabrać reszty strony
function draw(){if(F)X=hourly(F,S);safe(drawAnswer);safe(drawWarn);safe(drawNow);if(F){safe(drawDays);safe(drawOut);safe(drawCharts);safe(drawSum);safe(drawHour)}safe(drawSpots);safe(drawAir);safe(drawScore);
 const miss=F&&isHome?MK.filter(m=>!F[m]):[];$("wgap").hidden=!(failed&&F||miss.length);$("wgap").textContent=failed&&F?"Nie udało się odświeżyć prognozy. Widzisz poprzednią.":miss.length?`Brakuje modeli: ${miss.map(m=>MODELS[m].name).join(", ")}.`:"";$("wstamp").textContent=busy?"Odświeżam…":at?`Prognoza pobrana ${clock(at)}`:"";$("wref").classList.toggle("busy",busy)}
let lastF=0,lastN=0,lastS=0,lastX=0,again;
async function load(force){if(busy)return;const age=(t,m)=>force||Date.now()-t>m*6e4,jobs=[];clearTimeout(again);
 if(age(lastF,60)){busy=true;jobs.push(loadForecast(force).then(r=>{F=r.m;at=r.at;lastF=Date.now();failed=false;if(r.old)again=setTimeout(()=>{lastF=0;load()},9e3)},e=>{failed=true;console.warn(e);again=setTimeout(load,65e3)}).finally(()=>{busy=false;draw()}));jobs.push(loadAir(force).then(a=>AIR=a,()=>AIR??=false).then(draw))}
 if(age(lastN,10)){lastN=Date.now();jobs.push(loadNow(force).then(n=>{NOW=n;draw()}))}
 if(age(lastX,360)){lastX=Date.now();jobs.push(loadScore(false).then(s=>{S=s;if(!s)scoreState="none";draw()},e=>{console.warn(e);lastX=0;scoreState="error";draw()}))}
 if(radarAt&&age(radarAt,10))jobs.push(loadRadar(force));draw();await Promise.all(jobs);
 if(age(lastS,60)){lastS=Date.now();findSpots().then(l=>l.length?loadSpots(l,force):null).then(s=>{SPOT=s;draw()},e=>{console.warn(e);lastS=0;SPOT||=false;draw()})}}
$("whour").oninput=e=>setHour(+e.target.value);$("wref").onclick=()=>load(true);
let rz,rw=innerWidth;addEventListener("resize",()=>{if(innerWidth===rw)return;rw=innerWidth;clearTimeout(rz);rz=setTimeout(draw,150)});
const tick=()=>{if(document.hidden)return;if(isoDay(new Date())!==today)return location.reload();load()};document.addEventListener("visibilitychange",tick);setInterval(tick,3e5);
new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();loadRadar()}},{rootMargin:"300px"}).observe($("wmap"));
document.fonts?.ready.then(()=>F&&draw());load();
