"use strict";
// Uruchomienie: node --test
// Skrypty strony działają tu w osobnym kontekście, z ustalonym zegarem i podstawionym fetch. Z app.js bierzemy część przed mapą i nazwy dni.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=f=>fs.readFileSync(path.join(__dirname,"../public",f),"utf8");
const cut=(s,a,b)=>{const i=a?s.indexOf(a):0,j=s.indexOf(b,i);assert.ok(i>=0&&j>i,`brak znacznika: ${a} / ${b}`);return s.slice(i,j)};

function load(now,respond){
 const T=Date.parse(now),urls=[];
 class FakeDate extends Date{constructor(...a){a.length?super(...a):super(T)}static now(){return T}}
 const ctx={console,Intl,setTimeout,clearTimeout,Date:FakeDate,location:{protocol:"http:"},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  fetch:async(u,o)=>{urls.push(u);const a=respond(new URL(u,"http://x/").searchParams,o);return a instanceof Response?a:new Response(JSON.stringify(a),{status:200})}};
 vm.createContext(ctx);const app=read("app.js");
 vm.runInContext([read("sky.js"),read("layers.js"),read("snow.js"),cut(app,"","/* ---------- mapa ---------- */"),cut(app,"const fmtDay=","/* ---------- odpowiedź"),
  cut(app,"const listed=","function drawGap"),
  "globalThis.X={pull,expiry,later,errText,lacking,gapText,MODELS,nodes,off_,nk,around,getModel,wxVars,wxNode,wAt,wetTxt,chance,maxPp,kRain,lim,when,dayName,dayDate,layers,sunLine,deg,kmh,mm,pct,dry,compassDeg,snowDepth,snowSum,snowRange,cmD,cmF,setLayerName:l=>layer=l}"].join("\n"),ctx);
 return{...ctx.X,urls,T}}

const hours=(day,n=120)=>Array.from({length:n},(_,h)=>new Date(Date.parse(day)+h*36e5).toISOString().slice(0,16));
const NOON="2026-12-24T11:00:00Z",PT={lat:50.6,lon:15.6};

/* ---------- 1. doba ---------- */
test("tuż po północy pyta o daty nowego dnia, a nie o liczbę dni",async()=>{
 const a=load("2026-12-24T22:55:00Z",q=>({hourly:{time:hours(q.get("start_date"))}})),b=load("2026-12-24T23:05:00Z",q=>({hourly:{time:hours(q.get("start_date"))}}));
 await a.getModel("icon",[PT]);await b.getModel("icon",[PT]);
 const qa=new URL(a.urls[0],"http://x/").searchParams,qb=new URL(b.urls[0],"http://x/").searchParams;
 assert.deepEqual([qa.get("start_date"),qa.get("end_date"),qa.get("forecast_days")],["2026-12-24","2026-12-28",null]);
 assert.deepEqual([qb.get("start_date"),qb.get("end_date")],["2026-12-25","2026-12-29"]);
 assert.notEqual(a.urls[0],b.urls[0])}); // inny adres to inny wpis w pamięci nginx
test("odrzuca odpowiedź zaczynającą się od innego dnia",async()=>{
 const x=load("2026-12-24T23:05:00Z",()=>({hourly:{time:hours("2026-12-24")}}));
 await assert.rejects(x.getModel("icon",[PT]),/innego dnia/)});
test("prognoza nieba też używa dat i sprawdza dzień",()=>{
 const s=read("sky.js");assert.doesNotMatch(s,/forecast_days/);assert.match(s,/\$\{RANGE\}/);assert.match(s,/checkDay\(await r\.json\(\)\)/)});

/* ---------- 2. świeżość węzłów ---------- */
function grid(x,k,o){const la=.2*2**k,lo=.3*2**k,i=Math.floor(PT.lat/la+1e-9),j=Math.floor(PT.lon/lo+1e-9);
 for(const a of[i,i+1])for(const b of[j,j+1]){const key=x.nk(k,a,b);x.nodes.set(key,{key,k,...o})}}
const levels=(x)=>[...new Set(x.around(PT.lat+.05,PT.lon+.05).map(q=>q[0].k))];
test("po odświeżeniu oddalonej mapy nie wraca do przeterminowanych gęstych węzłów",()=>{
 const x=load(NOON);grid(x,0,{at:x.T-9e6,exp:0});grid(x,1,{at:x.T,exp:x.T+6e6});assert.deepEqual(levels(x),[1])});
test("przy równie świeżych danych wybiera gęstszą siatkę",()=>{
 const x=load(NOON);grid(x,1,{at:x.T,exp:x.T+6e6});grid(x,0,{at:x.T,exp:x.T+6e6});assert.deepEqual(levels(x),[0])});
test("gdy wszystko wygasło, bierze dane pobrane najpóźniej zamiast niczego",()=>{
 const x=load(NOON);grid(x,0,{at:x.T-9e6,exp:0});grid(x,1,{at:x.T-1e6,exp:0});assert.deepEqual(levels(x),[1])});
test("warstwa wiatru pomija gęste węzły bez danych o wietrze",()=>{
 const x=load(NOON),exp=x.T+6e6;grid(x,0,{at:x.T,exp});grid(x,1,{at:x.T,exp,w:{exp}});x.setLayerName("wind");assert.deepEqual(levels(x),[1])});

/* ---------- 3. brak szansy opadów ---------- */
function weather(x,rain,prob){ // jeden węzeł, te same wartości we wszystkich modelach; ARPEGE nie podaje szansy
 const f=v=>Array(120).fill(v),n={key:"t",floor:700,H:{925:f(760),850:f(1450),700:f(3000)},T:{}};
 const rs=Object.keys(x.MODELS).map(m=>{const h={};for(const v of x.wxVars(m))h[v]=f(v==="precipitation"?rain:v==="precipitation_probability"?prob:v.startsWith("temp")?-3:10);return{d:[{hourly:h}]}});
 n.w=x.wxNode(rs,Object.keys(x.MODELS),0,{exp:x.T+6e6});return[[n,1]]}
test("sam ARPEGE: szansa nieznana, a nie 0%",()=>{
 const x=load(NOON),ns=weather(x,3,90);for(const m in x.MODELS)if(m!=="arp")x.off_.add(m);
 const w=x.wAt(ns,1600,12);assert.equal(x.wetTxt(w),"śnieg 3,00 mm, szansa nieznana");assert.equal(x.kRain(w.pr,w.pp),2);assert.equal(x.kRain(0,w.pp),0)});
test("z pozostałymi modelami szansa jest średnią z tych, które ją podają",()=>{
 let x=load(NOON);assert.equal(x.wetTxt(x.wAt(weather(x,3,90),1600,12)),"śnieg 3,00 mm, szansa 90,0%");
 x=load(NOON);assert.equal(x.wetTxt(x.wAt(weather(x,0,0),1600,12)),"sucho, szansa 0,0%")});
test("największa szansa pomija braki",()=>{
 const x=load(NOON);assert.equal(x.maxPp([{pp:NaN},{pp:40}]),40);assert.equal(x.chance(x.maxPp([{pp:NaN}]),"do "),"szansa nieznana");assert.equal(x.chance(40,"do "),"szansa do 40,0%")});

/* ---------- 4. ostrzeżenie o opadach ---------- */
test("szansa od 50% daje „na granicy” przy każdym limicie",()=>{
 const x=load(NOON);for(const l of[.1,1,1.1,2,5]){x.lim.rain=l;assert.equal(x.kRain(0,50),1,`limit ${l}`);assert.equal(x.kRain(0,49),0,`limit ${l}`);assert.equal(x.kRain(l+.1,0),2,`limit ${l}`)}});

/* ---------- dni tygodnia i daty ---------- */
test("każdy dzień ma dzień tygodnia i datę",()=>{
 const x=load(NOON);assert.deepEqual([0,1,2,3,4].map(d=>x.dayName(d)),["Dziś, czw. 24.12","Jutro, pt. 25.12","sob. 26.12","niedz. 27.12","pon. 28.12"]);
 assert.equal(x.when(10),"dziś, czwartek 24.12, 10:00");assert.equal(x.when(58),"sobota 26.12, 10:00")});

/* ---------- dokładność liczb ---------- */
test("liczby mają miejsca po przecinku, bez minus zera",()=>{
 const x=load(NOON);assert.equal(x.deg(-3.26),"−3,3°C");assert.equal(x.deg(-.04),"0,0°C");assert.equal(x.kmh(37.42),"37,4 km/h");assert.equal(x.mm(.034),"0,03 mm");assert.equal(x.pct(.9237),"92,4%");
 assert.equal(x.wetTxt({pr:.03,pp:12.5,t:-2}),"sucho (0,03 mm), szansa 12,5%");assert.equal(x.compassDeg({u:-1,v:0}),"zach. (270°)")});
test("granice chmur i słońca są liczone między poziomami co 50 m",()=>{
 const x=load(NOON),c=new Float32Array(98);c.fill(1,20,25);c[19]=.25;c[25]=.25; // 950 m: 25%, 1000 m: 100%, 1200 m: 100%, 1250 m: 25%
 assert.deepEqual(Array.from(x.layers(c,500),r=>[...r]),[[970,1230]]);const s=new Float32Array(98).fill(1);s.fill(0,0,24);s[24]=.3;s[25]=.55;assert.equal(x.sunLine({sun:s}),1240);assert.equal(x.sunLine({sun:new Float32Array(98)}),null)});
test("warstwa chmur od dna doliny zaczyna się na wysokości doliny",()=>{
 const x=load(NOON),c=new Float32Array(98).fill(1);c.fill(0,20);assert.deepEqual(Array.from(x.layers(c,512),r=>[...r]),[[512,980]])});

/* ---------- śnieg ---------- */
test("świeży śnieg to suma godzin po wybranej porze, a poza prognozą nie ma liczby",()=>{
 const x=load(NOON),f=Array.from({length:120},(_,i)=>i===10?50:i>10&&i<=34?.5:0),m={f,d:Array(120).fill(.74)};
 assert.equal(x.snowSum(m,10,24),12);assert.equal(x.snowSum(m,95,24),0);assert.equal(x.snowSum(m,96,24),null);assert.equal(x.snowDepth(m,10),74);
 const gap={f:f.map((v,i)=>i>100?null:v),d:Array(120).fill(null)};assert.equal(x.snowSum(gap,90,24),null);assert.equal(x.snowDepth(gap,10),null);assert.equal(x.snowDepth(undefined,10),null)});
test("zakres śniegu pomija modele bez danych i nie zamienia ich na zero",()=>{
 const x=load(NOON);assert.equal(x.snowRange([74,null,1.2,22],x.cmD),"1–74 cm");assert.equal(x.snowRange([.7,.7],x.cmF),"0,7 cm");assert.equal(x.snowRange([0,.04],x.cmF),"0,0 cm");assert.equal(x.snowRange([null,null],x.cmD),null)});

/* ---------- niepełne dane, limit i pamięć serwera ---------- */
const LIMIT=(s=17)=>new Response(JSON.stringify({error:true,reason:"Minutely API request limit exceeded. Please try again in one minute."}),{status:429,headers:{"Retry-After":String(s)}});
const good=(q,h={})=>new Response(JSON.stringify({hourly:{time:hours(q.get("start_date"))}}),{status:200,headers:h});
test("brak jednego modelu nie blokuje reszty i jest nazwany",async()=>{
 const x=load(NOON,q=>q.get("models")==="gem_global"?LIMIT():good(q)),st={},rs=await x.pull([PT],false,st);
 assert.equal(rs.filter(Boolean).length,5);assert.equal(st.limit,"min");assert.equal(st.wait,18e3);assert.equal(x.expiry(rs,st).exp,x.T+18e3);
 const n={m:{icon:1,ukmo:1,arp:1,gfs:1,ecmwf:1}};assert.deepEqual([...x.lacking([n],"sun")],["gem"]);
 assert.match(x.gapText(["gem"]),/brakuje modelu GEM\. Spróbuję go/);assert.match(x.gapText(["ukmo","arp"]),/brakuje modeli UKMO Global i ARPEGE Europe\. Spróbuję je/);assert.equal(x.gapText([]),"");
 x.off_.add("gem");assert.deepEqual([...x.lacking([n],"sun")],[])}); // odznaczonego modelu nie brakuje
test("na warstwach pogody liczy się też komplet danych o wietrze",()=>{
 const x=load(NOON),m=Object.fromEntries(Object.keys(x.MODELS).map(k=>[k,1])),w={...m};delete w.arp;
 assert.deepEqual([...x.lacking([{m,w:{m:w}}],"wind")],["arp"]);assert.deepEqual([...x.lacking([{m,w:{m:w}}],"sun")],[])});
test("odświeżanie przy limicie zostawia prognozę z pamięci serwera",async()=>{
 const x=load(NOON,(q,o)=>o.headers["X-Refresh"]?LIMIT():good(q,{"X-Cache":"HIT"})),st={},rs=await x.pull([PT],true,st);
 assert.equal(rs.filter(Boolean).length,6);assert.equal(st.kept,true);assert.equal(st.wait,undefined)});
test("przeterminowana kopia jest pokazana od razu, a nowsza sprawdzana po chwili",async()=>{
 const x=load(NOON,q=>good(q,{"X-Cache":q.get("models")==="icon_eu"?"STALE":"HIT","X-Data-Date":"Thu, 24 Dec 2026 08:00:00 GMT"})),st={},rs=await x.pull([PT],false,st);
 assert.equal(st.old,true);assert.equal(x.expiry(rs,st).exp,x.T+8e3);assert.equal(x.later(st,0),8500)});
test("kolejne próby są coraz rzadsze, a czas z serwera jest dolną granicą",()=>{
 const x=load(NOON);assert.equal(x.later({wait:4e3},0),8500);assert.equal(x.later({wait:4e4},0),40500);assert.equal(x.later({wait:4e4},1),80500);assert.equal(x.later({wait:36e5},0),600500);
 assert.match(x.errText({limit:"min",wait:18e3}),/za 18 s/)});
