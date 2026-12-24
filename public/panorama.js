"use strict";
/* Panorama: opcjonalny widok tego samego obszaru, godziny i warstwy z boku, w skali wysokości.
   Ładowany przed app.js, korzysta z jego funkcji dopiero po starcie. */
const BANDS=5; // pasy terenu od najdalszego do najbliższego
let pano=false,south=true,scene=null,sceneSeq=0,panoAt=null;
const unpx=(x,y,z)=>{const n=256*2**z;return[Math.atan(Math.sinh(Math.PI*(1-2*y/n)))/RAD,x/n*360-180]};
const lerp=(a,b,t)=>a+(b-a)*t,mixc=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],clamp(t,0,1)));

/* ---------- teren: najwyższy punkt w każdej kolumnie i pasie ---------- */
const sceneId=()=>{const b=map.getBounds(),q=$("pano");return[b.toBBoxString(),map.getZoom(),q.clientWidth,south].join("|")};
async function buildScene(id){
 const seq=++sceneSeq,b=map.getBounds(),z=clamp(Math.round(map.getZoom()),8,12),[xa,ya]=px(b.getNorth(),b.getWest(),z),[xb,yb]=px(b.getSouth(),b.getEast(),z),jobs=[],T=new Map();
 for(let y=ya>>8;y<=yb>>8;y++)for(let x=xa>>8;x<=xb>>8;x++)jobs.push(demTile(z,x,y).then(t=>T.set(x+"_"+y,t)));
 await Promise.all(jobs);if(seq!==sceneSeq)return;
 const N=clamp(Math.round($("pano").clientWidth/2.5),80,700),ridge=Array.from({length:BANDS},()=>new Float32Array(N)),top=new Float32Array(N),where=[],low=[],nx=xb-xa,ny=yb-ya;let got=0;
 for(let y=Math.ceil(ya);y<yb;y++){const f=(y-ya)/ny,k=clamp((south?1-f:f)*BANDS|0,0,BANDS-1); // patrząc na południe, najbliżej jest północny skraj mapy
  for(let x=Math.ceil(xa);x<xb;x++){const t=T.get((x>>8)+"_"+(y>>8));if(!t)continue;got++;const e=t[(y&255)*256+(x&255)],c=clamp((x-xa)/nx*N|0,0,N-1);if(!(x%6)&&!(y%6))low.push(e);if(e>ridge[k][c])ridge[k][c]=e;if(e>top[c]){top[c]=e;where[c]=[x+.5,y+.5]}}}
 if(!got){scene={id,empty:true};return refresh()}
 for(const R of ridge)for(let c=1;c<N;c++)if(!R[c])R[c]=R[c-1]; // przy dużym zbliżeniu kolumna może nie trafić w żaden piksel
 for(let c=0;c<N;c++)if(!where[c]){where[c]=where[c-1]||where.find(Boolean);top[c]=top[c-1]||0}
 const all=[];for(const p of PEAKS){if(!b.contains([p[1],p[2]]))continue;const[X,Y]=px(p[1],p[2],z),f=(Y-ya)/ny,fx=(X-xa)/nx;all.push({name:p[0],lat:p[1],lon:p[2],ele:p[3],fx});
  const R=ridge[clamp((south?1-f:f)*BANDS|0,0,BANDS-1)],c=clamp(fx*N|0,0,N-1);for(let d=-3;d<=3;d++){const i=c+d;if(i>=0&&i<N)R[i]=Math.max(R[i],lerp(p[3],R[i],Math.abs(d)/4))} // model terenu ścina wierzchołki, a skala ma się zgadzać
  if(all.length>=60)break}
 low.sort((p,q)=>p-q);const geo=where.map(w=>unpx(w[0],w[1],z));
 scene={id,N,ridge,geo,peaks:all,floor:Math.max(0,low[low.length*.05|0]||0),top:Math.max(...ridge.map(r=>Math.max(...r))),west:b.getWest(),east:b.getEast(),north:b.getNorth(),south:b.getSouth()};refresh()}

/* ---------- chmury: prawdziwy profil z prognozy w 13 miejscach wzdłuż widoku ---------- */
function cloudCols(){const K=13,o=[];for(let i=0;i<K;i++){const g=scene.geo[Math.round(i/(K-1)*(scene.N-1))],ns=around(g[0],g[1]);o.push(ns&&column(ns,hour))}
 const ok=o.filter(Boolean);if(!ok.length)return null;return o.map((c,i)=>c||o.slice(0,i).reverse().find(Boolean)||o.slice(i).find(Boolean))}
const cloudAt=(C,f,z)=>{const q=clamp(f,0,1)*(C.length-1),i=Math.min(q|0,C.length-2);return lerp(zi(C[i],z),zi(C[i+1],z),q-i)};
const puff=(()=>{const N=64,t=Float32Array.from({length:N*N},(_,i)=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s)}),q=(a,b)=>t[((b%N+N)%N)*N+(a%N+N)%N],
 g=(x,y)=>{const X=Math.floor(x),Y=Math.floor(y),f=x-X,k=y-Y,u=f*f*(3-2*f),v=k*k*(3-2*k);return lerp(lerp(q(X,Y),q(X+1,Y),u),lerp(q(X,Y+1),q(X+1,Y+1),u),v)};return(x,y)=>g(x,y)*.6+g(x*2.3+7,y*2.3)*.3+g(x*5+3,y*5)*.1})();
function cloudImg(C,A,lit){const w=240,h=100,o=document.createElement("canvas");o.width=w;o.height=h;const g=o.getContext("2d"),im=g.createImageData(w,h),base=mixc([84,97,134],[246,249,252],lit);
 for(let y=0;y<h;y++){const z=A.z1-(A.z1-A.z0)*(y+.5)/h;for(let x=0;x<w;x++){const n=puff(x/18,y/8)-.5,fx=(x+.5)/w,c=cloudAt(C,south?1-fx:fx,Math.max(0,z+n*90)),a=clamp((c+n*.16-.12)/.75,0,1),i=(y*w+x)*4;
  for(let j=0;j<3;j++)im.data[i+j]=base[j]+n*22;im.data[i+3]=a*240}}g.putImageData(im,0,0);return o}

/* ---------- rysunek ---------- */
function drawPano(){const box=$("pano");box.hidden=!pano;$("mapwrap").classList.toggle("pano",pano);$("panobtn").setAttribute("aria-pressed",pano);$("panodir").hidden=!pano;panoAt=null;if(!pano)return;
 $("panodir").lastChild.textContent=south?"Widok na południe":"Widok na północ";
 const id=sceneId();if(scene?.id!==id){if(drawPano.id!==id){drawPano.id=id;buildScene(id)}if(!scene)return}
 const W=box.clientWidth,H=box.clientHeight,R=devicePixelRatio||1,cv_=$("panocv"),lab=$("panol"),had=lab.contains(document.activeElement);lab.replaceChildren();if(!W||!H)return;cv_.width=W*R;cv_.height=H*R;const g=cv_.getContext("2d");g.scale(R,R);
 if(scene.empty){g.fillStyle="#51645e";g.textAlign="center";g.font="15px 'Sofia Sans','Segoe UI',sans-serif";g.fillText("Nie udało się wczytać terenu. Przesuń mapę albo spróbuj za chwilę.",W/2,H/2);return}
 const rows=H<240?1:H<330?2:3,rowH=42,yTop=rows<2?72:Math.min(H*.62,52+rows*rowH),z0=Math.max(0,Math.floor((scene.floor-100)/100)*100),yB=H-24,z1=z0+(scene.top-z0)*yB/(yB-yTop),A={z0,z1},Y=z=>yB-yB*(z-z0)/(z1-z0),N=scene.N,sx=f=>(south?1-f:f)*W;
 const mid={lat:(scene.north+scene.south)/2,lon:(scene.west+scene.east)/2},sun=sunPos(mid.lat,mid.lon,hour+.5),lit=clamp((sun.alt+7)/12,0,1),dusk=clamp(1-Math.abs(sun.alt)/7,0,1),ns=around(mid.lat,mid.lon),o=at(ns,scene.top+150,hour),clear=o?o.sun:.5;
 const up=mixc([38,52,88],mixc([176,190,204],[112,178,226],clear),lit),lo=mixc(mixc([98,112,150],mixc([222,228,233],[230,243,251],clear),lit),[246,190,140],dusk*.7),G=g.createLinearGradient(0,0,0,yB);G.addColorStop(0,toCss(up));G.addColorStop(1,toCss(lo));g.fillStyle=G;g.fillRect(0,0,W,H);
 if(south&&sun.alt>-.8&&sun.az>85&&sun.az<275){const x=(sun.az-85)/190*W,y=lerp(yTop,34,clamp(sun.alt/50,0,1)),q=g.createRadialGradient(x,y,0,x,y,110);q.addColorStop(0,`rgba(255,226,140,${.9*clear})`);q.addColorStop(1,"rgba(255,226,140,0)");g.fillStyle=q;g.fillRect(0,0,W,H);g.globalAlpha=clamp(clear*1.4,.12,1);g.beginPath();g.arc(x,y,20,0,7);g.fillStyle="#f7b718";g.fill();g.globalAlpha=1}
 const C=cloudCols(),img=C&&cloudImg(C,A,lit);g.imageSmoothingQuality="high";const far=mixc([62,74,112],[158,182,204],lit),near_=mixc([20,32,42],[36,72,63],lit);
 for(let k=0;k<BANDS;k++){const r=scene.ridge[k];g.beginPath();g.moveTo(0,H);for(let i=0;i<=N;i++){const c=clamp(south?N-1-i:i,0,N-1);g.lineTo(W*i/N,Y(r[c]))}g.lineTo(W,H);g.fillStyle=toCss(mixc(far,near_,(k/(BANDS-1))**.8));g.fill();if(img){g.globalAlpha=k===BANDS-1?.8:.34;g.drawImage(img,0,0,W,yB)}g.globalAlpha=1}
 g.fillStyle=toCss(near_);g.fillRect(0,yB,W,H-yB);
 // skala wysokości
 g.font="600 13px 'Sofia Sans','Segoe UI',sans-serif";g.textBaseline="middle";g.textAlign="left";const st=[50,100,200,500,1000].find(q=>Y(0)-Y(q)>=34)||1000,halo=(t,x,y)=>{g.lineWidth=3.5;g.lineJoin="round";g.strokeStyle="rgba(255,255,255,.9)";g.strokeText(t,x,y);g.fillStyle="#17332c";g.fillText(t,x,y)};
 for(let z=Math.ceil((z0+1)/st)*st;z<=scene.top+st*.6;z+=st){if(Y(z)<yTop-30||Y(z)>yB-8)continue;g.fillStyle="rgba(23,51,44,.16)";g.fillRect(0,Y(z),W,1);halo(z+" m",8,Y(z))}
 const m=layer==="sun"?viewMean(hour):null,line=m&&sunLine(m);if(line!=null&&line>z0&&Y(line)>yTop-34){g.strokeStyle="#f2a600";g.lineWidth=2.5;g.setLineDash([9,6]);g.beginPath();g.moveTo(66,Y(line));g.lineTo(W,Y(line));g.stroke();g.setLineDash([]);g.textAlign="right";halo(`${isDay(hour)?"słońce":"czyste niebo"} od ${line} m`,W-10,Y(line)-11)}
 g.textAlign="left";const yc=W<600?H-60:yB-12;halo(south?"wschód":"zachód",70,yc);g.textAlign="right";halo(south?"zachód":"wschód",W-10,yc);
 // szczyty: podpis nad granią, znacznik na dokładnej wysokości
 const P=scene.peaks.filter(p=>!same(p,sel));if(sel&&sel.lat<scene.north&&sel.lat>scene.south&&sel.lon>scene.west&&sel.lon<scene.east)P.unshift({...sel,fx:(sel.lon-scene.west)/(scene.east-scene.west)});
 g.font="700 14px 'Sofia Sans','Segoe UI',sans-serif";const used=[],max=W<600?6:14;
 for(const p of P){if(used.length>=max)break;const v=val(around(p.lat,p.lon),p.ele,hour),x=sx(p.fx),l2=`${Math.round(p.ele)} m`+(v?`, ${v.txt}`:""),w=Math.max(g.measureText(p.name).width,g.measureText(l2).width)+18,on=same(p,sel);if(!on&&(x<w/2+4||x>W-w/2-4))continue;const lx=clamp(x,w/2+4,W-w/2-4);
  for(let r=0;r<rows;r++){const y=yTop-22-(r+1)*rowH;if(y<50&&lx-w/2<(W<600?W:330)||y<96&&lx+w/2>W-56||y<4)continue;
   if(used.some(u=>u.r===r?Math.abs(u.lx-lx)<(u.w+w)/2+4:u.r<r?Math.abs(u.lx-x)<u.w/2+4:Math.abs(u.x-lx)<w/2+4))continue;used.push({p,v,x,lx,w,r,y,l2,on});break}
  if(on&&!used.length)used.push({p,v,x,lx:clamp(lx,Math.min(334,W-60-w)+w/2,W-60-w/2),w,r:0,y:yTop-22-rowH,l2,on})} // wybrane miejsce zawsze ma podpis, najwyżej obok przycisków
 for(const u of used){const y=Y(u.p.ele);g.strokeStyle=lit>.4?"#17332c":"#fff";g.lineWidth=u.on?2.5:1.2;g.beginPath();g.moveTo(clamp(u.x,u.lx-u.w/2+9,u.lx+u.w/2-9),u.y+36);g.lineTo(u.x,y);g.stroke();g.beginPath();g.arc(u.x,y,u.on?7.5:6,0,7);g.fillStyle=u.v?toCss(u.v.rgb):"#fff";g.fill();g.lineWidth=4;g.strokeStyle="#fff";g.stroke();g.lineWidth=1.8;g.strokeStyle="#17332c";g.stroke();
  const b=el("button");b.append(el("b","",u.p.name),el("span","",u.l2));b.style.left=u.lx+"px";b.style.top=u.y+"px";b.setAttribute("aria-pressed",u.on);if(u.v)b.title=`${u.p.name}: ${u.v.txt}. ${say_(u.v)}`;b.onclick=()=>{const{fx,...p}=u.p;select(p)};lab.append(b)}
 if(had)lab.querySelector("[aria-pressed=true]")?.focus();
 panoAt=(x,y)=>{const f=south?1-x/W:x/W,g=scene.geo[clamp(f*N|0,0,N-1)],z=clamp(z0+(z1-z0)*(yB-y)/yB,0,(NZ-1)*STEP);return{lat:g[0],lon:g[1],z}}}

/* ---------- obsługa ---------- */
function setupPano(){const box=$("pano"),cvs=$("panocv"),tip=$("tip");let d=null,wheel=0;
 $("panobtn").onclick=()=>{pano=!pano;drawPano.id="";if(scene?.empty)scene=null;refresh()};$("panodir").onclick=()=>{south=!south;refresh()};
 cvs.addEventListener("pointerdown",e=>{d={x:e.clientX,x0:e.clientX,go:false};cvs.setPointerCapture(e.pointerId)});
 cvs.addEventListener("pointermove",e=>{if(d){if(Math.abs(e.clientX-d.x0)>5)d.go=true;tip.hidden=true;const s=e.clientX-d.x;if(d.go&&s){d.x=e.clientX;aim=null;$("region").value="";map.panBy([south?s:-s,0],{animate:false})}return}
  const r=cvs.getBoundingClientRect(),q=panoAt?.(e.clientX-r.left,e.clientY-r.top),ns=q&&around(q.lat,q.lon),o=at(ns,q?.z,hour);if(!o)return tip.hidden=true;const w=layer==="sun"?null:wAt(ns,q.z,hour);
  tip.textContent=`${Math.round(q.z)} m, ${when(hour)}\nchmury ${pct(o.c)}\n${isDay(hour)?"szansa na słońce":"czyste niebo"} ${pct(o.sun)}`+(w?`\n${deg(w.t)}, odczuwalna ${deg(w.ch)}\nwiatr ${kmh(w.s)}, ${compassDeg(w)}\n${wetTxt(w)}`:"");tip.hidden=false;tip.style.left=Math.min(e.clientX+14,innerWidth-tip.offsetWidth-8)+"px";tip.style.top=Math.max(4,e.clientY-tip.offsetHeight-10)+"px"});
 cvs.addEventListener("pointerleave",()=>tip.hidden=true);cvs.addEventListener("pointercancel",()=>d=null);
 cvs.addEventListener("pointerup",async e=>{const was=d;d=null;if(!was||was.go||!panoAt)return;const r=cvs.getBoundingClientRect(),q=panoAt(e.clientX-r.left,e.clientY-r.top),z=await demAt(q.lat,q.lon);if(z==null)return flash("Nie udało się odczytać wysokości tego miejsca. Kliknij jeszcze raz.");tip.hidden=true;select({name:"Wybrane miejsce",lat:q.lat,lon:q.lon,ele:Math.max(0,z)})}); // grań w klikniętej kolumnie
 box.addEventListener("wheel",e=>{e.preventDefault();if(Date.now()-wheel<250||!e.deltaY)return;wheel=Date.now();e.deltaY<0?map.zoomIn():map.zoomOut()},{passive:false})}
