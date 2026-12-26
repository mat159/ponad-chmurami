"use strict";
/* Warstwy: temperatura, wiatr, opady i ocena ogólna. Ładowany przed app.js, korzysta z jego funkcji dopiero po starcie. */
const LAYERS={sun:"Słońce",temp:"Temperatura",wind:"Wiatr",rain:"Opady",all:"Ogółem"};
const ICONS={sun:"M10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M4 16l1.4-1.4M14.6 5.4 16 4",temp:"M8 11.5V4a2 2 0 0 1 4 0v7.5a3.6 3.6 0 1 1-4 0zM10 8v6",wind:"M2 8h9.5a2.5 2.5 0 1 0-2.4-3.2M2 12h13a2.3 2.3 0 1 1-2.2 3",rain:"M10 2.5s5 5.6 5 9a5 5 0 0 1-10 0c0-3.4 5-9 5-9z",all:"M3 10.5 8 15.5 17 5"};
const LIM0={wind:50,chill:-15,rain:.5,sun:50},HOME0="Karkonosze i okolice";
const settings={region:HOME0,layer:"sun",view:null,lim:{...LIM0}};
try{const s=JSON.parse(localStorage.getItem("ustawienia")||"null");if(s){for(const k in LIM0)if(typeof s.lim?.[k]==="number")settings.lim[k]=s.lim[k];if(LAYERS[s.layer])settings.layer=s.layer;if(typeof s.region==="string")settings.region=s.region;if(Array.isArray(s.view)&&s.view.length===3&&s.view.every(Number.isFinite))settings.view=s.view}}catch(e){}
let layer=settings.layer;

/* ---------- dane: 3 poziomy ciśnienia, wiatr przy ziemi i opady z każdego modelu ---------- */
const WLV=[925,850,700];
const wxVars=m=>[...["temperature","wind_speed","wind_direction"].flatMap(v=>WLV.map(l=>`${v}_${l}hPa`)),"wind_speed_10m","precipitation",...(m==="arp"?[]:["precipitation_probability"])];
function wxNode(rs,ids,i,x){const w={...x,m:{}};
 ids.forEach((m,q)=>{if(!rs[q])return;const h=rs[q].d[i].hourly,g=v=>WLV.map(l=>h[`${v}_${l}hPa`]);w.m[m]={t:g("temperature"),s:g("wind_speed"),d:g("wind_direction"),g:h.wind_speed_10m,r:h.precipitation,p:h.precipitation_probability||null}});return w}

/* ---------- wartości dla każdej wysokości co 50 m ---------- */
const WK=["t","s","hi","u","v","ch","pr","pp"],wlut=new Map();
function curve(P,out,lapse){const n=P.length;let q=0;for(let i=0;i<NZ;i++){const z=i*STEP;
 if(z<=P[0][0])out[i]=P[0][1]+(P[0][0]-z)*lapse;else if(z>=P[n-1][0])out[i]=P[n-1][1]-(z-P[n-1][0])*lapse;
 else{while(P[q+1][0]<z)q++;out[i]=P[q][1]+(P[q+1][1]-P[q][1])*(z-P[q][0])/(P[q+1][0]-P[q][0])}}return out}
const windChill=(t,v)=>t>10||v<4.8?t:13.12+.6215*t+(.3965*t-11.37)*v**.16;
function getW(n,h){
 if(!n.w)return null;const key=n.key+"@"+h;let L=wlut.get(key);if(L!==undefined)return L;
 L={per:{}};for(const k of WK)L[k]=new Float32Array(NZ);const top=new Float32Array(NZ),sec=new Float32Array(NZ),tmp=new Float32Array(NZ);
 const r=Math.min(h+1,DAYS*24-1);let k=0,rn=0,pn=0,pr=0,pp=0; // opad jest sumą z poprzedniej godziny, więc dla 15:00–16:00 bierzemy wartość z 16:00
 for(const m in MODELS){const w=n.w.m[m];if(off_.has(m)||!w)continue;
  const lv=[0,1,2].filter(i=>w.t[i]?.[h]!=null&&w.s[i]?.[h]!=null&&w.d[i]?.[h]!=null&&n.H[WLV[i]]?.[h]>=n.floor-150),H=i=>n.H[WLV[i]][h];if(!lv.length)continue;
  const full=n.T[m]?levelsOf(n,h,(l,i)=>n.T[m][i]?.[h],MODELS[m].lv):[],t=curve(full.length>=lv.length?full:lv.map(i=>[H(i),w.t[i][h]]),new Float32Array(NZ),.0065);
  const up=lv.filter(i=>H(i)>n.floor+200),low=w.g?.[h]!=null;if(!up.length&&!low)continue;
  const s=curve([...(low?[[n.floor,w.g[h]]]:[]),...up.map(i=>[H(i),w.s[i][h]])],new Float32Array(NZ),0); // przy dnie doliny wiatr z 10 m, wyżej wiatr z wolnej atmosfery
  k++;for(let i=0;i<NZ;i++){L.t[i]+=t[i];L.s[i]+=s[i];if(s[i]>top[i]){sec[i]=top[i];top[i]=s[i]}else if(s[i]>sec[i])sec[i]=s[i]}
  curve(lv.map(i=>[H(i),w.s[i][h]*Math.sin(w.d[i][h]*RAD)]),tmp,0);for(let i=0;i<NZ;i++)L.u[i]+=tmp[i];
  curve(lv.map(i=>[H(i),w.s[i][h]*Math.cos(w.d[i][h]*RAD)]),tmp,0);for(let i=0;i<NZ;i++)L.v[i]+=tmp[i];
  const a=w.r?.[r]??w.r?.[h],b=w.p?.[r]??w.p?.[h];if(a!=null){pr+=a;rn++}if(b!=null){pp+=b;pn++}L.per[m]={t,s,pr:a??null}}
 if(!k||!rn)L=null;else{for(let i=0;i<NZ;i++){L.t[i]/=k;L.s[i]/=k;L.hi[i]=k>=4?sec[i]:top[i];L.ch[i]=windChill(L.t[i],L.s[i])}L.pr.fill(pr/rn);L.pp.fill(pn?pp/pn:NaN)} // NaN: żaden włączony model nie podaje szansy
 if(wlut.size>4000)wlut.clear();wlut.set(key,L);return L}
function wAt(ns,z,h,per){if(!ns)return null;const o={};for(const k of WK)o[k]=0;if(per)o.per={};
 for(const[n,w]of ns){const L=getW(n,h);if(!L)return null;for(const k of WK)o[k]+=w*zi(L[k],z);
  if(per)for(const m in L.per){const q=L.per[m],x=o.per[m]??={t:0,s:0,pr:0};x.t+=w*zi(q.t,z);x.s+=w*zi(q.s,z);x.pr=q.pr==null||x.pr==null?null:x.pr+w*q.pr}}
 return o}
function columnW(ns,h,k){const o=new Float32Array(NZ);for(const[n,w]of ns){const L=getW(n,h);if(!L)return null;for(let i=0;i<NZ;i++)o[i]+=w*L[k][i]}return o}
function viewMeanW(h){const o={};for(const k of WK)o[k]=new Float32Array(NZ);let c=0;
 for(const p of shown){const ns=around(p.lat,p.lon);if(!ns)continue;const Ls=ns.map(([n,w])=>[getW(n,h),w]);if(Ls.some(x=>!x[0]))continue;c++;for(const[L,w]of Ls)for(const k of WK)for(let i=0;i<NZ;i++)o[k][i]+=w*L[k][i]}
 if(!c)return null;for(const k of WK)for(let i=0;i<NZ;i++)o[k][i]/=c;return o}

/* ---------- ocena według limitów użytkownika: 0 dobrze, 1 na granicy, 2 poza limitem ---------- */
const lim=settings.lim;
const kWind=(s,hi)=>s>lim.wind?2:s>.8*lim.wind||hi>lim.wind?1:0,kChill=c=>c<lim.chill?2:c<lim.chill+3?1:0,
 kRain=(r,p)=>r>lim.rain?2:r>.5*lim.rain||p>=50?1:0,kSun=s=>lim.sun&&s!=null&&s<lim.sun/100?1:0; // brak słońca nie jest groźny, więc nigdy nie daje „poza limitem”
const kAll=(w,s)=>Math.max(kWind(w.s,w.hi),kChill(w.ch),kRain(w.pr,w.pp),kSun(s));
const KTXT=["dobrze","na granicy","poza limitem"],KSYM=["✓","!","×"],KRGB=[[63,158,120],[243,199,79],[166,58,44]];
function why(x){const w=x.w,r=[],kw=kWind(w.s,w.hi),kc=kChill(w.ch),kr=kRain(w.pr,w.pp),ks=kSun(x.sun);
 if(kw)r.push([kw,"wiatr",kw===1&&w.s<=.8*lim.wind?`w części modeli wiatr ${kmh(w.hi)}`:`wiatr ${kmh(w.s)}`]);
 if(kc)r.push([kc,"zimno",`odczuwalna ${deg(w.ch)}`]);
 if(kr)r.push([kr,"opady",w.pr>.5*lim.rain&&w.pr>=.05?`${wet(w.t)} ${mm(w.pr)}/h`:`szansa opadów ${num(w.pp)}%`]);
 if(ks)r.push([ks,"chmury",`słońce tylko ${pct(x.sun)}`]);return r.sort((a,b)=>b[0]-a[0])}

/* ---------- barwy i zapis ---------- */
const scale=(S,v)=>{if(v<=S[0][0])return S[0][1];for(let i=1;i<S.length;i++)if(v<=S[i][0]){const a=S[i-1],b=S[i],f=(v-a[0])/(b[0]-a[0]);return[0,1,2].map(q=>a[1][q]+(b[1][q]-a[1][q])*f)}return S[S.length-1][1]};
const SC={temp:[[-20,[36,74,143]],[-10,[98,146,204]],[0,[233,235,233]],[12,[232,152,112]],[25,[168,48,38]]],wind:[[0,[240,239,245]],[30,[180,168,215]],[60,[110,82,164]],[90,[54,30,96]]],rain:[[0,[240,243,241]],[.1,[203,223,236]],[1,[96,155,203]],[4,[24,74,134]]]};
const toCss=c=>`rgb(${c.map(Math.round)})`,ink=c=>c[0]*.3+c[1]*.59+c[2]*.11<135?"#fff":"";
const dec=(v,n)=>{const s=v.toFixed(n);return(+s?s:s.replace("-","")).replace("-","−").replace(".",",")},num=v=>dec(v,1),deg=v=>num(v)+"°C",kmh=v=>num(v)+" km/h",mm=v=>dec(v,2)+" mm"; // jedno miejsce po przecinku, opady dwa
const wet=t=>t<=0?"śnieg":t>=2?"deszcz":"deszcz ze śniegiem";
const COMPASS=["płn.","płn.-wsch.","wsch.","płd.-wsch.","płd.","płd.-zach.","zach.","płn.-zach."],from=w=>(Math.atan2(w.u,w.v)/RAD+360)%360,compass=w=>COMPASS[Math.round(from(w)/45)%8],compassDeg=w=>`${compass(w)} (${Math.round(from(w))%360}°)`;
const maxPp=ws=>{const v=ws.map(w=>w.pp).filter(Number.isFinite);return v.length?Math.max(...v):NaN};
const chance=(p,pre="")=>Number.isFinite(p)?`szansa ${pre}${num(p)}%`:"szansa nieznana";
const dry=r=>r<.005?"sucho":mm(r),wetTxt=w=>(w.pr<.005?"sucho":w.pr<.05?`sucho (${mm(w.pr)})`:`${wet(w.t)} ${mm(w.pr)}`)+`, ${chance(w.pp)}`;

/* ---------- wartość wybranej warstwy w miejscu i godzinie ---------- */
function val(ns,z,h,la=layer,per){ // good: im więcej, tym lepiej
 if(!ns)return null;let o=null,w=null;if(la==="sun"||la==="all"){o=at(ns,z,h);if(!o)return null}
 if(la==="sun")return{v:o.sun,good:o.sun,rgb:rgb(o.sun),txt:pct(o.sun),sh:pct(o.sun),lo:o.sun>=.9995?"100":num(o.sun*100),o};
 w=wAt(ns,z,h,per);if(!w)return null;
 if(la==="temp")return{v:w.t,good:w.t,rgb:scale(SC.temp,w.t),txt:deg(w.t),sh:num(w.t)+"°",lo:num(w.t),w};
 if(la==="wind")return{v:w.s,good:-w.s,rgb:scale(SC.wind,w.s),txt:kmh(w.s),sh:num(w.s),w};
 if(la==="rain")return{v:w.pr,good:-w.pr-(w.pp||0)/1e3,rgb:scale(SC.rain,w.pr),txt:dry(w.pr),sh:w.pr<.005?"0":dec(w.pr,2),w};
 const sun=isDay(h,ns[0][0].lat,ns[0][0].lon)?o.sun:null,k=kAll(w,sun);
 return{v:k,k,sun,good:-10*k+(sun??0)-w.s/200,rgb:KRGB[k],txt:KSYM[k],sh:KSYM[k],o,w}}
const say_=x=>layer==="sun"?situation(x.o):layer==="temp"?`Odczuwalna ${deg(x.w.ch)}`:layer==="wind"?`Kierunek ${compassDeg(x.w)}, odczuwalna ${deg(x.w.ch)}`:layer==="rain"?cap((x.w.pr<.05?"":wet(x.w.t)+", ")+chance(x.w.pp)):x.k?cap(why(x).slice(0,2).map(r=>r[2]).join(", ")):x.sun!=null?`W granicach limitów, słońce ${pct(x.sun)}`:"W granicach limitów";
const layerCol=(ns,h)=>layer==="temp"?columnW(ns,h,"t"):layer==="wind"?columnW(ns,h,"s"):column(ns,h);
const layerPx=(c,z)=>layer==="temp"?scale(SC.temp,zi(c,z)):layer==="wind"?scale(SC.wind,zi(c,z)):cl(zi(c,z));
function dayRun(ns,p,d){ // godziny dzienne: ile dobrych i najdłuższy ciąg
 const hs=[];for(let h=d*24;h<d*24+24;h++)if(isDay(h,p.lat,p.lon)&&h>=nowH){const x=val(ns,p.ele,h,"all");if(x)hs.push({h,x})}
 const run=q=>{let b=null,s=-1;hs.forEach(({x},i)=>{if(x.k<=q){if(s<0)s=i;if(!b||i-s>b[1]-b[0])b=[s,i]}else s=-1});return b&&{a:hs[b[0]].h%24,b:hs[b[1]].h%24+1}};
 return{hs,good:hs.filter(q=>q.x.k===0).length,mid:hs.filter(q=>q.x.k===1).length,g:run(0),m:run(1)}}
function dayWhy(hs){ // główna przeszkoda dnia: najpoważniejsza, potem najczęstsza, z najgorszą wartością
 const T={};for(const{x}of hs)for(const r of why(x)){const t=T[r[1]]??={k:0,n:0};t.n+=r[0];const bad={wiatr:Math.max(x.w.s,x.w.hi*.8),zimno:-x.w.ch,opady:x.w.pr*100+(x.w.pp||0)/100,chmury:-(x.sun??1)}[r[1]];if(r[0]>t.k||r[0]===t.k&&bad>t.bad){t.bad=bad;t.txt=r[2]}t.k=Math.max(t.k,r[0])}
 return Object.values(T).sort((a,b)=>b.k-a.k||b.n-a.n)[0]?.txt||""}
function bestText(p,day){const ns=around(p.lat,p.lon);if(!ns)return"";
 if(layer==="sun"){const w=bestWindow(p,day);return w?w.v>=.3?`najlepiej ${w.h}–${w.h+3} (${pct(w.v)})`:"cały dzień słabo":""}
 if(layer==="all"){const r=dayRun(ns,p,day);return!r.hs.length?"":r.g?`dobrze ${r.g.a}–${r.g.b}`:r.m?`na granicy ${r.m.a}–${r.m.b}`:"cały dzień poza limitem"}
 const v=[];for(let h=day*24;h<day*24+24;h++)if(isDay(h,p.lat,p.lon)){const x=val(ns,p.ele,h);if(x)v.push([h%24,x.v])}if(v.length<3)return"";
 if(layer==="rain"){const s=v.reduce((a,x)=>a+x[1],0);return s<.005?"w dzień sucho":`w dzień ${mm(s)}`}
 let b=null;for(let i=0;i+2<v.length;i++){const m=(v[i][1]+v[i+1][1]+v[i+2][1])/3;if(!b||(layer==="temp"?m>b.m+.05:m<b.m-.05))b={m,h:v[i][0]}}
 return layer==="temp"?`najcieplej ${b.h}–${b.h+3} (${deg(b.m)})`:`najsłabiej ${b.h}–${b.h+3} (${kmh(b.m)})`}
function dayText(vs){if(!vs.length)return"";const v=vs.map(x=>x.v),a=Math.min(...v),b=Math.max(...v);
 if(layer==="sun")return"do "+pct(b);if(layer==="temp")return num(a)===num(b)?num(a)+"°":`${num(a)}…${num(b)}°`;if(layer==="wind")return`do ${kmh(b)}`;
 if(layer==="rain"){const s=v.reduce((p,q)=>p+q,0);return dry(s)}
 const g=v.filter(k=>!k).length;return g?`dobrze ${g} h`:KTXT[a]}

/* ---------- nagłówek ---------- */
let bhKey="",bh=null;
function bestHour(){const key=[version,[...off_],layer,JSON.stringify(lim),shown.map(p=>p.name+p.lat)].join("|");if(key===bhKey)return bh;bhKey=key;bh=null;let run=0;
 for(let h=nowH;h<DAYS*24;h++){if(!isDay(h)){run=0;continue}let s=0,n=0,dry=true;for(const p of shown){const x=val(around(p.lat,p.lon),p.ele,h);if(x){n++;s+=x.good;if(layer==="rain"&&(x.v>=.05||x.w.pp>=40))dry=false}}if(!n)continue;
  if(layer==="rain"){run=dry?run+1:0;if(run===3){bh={h:h-2};break}}else{s=s/n-Math.abs(h%24-11.5)*.01;if(!bh||s>bh.s)bh={s,h}}}
 return bh}
function layerAnswer(H,S,jump){
 const M=viewMeanW(hour),X=shown.map(p=>({p,x:val(around(p.lat,p.lon),p.ele,hour)})).filter(q=>q.x);if(!M||!X.length)return false;
 const E=shown.map(p=>p.ele),lo=Math.min(...E),top=Math.max(...E),i0=Math.max(0,Math.round((lo-150)/STEP)),W=X.map(q=>q.x.w),mx=f=>Math.max(...W.map(f)),mn=f=>Math.min(...W.map(f));
 const line=T=>{let i=Math.min(NZ-1,Math.ceil((top+300)/STEP));while(i>=i0&&M.t[i]<T)i--;return i<i0?null:i+1<NZ?Math.round((i+(M.t[i]-T)/(M.t[i]-M.t[i+1]))*STEP/10)*10:(i+1)*STEP};let s="";
 if(layer==="temp"){const z=line(0),a=mn(w=>w.t),b=mx(w=>w.t);
  H.textContent=z==null?"Mróz na każdej wysokości":M.t[i0]<=0?"Inwersja, cieplej na górze":z>top?"Bez mrozu po szczyty":`Mróz powyżej ok. ${z} m`;
  s=`Na szczytach ${num(a)===num(b)?deg(a):`od ${num(a)} do ${deg(b)}`}, odczuwalna do ${deg(mn(w=>w.ch))}.`}
 else if(layer==="wind"){X.sort((a,b)=>b.x.v-a.x.v);const a=X[0],b=X[X.length-1];H.textContent=`Na szczytach wiatr do ${kmh(a.x.v)}`;
  s=`Najsilniej: ${a.p.name}, kierunek ${compassDeg(a.x.w)}. Najsłabiej: ${b.p.name}, ${b.x.txt}. Porywy będą silniejsze.`}
 else if(layer==="rain"){const r=mx(w=>w.pr),z=line(1);H.textContent=r<.05?"Sucho na szczytach":z==null?"Śnieg na każdej wysokości":z>top?"Deszcz po szczyty":`Śnieg powyżej ok. ${z} m`;
  s=(r<.05?"":`Do ${mm(r)} na godzinę. `)+cap(chance(maxPp(W),"do "))+"."}
 else{const g=X.filter(q=>!q.x.k).length,m=X.filter(q=>q.x.k===1).length,n=X.length;H.textContent=g===n?"Dobre warunki na szczytach":g?`Dobre warunki na ${g} z ${n} szczytów`:m?"Warunki na granicy":"Szczyty poza Twoimi limitami";
  const t=dayWhy(X.map(q=>({x:q.x})));s=g===n?"Wszystko w granicach Twoich limitów.":`Główna przeszkoda: ${t}.`}
 S.textContent=`${cap(when(hour))}. ${s}`;
 jump({temp:"Najcieplej w dzień",wind:"Najsłabszy wiatr w dzień",rain:"Najbliższe 3 suche godziny",all:"Najlepsza pora"}[layer],bestHour());return true}
function drawLegend(){const L=$("legend"),sp=(t,c)=>el("span",c,t),rampOf=()=>{const i=el("i","ramp"),S=SC[layer],a=S[0][0],b=S[S.length-1][0];i.style.background=layer==="rain"?`linear-gradient(90deg,${S.map(s=>toCss(s[1]))})`:`linear-gradient(90deg,${S.map(s=>`${toCss(s[1])} ${(s[0]-a)/(b-a)*100}%`)})`;return i},sw=(c,t)=>{const s=sp("","sea"),i=el("i","sw");i.style.background=c;s.append(i,t);return s};
 L.replaceChildren(...layer==="sun"?[sp("w chmurach"),el("i","ramp"),sp("w słońcu"),sw("","nad morzem chmur")]:layer==="temp"?[sp("−20°C"),rampOf(),sp("25°C, biały to 0°C")]:layer==="wind"?[sp("0"),rampOf(),sp("90 km/h, bez porywów")]:layer==="rain"?[sp("sucho"),rampOf(),sp("4 mm/h"),sw("repeating-linear-gradient(135deg,#fff 0 1.5px,#609bcb 1.5px 6px)","śnieg")]:KTXT.map((t,k)=>{const s=sp("","key"),i=el("i","",KSYM[k]);i.style.background=toCss(KRGB[k]);i.style.color=k===1?"":"#fff";s.append(i,t);return s}));
 $("note").hidden=layer!=="all";cloud.setOpacity(layer==="all"?.6:.8)}
function drawLayers(){const B=$("layers");if(!B.children.length)for(const k in LAYERS){const b=el("button");b.innerHTML=`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;b.append(LAYERS[k]);b.onclick=()=>setLayer(k);b.dataset.k=k;B.append(b)}for(const b of B.children)b.setAttribute("aria-pressed",b.dataset.k===layer);drawLegend()}
function setLayer(k){layer=k;if(map.hasLayer(sat))map.removeLayer(sat);if(!map.hasLayer(cloud))cloud.addTo(map);refresh();ensure()}

/* ---------- ustawienia ---------- */
const limText=()=>`wiatr do ${lim.wind} km/h, odczuwalna od ${dec(lim.chill,0)}°C, opady do ${dec(lim.rain,1)} mm/h, ${lim.sun?`słońce od ${lim.sun}%`:"słońce dowolne"}`;
function saveSettings(){try{localStorage.setItem("ustawienia",JSON.stringify(settings))}catch(e){flash("Przeglądarka nie pozwala zapisać ustawień. Zadziałają do zamknięcia karty.")}}
function fillSettings(s){$("s-region").value=s.region;if(!$("s-region").value)$("s-region").value=HOME0;$("s-layer").value=s.layer;for(const k in LIM0)$("s-"+k).value=s.lim[k];outSettings()}
function outSettings(){const v=k=>+$("s-"+k).value;$("o-wind").textContent=v("wind")+" km/h";$("o-chill").textContent=dec(v("chill"),0)+"°C";$("o-rain").textContent=dec(v("rain"),1)+" mm/h";$("o-sun").textContent=v("sun")?v("sun")+"%":"nie wymagam"}
function openSettings(){fillSettings(settings);$("settings").showModal()}
function setupSettings(){
 for(const r of REGIONS)$("s-region").append(new Option(r[0],r[0]));$("s-region").append(new Option("Obecny widok mapy","@"));if(settings.view)$("s-region").append(new Option("Zapisany widok mapy","@old"));
 for(const k in LAYERS)$("s-layer").append(new Option(LAYERS[k],k));for(const k in LIM0)$("s-"+k).oninput=outSettings;
 for(const b of document.querySelectorAll("[data-settings]"))b.onclick=openSettings;
 $("s-cancel").onclick=()=>$("settings").close();$("s-reset").onclick=()=>fillSettings({region:HOME0,layer:"sun",lim:LIM0});
 $("s-form").onsubmit=e=>{e.preventDefault();const r=$("s-region").value;
  if(r==="@"){const c=map.getCenter();settings.view=[+c.lat.toFixed(4),+c.lng.toFixed(4),map.getZoom()];settings.region="@old";if(![...$("s-region").options].some(o=>o.value==="@old"))$("s-region").append(new Option("Zapisany widok mapy","@old"))}else settings.region=r;
  settings.layer=$("s-layer").value;for(const k in LIM0)lim[k]=+$("s-"+k).value;$("settings").close();saveSettings();flash("Ustawienia zapisane.");refresh();if($("compare").open)drawCompare()}}

/* ---------- gdzie jechać: jeden szczyt odniesienia na pasmo ---------- */
const refs=new Map();let refBusy=false,refT,refTries=0;
const refPeak=i=>{const p=PEAKS.find(p=>p[0]===REGIONS[i][4]);return{name:p[0],lat:p[1],lon:p[2],ele:p[3]}};
async function ensureRefs(force){clearTimeout(refT);
 if(!refs.size)try{const s=JSON.parse(localStorage.getItem("pasma1")||"null");if(s?.day===today)s.n.forEach((n,i)=>refs.set(i,n))}catch(e){}
 const ok=[...refs.values()].length===REGIONS.length&&[...refs.values()].every(n=>Date.now()<n.exp&&Date.now()<n.w.exp);if(ok&&!force||refBusy)return drawCompare();
 refBusy=true;drawCompare();const st={},pts=REGIONS.map((_,i)=>{const p=refPeak(i);return{key:"R"+i,lat:p.lat,lon:p.lon}});let msg="";
 try{const floors=await Promise.all(pts.map(p=>valleyFloor(p.lat,p.lon))),A=await pull(pts,force,st),W=await pull(pts,force,st,wxVars);
  if(!A[Object.keys(MODELS).indexOf("gfs")]||!W.some(Boolean))throw new Error("brak danych");
  pts.forEach((p,i)=>{const n=baseNode(p,i,A,floors[i],expiry(A,st));n.w=wxNode(W,Object.keys(MODELS),i,expiry(W,st));refs.set(i,n)});lut.clear();wlut.clear();
  try{localStorage.setItem("pasma1",JSON.stringify({day:today,n:[...refs.values()]}))}catch(e){}}
 catch(e){msg=errText(st)}
 if(st.limit||!msg&&(st.wait||st.old))refT=setTimeout(()=>{if($("compare").open)ensureRefs()},later(st,refTries++));else refTries=0;
 refBusy=false;drawCompare(msg)}
function drawCompare(msg){const T=$("ctable"),X=$("chead"),g=refBusy?"":gapText(lacking([...refs.values()],"all"));T.replaceChildren();$("cgap").textContent=g;$("cgap").hidden=!g;$("climits").textContent=`Limity: ${limText()}.`;
 if(refs.size<REGIONS.length){X.textContent=msg||(refBusy?"Sprawdzam wszystkie pasma…":"Brak prognozy dla pasm.");return}
 const rows=REGIONS.map((r,i)=>{const p=refPeak(i),ns=[[refs.get(i),1]];return{r,i,p,d:Array.from({length:DAYS},(_,d)=>dayRun(ns,p,d))}});
 const sum=(r,f)=>r.d.reduce((a,x)=>a+x[f],0);rows.sort((a,b)=>sum(b,"good")-sum(a,"good")||sum(b,"mid")-sum(a,"mid"));
 let best=null;for(const r of rows)r.d.forEach((x,d)=>{const q=x.g?x.g.b-x.g.a+x.hs.reduce((a,y)=>a+(y.x.sun??0),0)/x.hs.length:0;if(q&&(!best||q>best.q))best={q,r,d,x}});
 X.textContent=msg||(refBusy?"Odświeżam prognozę pasm…":best?`Najlepiej: ${best.r.r[0]}, ${dayName(best.d).toLowerCase()}, dobrze od ${best.x.g.a} do ${best.x.g.b}.`:"Żadne pasmo nie mieści się w Twoich limitach. Sprawdź, co przeszkadza, albo zmień limity.");
 const h=el("tr");h.append(el("th","","Pasmo i szczyt odniesienia"));for(let d=0;d<DAYS;d++)h.append(el("th","",dayName(d)));const H=el("thead");H.append(h);const B=el("tbody");T.append(H,B);
 for(const{r,i,p,d:D}of rows){const tr=el("tr"),th=el("th","",r[0]);th.scope="row";th.append(el("small","",`${p.name}, ${p.ele} m`));tr.append(th);
  D.forEach((x,d)=>{const td=el("td");tr.append(td);const dd=el("span","d",dayDate(d).replace(" ","\n"));if(!x.hs.length){td.append(dd,el("span","past",d?"brak danych":"już po dniu"));return}
   const b=el("button",best&&best.r.i===i&&best.d===d?"best":""),k=x.good?0:x.mid?1:2,s=el("i"),n=x.hs.length;s.style.background=`linear-gradient(90deg,${x.hs.map((y,q)=>`${toCss(y.x.rgb)} ${q/n*100}% ${(q+1)/n*100}%`)})`;
   const w=dayWhy(k===1?x.hs.filter(y=>y.x.k===1):x.hs),t=el("b","",KSYM[k]+" "),sm=el("small","",k?w.replace("odczuwalna","odczu\u00ADwalna"):`${x.g.a}–${x.g.b}`);if(k)t.append(KTXT[k]);else{t.append(el("span","wide","dobrze "),x.good+" h");sm.append(el("span","wide",", słońce do "+pct(Math.max(...x.hs.map(y=>y.x.sun??0)))))}b.append(dd,s,t,sm);
   b.title=`${r[0]}, ${dayName(d)}: ${k?w:`dobrze ${x.good} h`}. Pokaż na mapie.`;b.setAttribute("aria-label",b.title);
   b.onclick=()=>{$("compare").close();layer="all";hour=d*24+(x.g||x.m||{a:clamp(12,x.hs[0].h%24,23)}).a;goRegion(i);refresh();ensure()};td.append(b)});B.append(tr)}}
function setupCompare(){$("cbtn").onclick=()=>{$("compare").showModal();ensureRefs()};$("cclose").onclick=()=>$("compare").close();$("crefresh").onclick=()=>ensureRefs(true)}
