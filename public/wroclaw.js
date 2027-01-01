"use strict";
/* Wrocław albo miejsce wybrane doraźnie: rysowanie strony. Dane i obliczenia są w wro-dane.js. */
const $=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e},svg=(w,h,s)=>`<svg viewBox="0 0 ${w} ${h}" height="${h}" aria-hidden="true">${s}</svg>`;
const dec=(v,n=1)=>{const s=v.toFixed(n);return(+s?s:s.replace("-","")).replace("-","−").replace(".",",")},deg=(v,n=1)=>ok(v)?dec(v,n)+"°C":"brak",unit=(v,u,n=0)=>ok(v)?`${dec(v,n)}${u==="%"?"":" "}${u}`:"brak";
const COMPASS=["płn.","płn.-wsch.","wsch.","płd.-wsch.","płd.","płd.-zach.","zach.","płn.-zach."],compass=d=>COMPASS[Math.round(d/45)%8],cap=s=>s[0].toUpperCase()+s.slice(1);
const fmt=(d,o)=>new Intl.DateTimeFormat("pl",{timeZone:TZ,...o}).format(new Date(t0+(d*24+12)*36e5)),dateNum=d=>fmt(d,{day:"numeric",month:"numeric"}),dayWord=d=>["Dziś","Jutro"][d]||cap(fmt(d,{weekday:"long"}));
const clock=t=>new Date(t).toLocaleTimeString("pl",{timeZone:TZ,hour:"2-digit",minute:"2-digit"}),hh=h=>`${h%24}:00`,till=h=>`${h%24||24}:00`,range=(lo,hi,n=1)=>dec(lo,n)===dec(hi,n)?dec(lo,n):`${dec(lo,n)} do ${dec(hi,n)}`;
const KC=["#3f9e78","#f3c74f","#a63a2c"],KT=["dobrze","na granicy","poza limitem"],KS=["","!","×"];

let SPOTS=isHome?HOMESPOTS:null,F=null,at=0,S=null,X=[],NOW=null,AIR=null,SPOT=null,SEC=null,MET=null,scoreState="wait",day=hourNow()<17?0:1,busy=false,failed=false;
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
const TI={1:"M5 15 15 5M7.500 5H15v7.500",[-1]:"M5 5l10 10M15 7.500V15H7.500",0:"M3 10h14M11.500 4.500 17 10l-5.500 5.500"};
function trendEl(k,a,b){const r=trendOf(k,a,b);if(!r)return null;const[,n,u]=TREND[k],e=el("span","tr"+(r.dir?"":" eq"));e.innerHTML=`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${TI[r.dir]}"/></svg>`;e.append(r.dir?`${r.dir>0?"wzrośnie":"spadnie"} o ${dec(r.by,n)}${u}`:"bez zmian");return e}
const tile=(t,v,s,tr)=>{const d=el("div"),x=el("dd","",v);if(tr)x.append(tr);if(s)x.append(el("small","",s));d.append(el("dt","",t),x);return d};
function drawNow(){const B=$("wnow"),h=hourNow(),o=X[h]||{},s=NOW?.st||{},m=(x,f)=>x?f(x.v):null,src=(x,t="")=>(x?`${t?t+", ":""}pomiar ${clock(x.at)}`:"z prognozy"),dust=NOW?.dust.find(d=>d.pm25),p=dust?.pm25;
 const t=s.t?.v??o.t,gust=s.g&&s.gmax?(s.g.v>s.gmax.v?s.g:s.gmax):s.g||s.gmax,wv=s.w?s.w.v*3.6:o.w;
 const hum=s.hum?.v??o.hum,dew=ok(t)&&ok(hum)?dewPoint(t,hum):null,c=NOW?.next?.c??o.c;
 const e=ok(hum)&&ok(t)?hum/100*6.105*Math.exp(17.27*t/(237.7+t)):null,feel=ok(o.a)&&ok(t)?o.a-o.t+t:null;
 const tr=k=>trendEl(k,o[k],X[h+TRENDH]?.[k]);B.replaceChildren(tile("Temperatura",deg(t),`odczuwalna ok. ${deg(feel,0)}, ${src(s.t)}`,tr("t")),tile("Wilgotność",unit(hum,"%"),`punkt rosy ${deg(dew)}, ${src(s.hum)}`,tr("hum")),
  tile("Wiatr",unit(wv,"km/h"),`${gust?`do ${dec(gust.v*3.6,0)} km/h, `:ok(o.g)?`porywy ok. ${dec(o.g,0)}, `:""}${s.wd||ok(o.wd)?compass(s.wd?.v??o.wd)+", ":""}${src(s.w)}`,tr("w")),
  tile("Opad",s.p?unit(s.p.v,"mm",1):unit(o.p,"mm/h",1),s.p?`w 10 minut, ${src(s.p)}`:"z prognozy",tr("p")),tile("Zachmurzenie",unit(c,"%"),"z prognozy",tr("c")),
  tile("Ciśnienie",unit(NOW?.synop?.pr??o.pr,"hPa",NOW?.synop?1:0),NOW?.synop?`pomiar ${clock(NOW.synop.at)}`:"z prognozy",tr("pr")),tile("Pył PM2,5",p?unit(p.v,"µg/m³"):unit(pmAt(h),"µg/m³"),p?`${PMTXT[pmClass("pm25",p.v)]}, ${src(p)}`:"z prognozy",trendEl("pm",pmAt(h),pmAt(h+TRENDH))));$("wtrn").hidden=!o.h&&o.h!==0;
 const N=NOW?.next,q=N&&(N.start==null?`Bez opadów co najmniej do ${clock(N.until)}.`:`${N.snow?"Śnieg":"Deszcz"} ${N.start===0?"pada teraz":`od ok. ${clock(N.start)}`}${N.stop?`, przerwa ok. ${clock(N.stop)}`:""}.`);$("wnext").textContent=q?q+" Według ICON-D2, co 15 minut.":"";
 const L=NOW?.stations;$("wsrc").hidden=!NOW||isHome&&!!L?.length;$("wsrc").textContent=!NOW?"":!L?"Nie udało się pobrać pomiarów IMGW, więc widzisz wartości z prognozy.":L.length?`Pomiary: ${L[0].name}, ${dec(L[0].km,0)} km stąd${ok(L[0].ele)?`, na wysokości ${L[0].ele} m`:""}${s.hum&&!L[0].hum||s.w&&!L[0].w?" (brakujące wartości z kolejnej najbliższej stacji)":""}.${NOW.synop?` Ciśnienie: ${NOW.synop.name}, ${dec(NOW.synop.km,0)} km.`:""}`:`W promieniu ${STKM} km nie ma stacji IMGW na podobnej wysokości, więc widzisz wartości z prognozy.`;const no=F&&!isHome?MK.filter(m=>!F[m]):[];if(no.length&&NOW)$("wsrc").append(` Prognoza z ${MK.length-no.length} modeli, tego miejsca nie obejmuje ${no.map(m=>MODELS[m].name).join(", ")}.`)}

/* ---------- dni ---------- */
const P_={sun:"M16 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M7.5 24.5l2-2M22.5 9.5l2-2",cloud:"M9.5 21a4.5 4.5 0 0 1 .3-9 6.5 6.5 0 0 1 12.3-.6A4.9 4.9 0 0 1 22.500 21z",part:"M11 9.500a4 4 0 0 1 7.300-2M6 8.500 4.500 7M14 3v2M21 5l-1.500 1.500M9.500 24a4.500 4.500 0 0 1 .3-9 6.500 6.500 0 0 1 12.300-.6A4.900 4.900 0 0 1 22.500 24z"},LOW={rain:"M11 24l-1.500 4M17 24l-1.500 4M23 24l-1.500 4",snow:"M10.500 25v3M9 26.500h3M16 25v3M14.500 26.500h3M21.500 25v3M20 26.500h3",storm:"M17 22l-3 4h4l-3 4",fog:"M8 25h16M10 28h12"};
function icon(D){const low=D.storm>=2?"storm":D.rain>=1||D.rainy>D.rn/2?D.snow>=.5&&D.max<4?"snow":"rain":D.fog>=3?"fog":"",k=low?"cloud":D.c<30?"sun":D.c<70?"part":"cloud";return`<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="${P_[k]}"/>${low?`<path d="${LOW[low]}"/>`:""}</svg>`}
function drawDays(){const B=$("wdays");B.replaceChildren();for(let d=0;d<DAYS;d++){const D=daily(F,S,X,d);if(!D)continue;const b=el("button"),n=el("span","n",d<2?dayWord(d):fmt(d,{weekday:"short"}));n.append(el("span",""," "+dateNum(d)));b.innerHTML=icon(D);b.prepend(n);
  const x=el("div"),t=el("div","t",dec(D.max,0)+"° ");t.append(el("span","",dec(D.min,0)+"°"));x.append(t,el("small","",D.rain<.05?"sucho":dec(D.rain)+" mm"));b.append(x);b.setAttribute("aria-pressed",d===day);b.title=`${dayWord(d)} ${dateNum(d)}: od ${deg(D.min)} do ${deg(D.max)}, modele dają najwyżej ${range(D.tlo,D.thi)}°C. Opady ${dec(D.rain)} mm. Modele z całą dobą: ${D.models}.`;
  b.onclick=()=>{day=d;draw()};B.append(b)}}

/* ---------- kiedy wyjść ---------- */
function drawOut(){const B=$("wout"),H=X.slice(day*24,day*24+24),f=firstHour(day);B.replaceChildren();
 for(const k in cfg.act){const L=cfg.act[k],r=H.map(o=>o&&{h:o.h,...rate(o,L,cfg.common,pmAt(o.h))}),b=bestTime(r.filter(o=>o&&o.h%24>=f)),d=el("div","act"),s=el("div","strip");
  const main=()=>{const c={};r.filter(o=>o&&o.h%24>=Math.max(6,f)&&o.h%24<22&&o.k).forEach(o=>o.why.slice(0,1).forEach(w=>c[w]=(c[w]||0)+1));return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]).join(", ")};
  const t=b.k==null?"na dziś już po wszystkim":b.k===2?`raczej nie (${main()})`:`${b.k?"na granicy":"dobrze"} ${b.all?day?"cały dzień":"do wieczora":`${hh(b.from)}–${till(b.to)}`}${b.k||!b.all?main()?`, poza tym: ${main()}`:"":""}`;
  d.append(el("b","",L.name),el("span","",t),s);H.forEach((o,i)=>{const q=r[i],c=el("i",q?"k"+q.k+(i<f?" past":""):"",q?KS[q.k]:"");if(q){c.style.background=KC[q.k];c.title=`${L.name}, ${i}:00: ${KT[q.k]}${q.why.length?" ("+q.why.join(", ")+")":""}`}s.append(c)});B.append(d)}
 const ax=el("small","sax");for(const h of[0,6,12,18,24])ax.append(el("span","",`${h}:00`));B.append(ax);const p=el("p","wkey");KT.forEach((t,i)=>{const k=el("span","key"),c=el("i","",KS[i]);c.style.background=KC[i];if(i===2)c.style.color="#fff";k.append(c,t);p.append(k)});p.append("Liczą się porywy, odczuwalna, opady, burze i pył. ");const l=el("button","lnk","Zmień limity");l.onclick=openSettings;p.append(l);B.append(p)}

/* ---------- godzina po godzinie: własny zakres, niezależny od kafelków dni ---------- */
const TH=DAYS*24,PAD=14,OH=40; // pasek tygodnia: margines na uchwyty i wysokość krzywej
let from=hourNow(),to=from+24,live=true,cur=from; // live: zakres „od teraz” przesuwa się razem z zegarem
const setRange=(a,b,l=false)=>{[from,to]=fitRange(a,b);live=l;drawHours()};
const dayShort=d=>`${fmt(d,{weekday:"short"}).replace(".","")}. ${dateNum(d)}`.replace(/^(niedz|pon|pt|wt|śr|czw|sob)\. /,"$1. "),point=(h,end)=>{const e=end&&h%24===0;return`${dayShort(Math.floor((e?h-1:h)/24))}, ${e?24:h%24}:00`};
const rangeText=()=>from%24||to%24?`${point(from)} – ${point(to,true)}`:to-from===24?dayShort(from/24):`${dayShort(from/24)} – ${dayShort(to/24-1)}`;
let OW=0;const ox=h=>PAD+h/TH*(OW-2*PAD),oh=x=>(x-PAD)/(OW-2*PAD)*TH;
function drawOver(){const S=$("wover"),T=X.filter(Boolean).map(o=>o.t),key=S.contains(document.activeElement)?document.activeElement.dataset.k:null;OW=Math.max(280,S.parentNode.clientWidth);S.setAttribute("viewBox",`0 0 ${OW} 62`);if(!T.length)return;
 const s=tempScale(Math.min(...T),Math.max(...T),Math.min(...T)),y=v=>3+(s.hi-v)/(s.hi-s.lo)*(OH-4);let c="",on=false,d="";X.forEach((o,h)=>{if(o){c+=(on?"L":"M")+ox(h+.5).toFixed(1)+" "+y(o.t).toFixed(1);on=true}else on=false});
 for(let i=0;i<DAYS;i++)d+=`<g class="od"><rect x="${ox(i*24)}" y="${OH}" width="${ox(24)-ox(0)}" height="${62-OH}" fill="transparent" data-d="${i}"><title>Pokaż cały dzień</title></rect><text x="${ox(i*24+12)}" y="56" text-anchor="middle">${OW>620?dayShort(i):fmt(i,{weekday:"short"})}</text></g>`+(i?`<line x1="${ox(i*24)}" x2="${ox(i*24)}" y1="0" y2="62" stroke="#c2cfcb"/>`:"");
 const hd=(k,n)=>`<g data-k="${k}" tabindex="0" role="slider" aria-label="${n}" aria-valuemin="0" aria-valuemax="${TH}"><rect class="hit" y="0" width="22" height="${OH}" fill="transparent"/><rect class="grip" y="9" width="7" height="${OH-18}" rx="3" fill="#1f6fb5"/></g>`;
 S.innerHTML=`<rect x="${PAD}" width="${OW-2*PAD}" height="${OH}" fill="#f1f5f4"/>${s.zero?`<rect x="${PAD}" y="${y(0)}" width="${OW-2*PAD}" height="${OH-y(0)}" fill="${COLD}"/>`:""}<path d="${c}" fill="none" stroke="#a85400" stroke-width="1.6"/><rect x="${PAD}" width="${ox(hourNow())-PAD}" height="${OH}" fill="#fff" opacity=".6"/>${d}<rect class="win" data-k="m" tabindex="0" role="slider" aria-label="Przesuń zakres" aria-valuemin="0" aria-valuemax="${TH}" y=".8" height="${OH-1.6}"/>${hd("l","Początek zakresu")}${hd("r","Koniec zakresu")}`;
 if(key)S.querySelector(`[data-k=${key}]`).focus()}
function placeWindow(){const S=$("wover"),w=S.querySelector(".win");if(!w)return;w.setAttribute("x",ox(from));w.setAttribute("width",ox(to)-ox(from));
 for(const[k,h,a]of[["l",from,-17],["r",to,-5]]){const g=S.querySelector(`[data-k=${k}]`);g.querySelector(".hit").setAttribute("x",ox(h)+a);g.querySelector(".grip").setAttribute("x",ox(h)-3.5);g.setAttribute("aria-valuenow",h);g.setAttribute("aria-valuetext",point(h,k==="r"))}
 w.setAttribute("aria-valuenow",from);w.setAttribute("aria-valuetext",rangeText());$("wrange").textContent=rangeText();document.querySelectorAll("#wctl [data-n]").forEach(b=>b.setAttribute("aria-pressed",to-from===+b.dataset.n&&(live||+b.dataset.n===TH)));$("wprev").disabled=from===0;$("wnxt").disabled=to===TH}
const dragTo=(k,a,b)=>k==="m"?setRange(a,b):k==="l"?setRange(clamp(Math.round(a),0,to-MINR),to):setRange(from,clamp(Math.round(b),from+MINR,TH));
{const S=$("wover"),at=e=>{const r=S.getBoundingClientRect();return oh((e.clientX-r.left)/r.width*OW)};let g=null,moved=false,wait=0;
 S.onpointerdown=e=>{moved=false;const k=e.target.closest("[data-k]")?.dataset.k;if(!k||e.button)return;g={k,h:at(e),from,to};S.setPointerCapture(e.pointerId)};
 S.onpointermove=e=>{if(!g)return;const d=at(e)-g.h;if(Math.abs(d)>.5)moved=true;if(!moved||wait)return;wait=requestAnimationFrame(()=>{wait=0;if(g)dragTo(g.k,g.from+d,g.to+d)})};
 S.onpointerup=S.onpointercancel=e=>{if(g&&moved&&e.type==="pointerup"){const d=at(e)-g.h;dragTo(g.k,g.from+d,g.to+d)}g=null};
 S.onclick=e=>{if(moved||e.target.closest("[data-k]"))return;const d=e.target.dataset.d;if(d!=null)return setRange(d*24,d*24+24);const n=to-from,a=at(e)-n/2;setRange(a,a+n)};
 S.onkeydown=e=>{const s={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key],k=e.target.closest("[data-k]")?.dataset.k;if(!s||!k)return;e.preventDefault();const q=k==="m"?s*3:s;dragTo(k,from+q,to+q)}}
$("wctl").onclick=e=>{const b=e.target.closest("button");if(!b)return;const n=+b.dataset.n;if(n===TH)return setRange(0,TH);if(n)return setRange(hourNow(),hourNow()+n,true);const s=Math.min(24,to-from)*(b.id==="wnxt"?1:-1);setRange(from+s,to+s)};

/* ---------- wykresy ---------- */
const PL=42,PR=42,TOP=18,COLD="#cfe4f7",NIGHT="#f1f2f0";let CW=0;const bw=()=>(CW-PL-PR)/(to-from),xx=i=>PL+(i+.5)*bw(),hx=h=>PL+(clamp(h,from,to)-from)*bw();
const nice=(lo,hi,n=3)=>{const s=(hi-lo)/n||1,p=10**Math.floor(Math.log10(s)),q=[1,2,5,10].find(m=>m*p>=s)*p;return ticks(lo,hi,q)};
function nights(y,h){let s="";for(let d=Math.floor(from/24);d*24<to;d++){const{rise,set}=riseSet(CITY.lat,CITY.lon,d);if(!ok(rise)||!ok(set))continue;for(const[a,b]of[[d*24,rise],[set,d*24+24]])if(hx(b)>hx(a))s+=`<rect x="${hx(a)}" y="${y}" width="${hx(b)-hx(a)}" height="${h}" fill="${NIGHT}"/>`}return s}
function hours(top,bot){const st=hourStep(bw());let s="";for(let h=Math.ceil(from/st)*st;h<=to;h+=st){const m=h%24===0;s+=`<line x1="${hx(h)}" x2="${hx(h)}" y1="${m?2:top}" y2="${bot}" stroke="${m?"#8fa39c":"#d3ddda"}"/>`;s+=`<text x="${hx(h)}" y="${bot+14}" text-anchor="middle">${h%24}:00</text>`}
 for(let d=Math.floor(from/24);d*24<to;d++){const a=hx(d*24),w=hx(d*24+24)-a;if(w>72)s+=`<text class="dn" x="${a+5}" y="12">${dayShort(d)}</text>`;else if(w>34)s+=`<text class="dn" x="${a+4}" y="12">${fmt(d,{weekday:"short"})}</text>`}return s}
const cursor=(top,bot)=>`<line class="cur" y1="${top}" y2="${bot}" stroke="#17332c" stroke-width="1.5"/>`;
function plot(H,lo,hi,body,{n=4,f=v=>dec(v,0),grid,zero,right}={}){const bot=H-18,y=v=>bot-(v-lo)/(hi-lo)*(bot-TOP),G=grid||nice(lo,hi,n);
 const g=G.map(v=>zero&&v===0?"":`<line x1="${PL}" x2="${CW-PR}" y1="${y(v)}" y2="${y(v)}" stroke="#d3ddda"/>`+(zero&&Math.abs(y(v)-y(0))<12||G.length>9&&Math.round(v/(G[1]-G[0]))%2?"":`<text x="${PL-6}" y="${y(v)+4}" text-anchor="end">${f(v)}</text>`+(right?"":`<text x="${CW-PR+6}" y="${y(v)+4}">${f(v)}</text>`))).join("")+(right||"");
 const cold=zero?`<rect x="${PL}" y="${y(0)}" width="${CW-PL-PR}" height="${bot-y(0)}" fill="${COLD}" opacity=".85"/>`:"",line0=zero?`<line x1="${PL}" x2="${CW-PR}" y1="${y(0)}" y2="${y(0)}" stroke="#1f6fb5" stroke-width="2.2"/><text class="z0" x="${PL-6}" y="${y(0)+4}" text-anchor="end">0°</text><text class="z0" x="${CW-PR+6}" y="${y(0)+4}">0°</text>`:"";
 return svg(CW,H,nights(TOP,bot-TOP)+cold+g+hours(TOP,bot)+line0+body(y,TOP,bot)+cursor(TOP,bot))}
const line=(H,k,y)=>{let s="",on=false;H.forEach((o,i)=>{if(o&&ok(o[k])){s+=(on?"L":"M")+xx(i).toFixed(1)+" "+y(o[k]).toFixed(1);on=true}else on=false});return s};
const band=(H,a,b,y)=>{const q=H.map((o,i)=>o&&ok(o[a])&&ok(o[b])?i:-1).filter(i=>i>=0);return q.length?`M${q.map(i=>xx(i).toFixed(1)+" "+y(H[i][b]).toFixed(1)).join("L")}L${q.reverse().map(i=>xx(i).toFixed(1)+" "+y(H[i][a]).toFixed(1)).join("L")}Z`:""};
const ext=(H,...k)=>{const v=H.filter(Boolean).flatMap(o=>k.map(q=>o[q])).filter(ok);return[Math.min(...v),Math.max(...v)]},col=(H,f)=>H.map((o,i)=>o?f(o,i):"").join("");
// Wygląd serii jest w jednym miejscu, żeby symbol w legendzie był zawsze taki sam jak na wykresie
const LN={t:["#a85400"],a:["#55657a",'stroke-dasharray="7 5"'],dew:["#23746f",'stroke-dasharray="0 5.500" stroke-width="2.800"'],hum:["#23746f"],w:["#36205f"],pr:["#51645e"]},FL={mod:["#f2a600",.28],hmod:["#23746f",.18],p:["#3577ab",1],g:["#cdc4e3",1]},CP={phi:"#184a86",ghi:"#8b7bb8"};
const stroke=(d,k)=>`<path d="${d}" fill="none" stroke="${LN[k][0]}" ${/width/.test(LN[k][1])?"":'stroke-width="2.200"'} stroke-linejoin="round" stroke-linecap="round" ${LN[k][1]||""}/>`,fill=k=>`fill="${FL[k][0]}" opacity="${FL[k][1]}"`;
const bar=(i,y,h,k)=>`<rect x="${xx(i)-bw()*.36}" y="${y}" width="${bw()*.72}" height="${Math.max(0,h)}" rx="${Math.min(1.5,bw()/5)}" ${fill(k)}/>`,capAt=(i,y,k)=>`<line x1="${xx(i)-bw()*.4}" x2="${xx(i)+bw()*.4}" y1="${y}" y2="${y}" stroke="${CP[k]}" stroke-width="1.800"/>`;
const arrow=(x,y,d)=>`<path transform="translate(${x} ${y}) rotate(${Math.round(d)})" d="M0-5V5M-3 2 0 5 3 2" fill="none" stroke="#36205f" stroke-width="1.300"/>`;
const sw=s=>`<svg class="lgs" viewBox="0 0 28 14" width="28" height="14" aria-hidden="true">${s}</svg>`,swLine=k=>sw(stroke("M2 7H26",k)),swFill=k=>sw(`<rect x="2" y="1" width="24" height="12" ${fill(k)}/>`),swBar=k=>sw(`<rect x="9" y="1" width="10" height="13" rx="1.500" ${fill(k)}/>`),swCap=k=>sw(`<line x1="7" x2="21" y1="7" y2="7" stroke="${CP[k]}" stroke-width="1.800"/>`),swBox=c=>sw(`<rect x="2" y="1" width="24" height="12" fill="${c}"/>`);
const wetName=o=>o.sn>=.05&&o.t<2?"śnieg":"opady";
const cloudCol=v=>{const f=v/100,m=(a,b)=>Math.round(a+(b-a)*f);return`rgb(${m(226,85)},${m(238,101)},${m(247,122)})`};
/* Przekrój: niebo i chmury rysuje canvas, a osie i kursor leżą nad nim w SVG */
const SKYH=168,CB=[[10,[255,255,255]],[25,[221,225,229]],[45,[182,189,196]],[65,[138,146,155]],[85,[92,101,112]]],DAYSKY="#bcd9ef",NIGHTSKY="#7f97ae",GROUND="#8a7a63";
const layerText=p=>layers(p,50,PLACE.ele??0).map(([a,b])=>`${dec(a/1e3)}–${dec(b/1e3)} km`).join(", ")||"brak";
function skyPlot(H){const bot=TOP+SKYH,y=z=>bot-uOfZ(z)*SKYH,b2=bot+22;return`<div class="sky"><canvas style="left:${PL/CW*100}%;width:${(CW-PL-PR)/CW*100}%;top:${TOP}px;height:${SKYH}px"></canvas>`+svg(CW,b2+18,KMS.map(k=>`<line x1="${PL}" x2="${CW-PR}" y1="${y(k*1e3)}" y2="${y(k*1e3)}" stroke="#17332c" opacity=".16"/><text x="${PL-6}" y="${y(k*1e3)+4}" text-anchor="end">${dec(k,k%1?1:0)}</text><text x="${CW-PR+6}" y="${y(k*1e3)+4}">${dec(k,k%1?1:0)}${k===12?" km":""}</text>`).join("")+`<text x="${PL-6}" y="${b2-4}" text-anchor="end">razem</text>`+col(H,(o,i)=>`<rect x="${xx(i)-bw()/2}" y="${bot+6}" width="${bw()+.3}" height="14" fill="${ok(o.c)?cloudCol(o.c):"none"}"/>`)+hours(b2,b2)+cursor(TOP,b2))+"</div>"}
function paintSky(cv){if(!cv)return;const w=Math.round((CW-PL-PR)*2),h=SKYH*2,g=cv.getContext("2d"),px=t=>(t-from)/(to-from)*w;cv.width=w;cv.height=h;g.fillStyle=DAYSKY;g.fillRect(0,0,w,h);g.fillStyle=NIGHTSKY;
 for(let d=Math.floor(from/24);d*24<to;d++){const{rise,set}=riseSet(CITY.lat,CITY.lon,d);if(ok(rise)&&ok(set))for(const[a,b]of[[d*24,rise],[set,d*24+24]])g.fillRect(px(a),0,px(b)-px(a),h)}
 const I=g.getImageData(0,0,w,h),D=I.data;for(let x=0;x<w;x++){const t=clamp(from+(x+.5)/w*(to-from)-.5,0,TH-1),i=Math.floor(t),f=t-i,A=SEC.p[i]||SEC.p[i+1],B=SEC.p[i+1]||A;if(!A)continue;
  for(let y=0;y<h;y++){const r=(1-(y+.5)/h)*ROWS,j=Math.min(ROWS-1,Math.floor(r)),q=r-j,a=A[j]+(A[j+1]-A[j])*q,v=a+(B[j]+(B[j+1]-B[j])*q-a)*f;if(v<CB[0][0])continue;let k=CB.length-1;while(v<CB[k][0])k--;const c=CB[k][1],o=(y*w+x)*4;D[o]=c[0];D[o+1]=c[1];D[o+2]=c[2]}}
 g.putImageData(I,0,0);const e=uOfZ(PLACE.ele??0)*h;if(e>0){g.fillStyle=GROUND;g.fillRect(0,h-e,w,e)}}
const tempOf=H=>{const[a,b]=ext(H,"tlo","thi","t","a","dew");return tempScale(a,b,ext(H,"tlo","t","a")[0])};
// Nazwa, wykres i legenda: [opis, wartość, symbol]
const PANELS=[
 ["Temperatura",H=>{const s=tempOf(H);return plot(250,s.lo,s.hi,y=>`<path d="${band(H,"tlo","thi",y)}" ${fill("mod")}/>`+stroke(line(H,"dew",y),"dew")+stroke(line(H,"a",y),"a")+stroke(line(H,"t",y),"t"),{f:v=>dec(v,0)+"°",grid:ticks(s.lo,s.hi,s.step),zero:s.zero})},
  o=>[["temperatura",deg(o.t),swLine("t")],["odczuwalna",deg(o.a),swLine("a")],["punkt rosy",deg(o.dew),swLine("dew")],["rozrzut modeli",range(o.tlo,o.thi)+"°C",swFill("mod")],...(tempOf(X.slice(from,to)).zero?[["poniżej zera","",sw(`<rect x="2" y="2" width="24" height="11" fill="${COLD}"/><line x1="2" x2="26" y1="2" y2="2" stroke="#1f6fb5" stroke-width="2.200"/>`)]]:[]),["noc","",swBox("#e3e5e1")]]],
 ["Opady",H=>{const b=Math.max(1,ext(H,"phi")[1]*1.1);return plot(140,0,b,(y,t,z)=>col(H,(o,i)=>ok(o.p)?bar(i,y(o.p),z-y(o.p),"p")+(o.phi>=.1?capAt(i,y(o.phi),"phi"):""):"")+stroke(line(H,"hum",v=>z-v/100*(z-t)),"hum"),{n:5,f:v=>dec(v,v%1?1:0),right:[0,25,50,75,100].map(v=>`<text class="rh" x="${CW-PR+6}" y="${122-v/100*(122-TOP)+4}">${v}%</text>`).join("")})},
  o=>[["średnia modeli",unit(o.p,"mm",2),swBar("p")],["najwyższy model",unit(o.phi,"mm",1),swCap("phi")],["wilgotność względna",unit(o.hum,"%"),swLine("hum")],["",`${o.wet} z ${o.n} modeli widzi ${wetName(o)}`],["szansa",unit(o.pp,"%")],...(o.sn>=.05?[["śnieg",unit(o.sn,"cm",1)]]:[]),...(o.storm?[["burza w modelach",String(o.storm)]]:[])]],
 ["Zachmurzenie",H=>{if(SEC)return skyPlot(H);const R=[["ch","wys."],["cm","śred."],["cl","nis."],["c","razem"]],gap=bw()>6?1:0,yr=r=>TOP+r*19+(r===3?4:0),bot=yr(3)+18;return svg(CW,bot+18,R.map(([k,n],r)=>`<text x="${PL-6}" y="${yr(r)+13}" text-anchor="end">${n}</text>`+col(H,(o,i)=>`<rect x="${xx(i)-bw()/2+gap/2}" y="${yr(r)}" width="${bw()-gap+(gap?0:.3)}" height="17" fill="${ok(o[k])?cloudCol(o[k]):"none"}"/>`)).join("")+hours(bot,bot+2)+cursor(TOP,bot))},
  o=>SEC?[["razem, średnia modeli",unit(o.c,"%"),ok(o.c)?swBox(cloudCol(o.c)):""],["warstwy od 50%",layerText(SEC.p[o.h])],[`model ${SEC.name}, od`,CB.map(b=>b[0]).join(", ")+"%",`<svg class="lgs" viewBox="0 0 80 14" width="80" height="14" aria-hidden="true">${CB.map((b,i)=>`<rect x="${i*16}" y="1" width="16" height="12" fill="rgb(${b[1]})" stroke="#8fa39c" stroke-width=".6"/>`).join("")}</svg>`],["słońce w tej godzinie",unit(o.sun,"min")]]:[["razem",unit(o.c,"%"),ok(o.c)?swBox(cloudCol(o.c)):""],["wysokie",unit(o.ch,"%"),ok(o.ch)?swBox(cloudCol(o.ch)):""],["średnie",unit(o.cm,"%"),ok(o.cm)?swBox(cloudCol(o.cm)):""],["niskie",unit(o.cl,"%"),ok(o.cl)?swBox(cloudCol(o.cl)):""],["słońce w tej godzinie",unit(o.sun,"min")]],d=>SEC&&paintSky(d.querySelector("canvas"))],
 ["Wilgotność",H=>{const a=Math.min(40,Math.floor((ext(H,"hlo")[0]-3)/10)*10);return plot(140,a,100,y=>`<path d="${band(H,"hlo","hhi",y)}" ${fill("hmod")}/>`+stroke(line(H,"hum",y),"hum"),{n:8,f:v=>dec(v,0)+"%"})},
  o=>[["wilgotność",unit(o.hum,"%"),swLine("hum")],["rozrzut modeli",ok(o.hlo)?range(o.hlo,o.hhi,0)+"%":"brak",swFill("hmod")],["widzialność",ok(o.vis)?(o.vis>=1e4?"ponad 10 km":unit(o.vis/1e3,"km",1)):"brak"],...(o.fog?[["mgła w modelach",String(o.fog)]]:[])]],
 ["Wiatr",H=>{const b=Math.max(30,ext(H,"ghi")[1]*1.05),e=Math.ceil(15/bw());return plot(170,0,b,(y,t,z)=>col(H,(o,i)=>ok(o.g)?bar(i,y(o.g),z-y(o.g),"g")+capAt(i,y(o.ghi),"ghi"):"")+stroke(line(H,"w",y),"w")+col(H,(o,i)=>ok(o.wd)&&i%e===0?arrow(xx(i),z-9,o.wd):""),{n:8})},
  o=>[["średni",unit(o.w,"km/h"),swLine("w")],["porywy",unit(o.g,"km/h"),swBar("g")],["najwyższy model",unit(o.ghi,"km/h"),swCap("ghi")],["wieje z kierunku",ok(o.wd)?compass(o.wd):"brak",ok(o.wd)?sw(arrow(14,7,o.wd)):""]]],
 ["Ciśnienie",H=>{let[a,b]=ext(H,"pr");const m=(a+b)/2;if(b-a<8){a=m-4;b=m+4}return plot(130,a-1,b+1,y=>stroke(line(H,"pr",y),"pr"),{n:5})},o=>[["ciśnienie",unit(o.pr,"hPa"),swLine("pr")],["indeks UV",ok(o.uv)?dec(o.uv,0):"brak"]]]];
const COLS=[["Godz.",o=>(to-from>24?dayShort(Math.floor(o.h/24)).split(" ")[0]+" ":"")+hh(o.h)],["Temp. °C",o=>dec(o.t)],["Odcz. °C",o=>dec(o.a)],["Wilg. %",o=>f0(o.hum)],["P. rosy °C",o=>f1(o.dew)],["Opad mm",o=>ok(o.p)?dec(o.p,2):"–"],["Szansa %",o=>f0(o.pp)],["Śnieg cm",o=>f1(o.sn)],["Chmury %",o=>f0(o.c)],["Niskie %",o=>f0(o.cl)],["Średnie %",o=>f0(o.cm)],["Wysokie %",o=>f0(o.ch)],["Słońce min",o=>f0(o.sun)],["Wiatr km/h",o=>f0(o.w)],["Porywy km/h",o=>f0(o.g)],["Kierunek",o=>ok(o.wd)?compass(o.wd):"–"],["Ciśn. hPa",o=>f0(o.pr)],["Widz. km",o=>ok(o.vis)?o.vis>=1e4?">10":dec(o.vis/1e3):"–"],["UV",o=>f0(o.uv)],["PM2,5",o=>f0(pmAt(o.h))]];
const f0=v=>ok(v)?dec(v,0):"–",f1=v=>ok(v)?dec(v):"–";
function drawTable(){if(!$("wtab").open)return;const T=$("wtable"),th=el("thead"),tr=el("tr"),tb=el("tbody");COLS.forEach(c=>{const t=el("th","",c[0]);t.scope="col";tr.append(t)});th.append(tr);
 X.slice(from,to).filter(Boolean).forEach(o=>{const r=el("tr",o.h%24===0?"mid":"");r.dataset.h=o.h;COLS.forEach((c,i)=>{const t=el(i?"td":"th","",c[1](o));if(!i)t.scope="row";r.append(t)});tb.append(r)});T.replaceChildren(th,tb);markRow()}
const markRow=()=>document.querySelectorAll("#wtable tbody tr").forEach(r=>r.classList.toggle("on",+r.dataset.h===cur));
function drawHours(){const B=$("wcharts"),n=hourNow();if(live&&from!==n)[from,to]=fitRange(n,n+to-from);const H=X.slice(from,to);if(!(cur>=from&&cur<to))cur=n>=from&&n<to?n:from+(to-from>>1);
 CW=Math.max(300,B.clientWidth);placeWindow();B.replaceChildren();if(!H.some(Boolean))return B.append(el("p","","Na ten zakres nie ma prognozy."));
 for(const[name,f,,after]of PANELS){const d=el("div","pan"),h=el("header");d.innerHTML=f(H);h.append(el("b","",name));d.prepend(h);const s=d.querySelector("svg:not(.lgs)"),pick=e=>{const r=s.getBoundingClientRect();setCur(from+Math.floor(((e.clientX-r.left)/r.width*CW-PL)/bw()))};s.onclick=pick;s.onpointermove=e=>{if(e.pointerType==="mouse"||e.buttons)pick(e)};B.append(d);after?.(d)}
 drawTable();drawCur()}
const setCur=h=>{h=clamp(h,from,to-1);if(h!==cur){cur=h;drawCur()}};
function drawCur(){const o=X[cur],L=$("whlab"),d=Math.floor(cur/24),x=xx(cur-from);L.textContent=`${d<2?dayWord(d):cap(fmt(d,{weekday:"long"}))} ${dateNum(d)}, ${cur%24}:00`;for(const[k,v]of[["min",from],["max",to-1],["now",cur],["text",L.textContent+(o?`, ${deg(o.t)}, opady ${unit(o.p,"mm",1)}, wiatr ${unit(o.w,"km/h")}`:"")]])L.setAttribute("aria-value"+k,v);
 document.querySelectorAll("#wcharts .cur").forEach(l=>{l.setAttribute("x1",x);l.setAttribute("x2",x)});
 document.querySelectorAll("#wcharts .pan header").forEach((h,i)=>{while(h.children.length>1)h.lastChild.remove();if(o)for(const[t,v,s]of PANELS[i][2](o)){const q=el("span");if(s)q.innerHTML=s;q.append(t);if(v)q.append(t?" ":"",el("strong","",v));h.append(q)}});markRow()}
$("whlab").onkeydown=e=>{const s={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(s){e.preventDefault();setCur(cur+s)}};$("wtab").ontoggle=drawTable;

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
 const G=el("div","sun4");SPOTS.forEach((p,i)=>{const s=el("i");L.forEach(h=>{const v=SPOT[i][h],c=el("span");c.style.background=ok(v)?ramp(v):"#e9efed";if(h%24<f)c.style.opacity=.35;c.title=`${p.name}, ${h%24}:00: ${ok(v)?dec(v*100,0)+"%":"brak danych"}`;s.append(c)});const n=el("span","",p.name);n.title=`${p.name}, ${Math.round(p.ele)} m${p.km?`, ${dec(p.km,0)} km stąd`:""}`;G.append(n,s,el("b","",A[i]==null?"–":dec(A[i]*100,0)+"%"))});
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

/* ---------- lotnisko ---------- */
const stamp=t=>{const d=isoDay(new Date(t));return(d===today?"":new Date(t).toLocaleDateString("pl",{timeZone:TZ,weekday:"short"})+" ")+clock(t)},span=(a,b)=>`${stamp(a*1e3)} – ${stamp(b*1e3)}`;
const ktText=o=>!ok(o.wspd)?"":o.wspd===0?"cisza":`wiatr ${o.wdir==="VRB"||!ok(+o.wdir)?"zmienny":compass(+o.wdir)} ${dec(o.wspd*1.852,0)} km/h${ok(o.wgst)?`, porywy ${dec(o.wgst*1.852,0)}`:""}`;
const metText=(o,raw)=>[ktText(o),visText(o.visib)&&`widzialność ${visText(o.visib)}`,wxText(raw||o.fcstChange?o.wxString:(o.wxString||"").replace("NSW","")),skyText(o.clouds,raw)].filter(Boolean).join(", ");
const CHG={TEMPO:"Chwilami",BECMG:"Zmiana na stałe",PROB:"Możliwe",FM:"Dalej"};
function drawAirport(){const B=$("wmet");B.replaceChildren();if(!MET){B.append(el("p","",MET===null?"Pobieram meldunek…":MET===false?"Nie udało się pobrać meldunku z lotniska.":""));return}
 if(MET.none){B.append(el("p","","W promieniu 100 km żadne lotnisko nie podaje teraz METAR."));return}
 const{m,taf}=MET,name=isHome?"Wrocław-Strachowice":(m.name||"").split(/ (?:Arpt|Airport|Intl)|,|\//)[0]||m.icaoId,a=el("div"),b=el("div");
 a.append(el("h3","",`METAR, pomiar z ${stamp(m.obsTime*1e3)}`),el("code","",m.rawOb),el("p","",cap([metText(m,m.rawOb),ok(m.temp)&&`${dec(m.temp,0)}°C`,ok(m.dewp)&&`punkt rosy ${dec(m.dewp,0)}°C`,ok(m.altim)&&`${dec(m.altim,0)} hPa`].filter(Boolean).join(", "))+"."),el("p","",`${name} (${m.icaoId})${isHome?"":`, ${dec(MET.km,0)} km stąd`}. METAR to meldunek dla pilotów, zwykle co pół godziny. Wysokość chmur liczy się od poziomu lotniska.`));
 b.append(el("h3","",taf?`TAF, prognoza na ${span(taf.validTimeFrom,taf.validTimeTo)}`:"TAF"));if(!taf)b.append(el("p","","To lotnisko nie ma teraz prognozy TAF."));else{const u=el("ul");for(const f of taf.fcsts){const t=metText(f,"");if(!t)continue;const i=el("li"),w=f.fcstChange?CHG[f.fcstChange]||f.fcstChange:"";i.append(el("b","",span(f.timeFrom,f.fcstChange==="BECMG"&&f.timeBec?f.timeBec:f.timeTo)),el("span","",cap(`${w}${ok(f.probability)?`${w?" (":"prawdopodobieństwo "}${f.probability}%${w?")":""}`:""}${w||ok(f.probability)?": ":""}${t}`)));u.append(i)}b.append(el("code","",taf.rawTAF),u)}
 B.append(a,b)}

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

/* ---------- mapa synoptyczna ---------- */
let smap=null,slayer=null,surl="",chartAt=0,chartOn=false;
const FRONT=(c,d,f="none")=>`<svg width="44" height="16" viewBox="0 0 44 16" aria-hidden="true"><path d="M1 12H43" stroke="${c}" stroke-width="2.500" fill="none"/><path d="${d}" fill="${c}"/></svg>`,TRI=x=>`M${x} 12l6-10 6 10z`,ARC=x=>`M${x} 12a6 6 0 0 1 12 0z`;
$("wsynk").innerHTML=`<li><b>T</b>niż</li><li><b>H</b>wyż</li><li>${FRONT("#0000ff",TRI(5)+TRI(27))}front chłodny</li><li>${FRONT("#ff0000",ARC(5)+ARC(27))}front ciepły</li><li>${FRONT("#ee82ee",TRI(5)+ARC(27))}front zokludowany</li><li>cienkie linie: ciśnienie, hPa</li>`;
async function loadSynop(){chartOn=true;if(!chartAt)$("wsynt").textContent="Pobieram mapę…";try{const{blob,term}=await loadChart(),u=URL.createObjectURL(blob),im=new Image();im.src=u;await im.decode();const w=im.naturalWidth,h=im.naturalHeight,B=[[-h,0],[0,w]];chartAt=Date.now();$("wsyn").hidden=$("wsynk").hidden=false;
  const P=w===CHART.w&&h===CHART.h?chartXY(PLACE.lat,PLACE.lon):null; // inny rozmiar to inny układ mapy, wtedy bez znacznika
  if(!window.L){im.alt="Mapa synoptyczna Europy i Atlantyku";im.style.width="100%";$("wsyn").style.height="auto";$("wsyn").replaceChildren(im)}
  else{if(!smap){smap=L.map("wsyn",{crs:L.CRS.Simple,minZoom:-4,maxZoom:1,zoomSnap:.25,scrollWheelZoom:false,maxBounds:B,maxBoundsViscosity:1});smap.attributionControl.setPrefix(false);const z=smap.getBoundsZoom(B);smap.setMinZoom(z);smap.setView(P?[-P[1],P[0]]:[-h*.55,w*.62],Math.max(z,Math.log2(smap.getSize().x/2100)));
    if(P)L.circleMarker([-P[1],P[0]],{radius:9,color:"#17332c",weight:3,fillColor:"#f2a600",fillOpacity:.9}).bindTooltip(PLACE.name,{permanent:true,direction:"top",offset:[0,-8]}).addTo(smap)}
   const old=slayer;slayer=L.imageOverlay(u,B,{attribution:"© Deutscher Wetterdienst",alt:"Mapa synoptyczna Europy i Atlantyku"}).addTo(smap);old?.remove()}
  if(surl)URL.revokeObjectURL(surl);surl=u;
  $("wsynt").textContent=`${term?`Stan z ${stamp(term)}. `:""}Analiza niemieckiej służby pogodowej, nowa co 6 godzin.${P?"":" Wybrane miejsce jest poza tą mapą."}`}
 catch(e){console.warn(e);if(!chartAt)$("wsynt").textContent="Nie udało się pobrać mapy. Spróbuj później przyciskiem Odśwież."}}

/* ---------- skew-T ---------- */
const PBOT=1050,PTOP=100,TMIN=-40,TMAX=40,SKT="#c2412d",SKD="#1f6fb5",SKP="#5b6c66";
let SK={meas:null,fc:null,err:"",mode:hasSonde?"meas":"fc",h:hourNow()},skewAt=0,skL=null,skI=0,skG=null;$("wskh").max=TH-1;
const ktOf=ms=>ms*1.94384;
function barb(x,y,wd,ms){let k=Math.round(ktOf(ms)/5)*5;if(k<5)return`<circle cx="${x}" cy="${y}" r="3"/>`;let d="M0 0V-26",f="",a=-26;for(;k>=50;k-=50){f+=`M0 ${a}L11 ${a+2.5}L0 ${a+6}z`;a+=7}for(;k>=10;k-=10){d+=`M0 ${a}L11 ${a-4}`;a+=4}if(k){if(a===-26)a+=4;d+=`M0 ${a}L6 ${a-2}`}
 return`<g transform="translate(${x} ${y.toFixed(1)}) rotate(${Math.round(wd)})"><path d="${d}"/>${f?`<path d="${f}" fill="currentColor"/>`:""}</g>`}
function skewPlot(L,st){const W=Math.max(300,Math.min(820,$("wsk").clientWidth||$("wskw").clientWidth)),H=Math.round(Math.min(680,Math.max(430,W*.92))),l=34,r=W-80,t=8,b=H-24,pw=r-l,ph=b-t,lg=Math.log(PBOT/PTOP);
 const y=p=>t+Math.log(p/PTOP)/lg*ph,x=(T,p)=>l+(T-TMIN)/(TMAX-TMIN)*pw+(b-y(p))*.95*pw/ph,pOf=v=>PTOP*Math.exp((v-t)/ph*lg),path=a=>a.map(([T,p],i)=>(i?"L":"M")+x(T,p).toFixed(1)+" "+y(p).toFixed(1)).join(""),seq=(a,z,s)=>Array.from({length:Math.floor((z-a)/s)+1},(_,i)=>a+i*s);
 const P=seq(0,30,1).map(i=>PBOT*(PTOP/PBOT)**(i/30)),s=L[0];
 const iso=seq(-130,40,10).map(T=>`<path d="${path([[T,PBOT],[T,PTOP]])}" stroke="${T?"#d5dedb":"#1f6fb5"}" stroke-width="${T?1:1.5}"/>`).join(""),dry=seq(-30,170,20).map(th=>`<path d="${path(P.map(p=>[dryT(th,p),p]))}" stroke="#ecd9bd"/>`).join("");
 const wet=seq(-10,30,10).map(T=>{const a=[[T,1000]];for(let p=1000,v=T;p>210;p-=10){v=moistStep(v,p,p-10);a.push([v,p-10])}return`<path d="${path(a)}" stroke="#bfd8c4"/>`}).join(""),bars=[1000,850,700,500,400,300,200,100].map(p=>`<path d="M${l} ${y(p)}H${r}" stroke="#b9c7c2"/><text x="${l-5}" y="${y(p)+(p===PTOP?8:4)}" text-anchor="end">${p}</text>`).join("");
 const ax=seq(TMIN,TMAX,W<500?20:10).map(T=>`<text x="${x(T,PBOT)}" y="${H-7}" text-anchor="middle"${T?"":' class="z0"'}>${dec(T,0)}°</text>`).join("");
 const kms=[1,2,3,5,7,9,12,15].map(k=>{for(let i=1;i<L.length;i++)if(L[i].z>=k*1e3&&L[i-1].z<k*1e3){const a=L[i-1],c=L[i],p=a.p*(c.p/a.p)**((k*1e3-a.z)/(c.z-a.z));if(p>=PTOP)return`<text x="${W-2}" y="${y(p)+4}" text-anchor="end">${k} km</text>`}return""}).join("");
 const see=L.filter(o=>o.p>=PTOP),near=p=>see.reduce((a,c)=>Math.abs(c.p-p)<Math.abs(a.p-p)?c:a);let wind="",ly=1e9;for(const p of[s.p,950,900,850,800,700,600,500,400,300,250,200,150,110]){const o=near(p),q=y(o.p);if(!ok(o.ws)||!ok(o.wd)||ly-q<(W<500?16:20))continue;wind+=barb(r+29,q,o.wd,o.ws);ly=q}
 const td=see.filter(o=>ok(o.td)),line=(a,c,w,d="")=>`<path d="${path(a)}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"${d}/>`;
 skG={x,y,pOf,W,H,l,r,t,b};skL=see;
 return`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Wykres skew-T: temperatura i punkt rosy na kolejnych wysokościach"><defs><clipPath id="skc"><rect x="${l}" y="${t}" width="${pw}" height="${ph}"/></clipPath></defs><g fill="none" clip-path="url(#skc)">${dry}${wet}${iso}</g><g fill="none">${bars}</g><g fill="none" clip-path="url(#skc)">${line(st.path.map(([p,T])=>[T,p]),SKP,1.6,' stroke-dasharray="5 4"')}${line(td.map(o=>[o.td,o.p]),SKD,2.2)}${line(see.map(o=>[o.t,o.p]),SKT,2.2)}</g><rect x="${l}" y="${t}" width="${pw}" height="${ph}" fill="none" stroke="#8fa39c"/>${ax}${kms}<g fill="none" stroke="currentColor" color="#17332c" stroke-width="1.300">${wind}</g><g id="skcur"></g></svg>`}
function skewCursor(i){const o=skL?.[i];if(!o)return;skI=i;const{x,y,l,r}=skG,c=(T,f)=>{const q=x(T,o.p);return ok(T)&&q>=l&&q<=r?`<circle cx="${q}" cy="${y(o.p)}" r="4.500" fill="${f}" stroke="#fff" stroke-width="2"/>`:""};
 $("wsk").querySelector("#skcur").innerHTML=`<path d="M${l} ${y(o.p)}H${r}" stroke="#17332c" stroke-width="1"/>${c(o.td,SKD)}${c(o.t,SKT)}`;const R=$("wskr");R.replaceChildren(el("b","",`${dec(o.z,0)} m n.p.m. (${dec(o.p,0)} hPa): ${deg(o.t)}`),`, punkt rosy ${deg(o.td)}${ok(o.ws)&&ok(o.wd)?`, wiatr ${compass(o.wd)} ${dec(o.ws*3.6,0)} km/h`:""}`);
 R.setAttribute("aria-valuemin",0);R.setAttribute("aria-valuemax",skL.length-1);R.setAttribute("aria-valuenow",i);R.setAttribute("aria-valuetext",R.textContent)}
const skewAtY=e=>{const q=$("wsk").firstElementChild;if(!q)return;const B=q.getBoundingClientRect(),p=skG.pOf((e.clientY-B.top)*skG.H/B.height);skewCursor(skL.reduce((a,o,i)=>Math.abs(o.p-p)<Math.abs(skL[a].p-p)?i:a,0))};
$("wsk").onpointermove=e=>{if(e.pointerType==="mouse")skewAtY(e)};$("wsk").onclick=skewAtY;
$("wskr").onkeydown=e=>{const s=Math.max(1,Math.round((skL?.length||0)/40)),d={ArrowUp:s,ArrowRight:s,ArrowDown:-s,ArrowLeft:-s}[e.key];if(!d||!skL)return;e.preventDefault();skewCursor(clamp(skI+d,0,skL.length-1))};
const capeText=c=>c<100?"bez warunków do burz":c<500?"słaba chwiejność":c<1500?"umiarkowana chwiejność":c<2500?"duża chwiejność":"bardzo duża chwiejność",r10=v=>dec(Math.round(v/10)*10,0);
function drawSkew(){HOOK.skew.forEach(safe);const meas=SK.mode==="meas",M=SK.meas,F_=SK.fc,L=meas?M&&M.L:F_&&modelSonde(F_.d,SK.h);
 for(const b of $("wskc").querySelectorAll("button")){b.setAttribute("aria-pressed",b.dataset.m===SK.mode);if(b.dataset.m==="meas")b.hidden=!hasSonde}
 $("wskl").hidden=meas;$("wskh").value=SK.h;$("wsko").textContent=point(SK.h);$("wskh").setAttribute("aria-valuetext",point(SK.h));$("wskw").hidden=!L;
 if(!L)return $("wskt").textContent=(meas?M:F_)===false?"Nie udało się pobrać profilu. Spróbuj później przyciskiem Odśwież.":meas||F_===null?"Pobieram profil…":"Model nie podaje profilu dla tej godziny.";
 $("wskt").textContent=meas?`Balon wypuszczony ${stamp(M.at)} ze stacji Wrocław${isHome?"":`, ${dec(km(PLACE,SONDE),0)} km stąd`}. Pomiary są dwa razy na dobę, około południa i północy.`:`${SK.err}Profil z modelu ${F_.name} dla tego miejsca. Ma ${L.length} poziomów, więc cienkich warstw nie pokaże.`;
 const s=soundingStats(L),z=L[0],wi=s.wind(1500),row=(a,b,c)=>{const d=el("div"),v=el("dd","",b);if(c)v.append(el("small","",c));d.append(el("dt","",a),v);return d};$("wsk").innerHTML=skewPlot(L,s);skewCursor(Math.min(skI,skL.length-1));
 const Z=s.zero,top=Z[Z.length-1];$("wsks").replaceChildren(row("Izoterma 0°C",Z.length?`${r10(top)} m n.p.m.`:z.t>0?"brak":"mróz od ziemi",Z.length>1?(z.t>0?"niżej jest też warstwa mrozu":"przy ziemi mróz, wyżej cieplej"):""),
  row("Inwersja do 3 km",s.inv?`+${dec(s.inv.dt)}°`:"brak",s.inv?`od ${r10(s.inv.lo)} do ${r10(s.inv.hi)} m n.p.m.`:""),
  row("Podstawa chmur kłębiastych",s.lcl?`ok. ${r10(s.lcl.z)} m`:"brak danych",s.lcl?"nad ziemią, gdyby się tworzyły":""),row("Energia dla burz (CAPE)",ok(s.cape)?`${dec(s.cape,0)} J/kg`:"brak danych",ok(s.cape)?capeText(s.cape):""),
  row("Woda w słupie powietrza",`${dec(s.pw)} mm`),row("Wiatr 1500 m nad ziemią",ok(wi.ws)?`${dec(wi.ws*3.6,0)} km/h`:"brak danych",ok(wi.wd)?compass(wi.wd):""));
 const T=$("wskq"),near=p=>skL.reduce((a,c)=>Math.abs(c.p-p)<Math.abs(a.p-p)?c:a),tr=(c,t)=>{const r=el("tr");c.forEach(v=>r.append(el(t,"",v)));return r};T.replaceChildren(tr(["hPa","m n.p.m.","Temp. °C","Rosa °C","Wiatr km/h"],"th"),...[...new Set([z,...PLV.filter(p=>p<z.p-4).map(near)])].map(o=>tr([dec(o.p,0),dec(o.z,0),f1(o.t),f1(o.td),ok(o.ws)&&ok(o.wd)?`${compass(o.wd)} ${dec(o.ws*3.6,0)}`:"–"],"td")));HOOK.prof?.(L,s)}
const lg=(c,d="")=>`<svg width="28" height="10" viewBox="0 0 28 10" aria-hidden="true"><path d="M1 5H27" stroke="${c}" stroke-width="2.200"${d}/></svg>`;
$("wskk").innerHTML=`<li>${lg(SKT)}temperatura</li><li>${lg(SKD)}punkt rosy</li><li>${lg(SKP,' stroke-dasharray="5 4"')}powietrze unoszone od ziemi</li><li>${lg("#ecd9bd")}adiabaty suche</li><li>${lg("#bfd8c4")}adiabaty wilgotne</li>`;
async function loadSkew(force){if(!force&&skewAt&&Date.now()-skewAt<3e5)return;skewAt=Date.now();SK.err="";SK.meas||=null;SK.fc||=null;drawSkew();await Promise.all([hasSonde&&loadSonde().then(m=>{SK.meas=m;if(SK.auto){SK.mode="meas";SK.auto=false}},e=>{console.warn(e);if(!SK.meas){SK.meas=false;if(SK.mode==="meas"){SK.mode="fc";SK.auto=true;SK.err="Nie udało się pobrać pomiaru z balonu. "}}}).then(()=>safe(drawSkew)),
  loadModelSonde(force).then(f=>{SK.fc=f},e=>{console.warn(e);SK.fc||=false}).then(()=>safe(drawSkew))])}
$("wskc").onclick=e=>{const m=e.target.closest("button")?.dataset.m;if(!m)return;SK.mode=m;SK.auto=false;SK.err="";drawSkew()};$("wskh").oninput=e=>{SK.h=+e.target.value;drawSkew()};

const HOOK={skew:[],load:[],size:[]}; // tu dopina się wro-zaaw.js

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
function draw(){if(F)X=hourly(F,S);safe(drawAnswer);safe(drawWarn);safe(drawNow);if(F){safe(drawDays);safe(drawOut);safe(drawSum);safe(drawOver);safe(drawHours)}safe(drawSpots);safe(drawAir);safe(drawAirport);safe(drawScore);
 const miss=F&&isHome?MK.filter(m=>!F[m]):[];$("wgap").hidden=!(failed&&F||miss.length);$("wgap").textContent=failed&&F?"Nie udało się odświeżyć prognozy. Widzisz poprzednią.":miss.length?`Brakuje modeli: ${miss.map(m=>MODELS[m].name).join(", ")}.`:"";$("wstamp").textContent=busy?"Odświeżam…":at?`Prognoza pobrana ${clock(at)}`:"";$("wref").classList.toggle("busy",busy)}
let lastC=0,lastM=0,lastF=0,lastN=0,lastS=0,lastX=0,again;
async function load(force){if(busy)return;const age=(t,m)=>force||Date.now()-t>m*6e4,jobs=[];clearTimeout(again);
 if(age(lastF,60)){busy=true;jobs.push(loadForecast(force).then(r=>{F=r.m;at=r.at;lastF=Date.now();failed=false;if(r.old)again=setTimeout(()=>{lastF=0;load()},9e3)},e=>{failed=true;console.warn(e);again=setTimeout(load,65e3)}).finally(()=>{busy=false;draw()}));jobs.push(loadAir(force).then(a=>AIR=a,()=>AIR??=false).then(draw))}
 if(age(lastN,10)){lastN=Date.now();jobs.push(loadNow(force).then(n=>{NOW=n;draw()}))}
 if(age(lastM,10)){lastM=Date.now();jobs.push(loadAirport(force).then(m=>MET=m||{none:true},e=>{console.warn(e);MET||=false}).then(()=>safe(drawAirport)))}
 if(age(lastX,360)){lastX=Date.now();jobs.push(loadScore(false).then(s=>{S=s;if(!s)scoreState="none";draw()},e=>{console.warn(e);lastX=0;scoreState="error";draw()}))}
 if(radarAt&&age(radarAt,10))jobs.push(loadRadar(force));if(chartOn&&age(chartAt,30))loadSynop(); // mapa i sondaż bez wymuszania: serwer i tak pyta o nowsze co 10 i 60 minut
 if(skewAt&&age(skewAt,30))loadSkew(force);HOOK.load.forEach(f=>f(age,force));draw();await Promise.all(jobs);
 if(age(lastC,60)){lastC=Date.now();loadSection(force).then(s=>{SEC=s;if(F)safe(drawHours)},e=>{console.warn(e);lastC=0})}
 if(age(lastS,60)){lastS=Date.now();findSpots().then(l=>l.length?loadSpots(l,force):null).then(s=>{SPOT=s;draw()},e=>{console.warn(e);lastS=0;SPOT||=false;draw()})}}
$("wref").onclick=()=>load(true);
let rz,rw=innerWidth;addEventListener("resize",()=>{if(innerWidth===rw)return;rw=innerWidth;clearTimeout(rz);rz=setTimeout(()=>{draw();if(skewAt)safe(drawSkew);HOOK.size.forEach(safe)},150)});
const tick=()=>{if(document.hidden)return;if(isoDay(new Date())!==today)return location.reload();load()};document.addEventListener("visibilitychange",tick);setInterval(tick,3e5);
new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();loadRadar()}},{rootMargin:"300px"}).observe($("wmap"));
for(const[i,f]of[["wsynt",()=>loadSynop()],["wskc",()=>loadSkew()]])new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();f()}},{rootMargin:"500px"}).observe($(i));
document.fonts?.ready.then(()=>F&&draw());load();
