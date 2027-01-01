"use strict";
// Uruchomienie: node --test
// Obliczenia zakładki Wrocław działają tu w osobnym kontekście, z ustalonym zegarem i podstawionym fetch.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),zlib=require("node:zlib");
const root=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8"),plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} zamiast ${b}`);
function load(now,respond=()=>({}),hash=""){const T=Date.parse(now),urls=[];class FakeDate extends Date{constructor(...a){a.length?super(...a):super(T)}static now(){return T}}
 const ctx={console,Intl,setTimeout,clearTimeout,Date:FakeDate,location:{protocol:"http:",hash},URLSearchParams,Response,Blob,DecompressionStream,TextDecoder,Uint8Array,fetch:async u=>{urls.push(u);const a=respond(u);return a instanceof Response?a:new Response(JSON.stringify(a))}};
 vm.createContext(ctx);vm.runInContext([root("public/sky.js"),root("public/wro-normy.js"),root("public/wro-dane.js"),
  "globalThis.X={windAt,stormStats,atHeight,crossGrid,CROWS,uAt,zAt,parseEnsemble,ENSD,satBox,satUrl,satSees,parseSatTime,loadSatTimes,chartXY,chartTerm,loadChart,parseSonde,sondeTerms,loadSonde,modelSonde,loadModelSonde,soundingStats,levelAt,moistStep,PLV,hasSonde,zOfU,uOfZ,section,loadSection,layers,LV,wxText,skyText,visText,loadAirport,trendOf,TREND,fitRange,hourStep,ticks,tempScale,SRC,PLACE,HOME,isHome,NORMAL,TZ,readPlace,placeHash,km,pickSpots,nearStations,nearPressure,archiveStation,findPlaces,describePoint,loadDust,CITY,MK,MODELS,VARS,NORMY,SPOTS:HOMESPOTS,CLOUD,ACT0,COMMON0,today,off,doy,pull,parseForecast,parseHistory,learn,score,loadScore,blend,hourly,daily,verdict,rate,bestTime,sunChance,parseStation,mergeStations,parseSynop,parseWarnings,parseDust,parseNowcast,loadNow,pmClass,dewPoint}"].join("\n"),ctx);return{...ctx.X,urls}}
const NOW="2027-01-01T19:00:00Z",x=load(NOW);
const times=(a,n)=>Array.from({length:n},(_,i)=>new Date(Date.parse(a+"T00:00Z")+i*36e5).toISOString().slice(0,16));
const model=(f={},n=192)=>Object.fromEntries(Object.keys(x.VARS).map(k=>[k,Array.from({length:n},(_,h)=>typeof f[k]==="function"?f[k](h):f[k]??0)]));

test("prognoza z innego dnia jest odrzucana, a model bez danych pominięty",()=>{
 const H={time:times("2027-01-01",3),temperature_2m_icon_d2:[1,2,3],temperature_2m_icon_eu:[null,null,null]};assert.deepEqual(Object.keys(x.parseForecast({hourly:H})),["d2"]);
 assert.throws(()=>x.parseForecast({hourly:{...H,time:times("2026-12-31",3)}}),/innego dnia/)});
test("pomiary: wartości z prognozy MOSMIX nie udają pomiarów",()=>{
 const o=x.parseHistory("nagłówek\n2026,12,5,7,1.5,metar,80,ghcnh,0,dwd_mosmix,,,260,metar,10.8,dwd_mosmix\n2026,12,5,8,2.5,dwd_mosmix,,,0,x,,,1,x,5,metar");
 assert.deepEqual(plain(o),{t:{"2026-12-05T07:00":1.5},h:{"2026-12-05T07:00":80},w:{"2026-12-05T08:00":5}})});
test("stały błąd modelu jest odejmowany, a dokładniejszy model waży więcej",()=>{
 const time=times("2026-12-02",720),obs={t:{},h:{},w:{}},H={time};time.forEach((t,i)=>obs.t[t]=Math.sin(i/9)*5);const noise=i=>Math.sin(i*12.9898)*43758.5453%1;
 for(const m of x.MK)H[`temperature_2m_previous_day1_${x.MODELS[m].id}`]=time.map((t,i)=>obs.t[t]+(m==="arp"?-2+noise(i)*.2:noise(i+m.length*997)*2));
 const S=x.score({hourly:H},obs);near(S.t.m.arp.mean,-2,.05);assert.ok(S.t.m.arp.w>S.t.m.gfs.w*5);assert.ok(S.t.fixed<S.t.raw);assert.equal(S.h,null);
 const F={arp:model({t:0})};near(x.blend(F,S,"t",30).v,2,.1)});
test("poprawka trafia w swoją porę doby mimo zapisu pomiarów w UTC",()=>{
 const E=Array.from({length:720},(_,i)=>i%24>=12&&i%24<15?3:0),L=x.learn(E),S={t:{m:{icon:L}}},F={icon:model({t:10})};assert.equal(x.off,1);
 assert.ok(x.blend(F,S,"t",13).v<8.1);assert.ok(x.blend(F,S,"t",15).v<8.1);assert.ok(x.blend(F,S,"t",12).v>9.5);assert.ok(x.blend(F,S,"t",16).v>9.5)});
test("opad z godziny 14:00–15:00 to wartość podpisana 15:00",()=>{
 const F={icon:model({p:h=>h===15?2:0}),gfs:model({p:h=>h===15?1:0})},X=x.hourly(F,null);near(X[14].p,1.5);assert.equal(X[14].phi,2);assert.equal(X[14].wet,2);assert.equal(X[15].p,0);
 const D=x.daily(F,null,X,0);near(D.rain,1.5);assert.equal(D.rlo,1);assert.equal(D.rhi,2)});
test("opad z ostatniej godziny doby wlicza się do tej doby",()=>{const F={icon:model({p:h=>h===24?3:0})},X=x.hourly(F,null);near(x.daily(F,null,X,0).rain,3);near(x.daily(F,null,X,1).rain,0)});
test("model, który nie sięga do końca doby, nie zaniża jej sumy",()=>{const F={d2:model({t:h=>h<60?5:null,p:h=>h<60?0:null}),icon:model({t:5,p:1})},X=x.hourly(F,null),D=x.daily(F,null,X,2);assert.equal(D.models,1);near(D.rain,24)});
test("punkt rosy, norma i klasy pyłu",()=>{near(x.dewPoint(20,100),20,1e-9);near(x.dewPoint(20,50),9.3,.1);assert.equal(x.doy(0),0);assert.equal(x.NORMY.max.length,366);assert.equal(x.pmClass("pm25",13),0);assert.equal(x.pmClass("pm25",36),2);assert.equal(x.pmClass("pm10",500),5)});

const hour=o=>({h:12,g:10,a:10,p:0,wet:0,n:7,storm:0,...o}),R=o=>x.rate(hour(o),x.ACT0.rower,x.COMMON0,o.pm);
test("ocena wyjścia podaje najpoważniejszy powód",()=>{assert.equal(R({}).k,0);assert.deepEqual(plain(R({g:60,a:-3})),{k:2,why:["porywy","zimno"]});assert.equal(R({g:40}).k,1);assert.equal(R({wet:4}).k,1);assert.equal(R({storm:2}).k,2);assert.deepEqual(plain(R({pm:60})),{k:2,why:["smog"]})});
test("najlepsza pora to najdłuższy dobry ciąg między 6:00 a 22:00",()=>{
 const l=f=>Array.from({length:24},(_,h)=>({h:h+24,k:f(h)}));assert.deepEqual(plain(x.bestTime(l(h=>h<5||h>=17?0:2))),{k:0,from:41,to:46,all:false});assert.equal(x.bestTime(l(()=>0)).all,true);assert.equal(x.bestTime(l(()=>2)).k,2);assert.equal(x.bestTime(l(h=>h===9?0:1)).k,1);assert.equal(x.bestTime([]).k,null)});
test("zdanie na górze łączy niebo z opadami",()=>{const D=o=>({g:{g:20},rain:0,rhi:0,rainy:0,rn:7,snow:0,max:5,c:90,light:8,fog:0,storm:0,...o}),s=o=>{const v=x.verdict(D(o));return v.A+v.join+v.B};
 assert.equal(s({g:{g:57},rain:.4}),"wietrznie, ale prawie bez opadów");assert.equal(s({c:10}),"słonecznie i sucho");assert.equal(s({rain:7,rainy:7}),"pochmurno i deszczowo");assert.equal(s({rain:2,rainy:5,snow:2,max:1,c:50}),"słońce i chmury, ale śnieg");assert.equal(s({c:50}),"słońce i chmury, sucho")});

test("ostrzeżenia: miasto osobno, region osobno, wygasłe pominięte",()=>{
 const w=(teryt,to="2027-01-02 09:00:00")=>({nazwa_zdarzenia:"Silny wiatr",stopien:"2",obowiazuje_od:"2027-01-01 20:00:00",obowiazuje_do:to,tresc:"",prawdopodobienstwo:"80",teryt});
 const r=x.parseWarnings([w(["0264","0223"]),w(["0206","1801"]),w(["1801"]),w(["0264"],"2027-01-01 19:30:00")]);assert.equal(r.city.length,1);assert.equal(r.region.length,1);assert.equal(r.region[0].n,1);assert.equal(r.city[0].to,Date.parse("2027-01-02T08:00Z"))});
test("awaria źródła ostrzeżeń nie udaje braku ostrzeżeń",async()=>{
 assert.deepEqual(plain(x.parseWarnings({message:"Brak danych"})),{city:[],region:[]});assert.throws(()=>x.parseWarnings({error:"x"}));
 const a=load(NOW,u=>/ostrzezenia/.test(u)?new Response("<html>",{status:502}):{}),n=await a.loadNow();assert.equal(n.warn,null)});
test("stacja: czas w UTC, stare wartości odpadają, braki uzupełnia druga stacja",()=>{
 const s=(t,v)=>[{temperatura_powietrza:v,temperatura_powietrza_data:t,wilgotnosc_wzgledna:null,wilgotnosc_wzgledna_data:null}];
 assert.equal(x.parseStation(s("2027-01-01 18:20:00","3.1")).t.v,3.1);assert.equal(x.parseStation(s("2027-01-01 12:00:00","3.1")).t,null);
 assert.equal(x.mergeStations([x.parseStation(s("2027-01-01 12:00:00","1")),x.parseStation(s("2027-01-01 18:50:00","2"))]).t.v,2);assert.equal(x.parseDust({"Lista danych pomiarowych":[{Data:"2027-01-01 19:00:00","Wartość":8.3}]}).at,Date.parse("2027-01-01T18:00Z"))});
test("najbliższe godziny: początek i koniec deszczu",()=>{
 const time=["2027-01-01T20:00","2027-01-01T20:15","2027-01-01T20:30","2027-01-01T20:45","2027-01-01T21:00"],f=p=>x.parseNowcast({minutely_15:{time,precipitation:p},hourly:{time:["2027-01-01T20:00"],cloud_cover:[80]}}),t=s=>Date.parse(`2027-01-01T${s}:00Z`);
 assert.equal(f([null,null,null,null,null]),null);const r=f([0,0,.2,.1,0]);assert.equal(r.start,t("19:15"));assert.equal(r.stop,t("19:45"));assert.equal(r.c,80);assert.equal(f([0,.3,0,0,0]).start,0);assert.equal(f([0,0,0,0,0]).start,null)});
const stn=(kod,nazwa,lat,lon,ele,t="3")=>({kod_stacji:kod,nazwa_stacji:nazwa,lat:String(lat),lon:String(lon),wysokosc_npm:String(ele),temperatura_powietrza:t,temperatura_powietrza_data:t==null?null:"2027-01-01 18:50:00"}),syn=(id,p="1001.5")=>({id_stacji:id,stacja:"x",data_pomiaru:"2027-01-01",godzina_pomiaru:"18",cisnienie:p});
const LIST=[stn("351160424","WROCŁAW-STRACHOWICE",51.103,16.9,120),stn("350190566","KRAKÓW-BALICE",50.08,19.8,237),stn("250190390","KRAKÓW-OBSERWATORIUM",50.06,19.96,206,null),stn("349190625","ZAKOPANE",49.29,19.96,855),stn("349190650","KASPROWY WIERCH",49.23,19.98,1991)],SYN=["12424","12566","12625","12650"].map(i=>syn(i));
test("trafność na przełomie roku czyta dwa pliki i znosi brak jednego",async()=>{
 const a=load("2027-01-10T12:00:00Z",u=>/stacje/.test(u)?LIST:/synop/.test(u)?SYN:/historia\/2026/.test(u)?new Response(zlib.gzipSync("h\n2026,12,20,0,1,metar,,,,,,,,,,")):/historia/.test(u)?new Response("",{status:404}):{hourly:{time:times("2026-12-11",720)}}),S=await a.loadScore();
 assert.deepEqual(a.urls.filter(u=>/historia/.test(u)),["api/wro/historia/2026/12424","api/wro/historia/2027/12424"]);assert.match(a.urls.find(u=>/przeszle/.test(u)),/latitude=51.103&longitude=16.9&.*start_date=2026-12-11&end_date=2027-01-09/);assert.equal(S.t,null);assert.equal(S.station.name,"Wrocław-Strachowice")});

/* ---------- tendencja i zakres wykresów ---------- */
test("tendencja: kierunek i wielkość, a drobna zmiana to „bez zmian”",()=>{
 assert.deepEqual(plain(x.trendOf("t",3,1)),{dir:-1,by:2});assert.equal(x.trendOf("t",3,3.4).dir,0);assert.equal(x.trendOf("t",3,3.5).dir,1);assert.equal(x.trendOf("p",.2,.3).dir,1);assert.equal(x.trendOf("pr",1000,999.1).dir,0);
 assert.equal(x.trendOf("pm",null,5),null);assert.equal(x.trendOf("pm",5,undefined),null)});
test("zakres wykresów mieści się w tygodniu i ma co najmniej 6 godzin",()=>{const f=(...a)=>plain(x.fitRange(...a));
 assert.deepEqual(f(20,44),[20,44]);assert.deepEqual(f(-5,19),[0,24]);assert.deepEqual(f(160,184),[144,168]);assert.deepEqual(f(10.4,12),[10,16]);assert.deepEqual(f(-50,400),[0,168]);assert.deepEqual(f(166,167),[162,168])});
test("zero jest na osi temperatury, chyba że jest wyraźnie ciepło",()=>{
 let s=x.tempScale(2,7,2);assert.ok(s.zero&&s.lo<=-1&&s.hi>7);s=x.tempScale(-12,-4,-12);assert.ok(s.zero&&s.hi>=1&&s.lo<-12);s=x.tempScale(12,27,14);assert.ok(!s.zero&&s.lo>10);assert.ok(x.tempScale(-2,27,14).zero);
 assert.equal(x.tempScale(0,5,0).step,1);assert.equal(x.tempScale(-5,15,-5).step,2);for(const[a,b]of[[2,7],[-20,15],[-3,24]]){const q=x.tempScale(a,b,a),t=plain(x.ticks(q.lo,q.hi,q.step));assert.ok(t.includes(0));assert.ok(t.length>=5&&t.length<=20,String(t.length))}});
test("podpisy godzin rzedną, gdy zakres jest długi",()=>{assert.deepEqual([50,13.7,7,4,2].map(p=>x.hourStep(p)),[3,3,6,12,24])});

/* ---------- przekrój chmur i lotnisko ---------- */
const sect=(f,z=l=>(1000-l)*12,n=168)=>{const H={time:times("2027-01-01",n)};for(const l of x.LV){H[`geopotential_height_${l}hPa`]=H.time.map(()=>z(l));H[`cloud_cover_${l}hPa`]=H.time.map((_,h)=>f(l,h))}return H};
test("przekrój: oś wysokości jest odwracalna, a warstwa leży tam, gdzie w modelu",()=>{
 for(const z of[0,300,1500,2500,8000,12000])near(x.zOfU(x.uOfZ(z)),z,1e-6);assert.equal(x.uOfZ(-50),0);assert.equal(x.uOfZ(15000),1);
 const P=x.section(sect(l=>l===850?100:0)),L=x.layers(P[5]);assert.equal(P.length,168);assert.equal(L.length,1);assert.ok(L[0][0]>1400&&L[0][0]<1800&&L[0][1]>1800&&L[0][1]<2200,String(L));assert.equal(x.layers(P[5],50,3000).length,0);assert.deepEqual(plain(x.layers(null)),[])});
test("przekrój: brak poziomów lub godzin nie psuje reszty, a dane z innego dnia są odrzucane",()=>{
 const P=x.section(sect((l,h)=>h>=100||l===975?null:80));near(P[50][10],80);assert.equal(P[120],null);assert.throws(()=>x.section(sect(()=>null)),/bez danych/);assert.throws(()=>x.section({...sect(()=>1),time:times("2026-12-31",168)}),/innego dnia/)});
test("przekrój: gdy ICON nie odpowiada, pokazuje GFS i podaje jego nazwę",async()=>{
 const a=load(NOW,u=>/icon_seamless/.test(u)?new Response("",{status:502}):{hourly:sect(()=>40)}),r=await a.loadSection();assert.equal(r.name,"GFS");near(r.p[0][0],40)});
test("METAR i TAF po polsku, a nieznany skrót zostaje bez zmian",()=>{
 assert.equal(x.wxText("-SHRA"),"słaby przelotny opad: deszcz");assert.equal(x.wxText("+TSRA"),"burza, silny opad: deszcz");assert.equal(x.wxText("RASN BR"),"deszcz i śnieg, zamglenie");assert.equal(x.wxText("FZFG"),"marznąca mgła");assert.equal(x.wxText("-FZDZ"),"słaby marznący opad: mżawka");assert.equal(x.wxText("XXYY"),"XXYY");assert.equal(x.wxText(null),"");
 assert.equal(x.skyText([],"METAR EPWR 011930Z 12015KT CAVOK"),"bez chmur poniżej 1500 m");assert.equal(x.skyText([{cover:"BKN",base:3000,type:"CB"}]),"przewaga chmur od 910 m (burzowe)");assert.equal(x.skyText([{cover:"NSC",base:null}]),"bez istotnych chmur");assert.equal(x.skyText([],"AUTO 9999 NCD"),"bez chmur");
 assert.deepEqual(["6+","10+",10,1.86,5,"",null].map(v=>x.visText(v)),["ponad 10 km","ponad 10 km","ponad 10 km","3000 m","8 km","",""])});
test("lotnisko: najbliższe do 100 km, z TAF albo bez",async()=>{
 const M=[{icaoId:"DALE",lat:51.2,lon:17.1},{icaoId:"BLIZ",lat:50.5,lon:16.1}],a=load(NOW,u=>/metar/.test(u)?M:new Response(null,{status:204}),"#lat=50.4&lon=16&h=300"),r=await a.loadAirport();assert.equal(r.m.icaoId,"BLIZ");assert.equal(r.taf,null);assert.ok(a.urls.some(u=>/wro\/taf\?.*ids=BLIZ/.test(u)));
 assert.equal(await load(NOW,()=>new Response(null,{status:204}),"#lat=30&lon=-40").loadAirport(),null);const h=load(NOW,()=>[{icaoId:"EPWR",lat:51.1,lon:16.9}]);assert.equal((await h.loadAirport()).taf.icaoId,"EPWR");assert.ok(h.urls.every(u=>/ids=EPWR/.test(u)))});

/* ---------- miejsce wybrane doraźnie ---------- */
test("miejsce wraca z adresu, a zły adres otwiera Wrocław",()=>{
 const p={name:"Łódź & <b>okolice</b> #1",lat:51.77058,lon:19.47395,ele:213.4,tz:"Europe/Warsaw"};assert.deepEqual(plain(x.readPlace(x.placeHash(p))),{...p,lat:51.771,lon:19.474,ele:213});
 for(const h of["","#","#lat=abc&lon=1","#lat=95&lon=1","#lat=&lon=","#lon=5"])assert.equal(x.readPlace(h),x.HOME);assert.equal(x.readPlace("#lat=1&lon=2&tz=Mars/Baza").tz,"Europe/Warsaw");assert.equal(x.readPlace("#lat=1&lon=2").name,"1, 2")});
test("inna strefa: doba liczy się według czasu na miejscu, a IMGW według polskiego",()=>{
 const a=load("2027-01-01T04:30:00Z",undefined,"#lat=40.71&lon=-74&h=10&tz=America/New_York&n=Nowy+Jork");assert.equal(a.today,"2026-12-31");assert.equal(a.off,-5);assert.equal(a.isHome,false);assert.equal(a.NORMAL,false);assert.equal(load(NOW,undefined,"#lat=27.7&lon=85.3&tz=Asia/Kathmandu").off,5.75);
 assert.equal(load(NOW,undefined,"#lat=54.1&lon=22.9&tz=Europe/Vilnius").parseDust({"Lista danych pomiarowych":[{Data:"2027-01-01 19:00:00","Wartość":1}]}).at,Date.parse("2027-01-01T18:00Z"))});
test("norma temperatury dotyczy tylko okolic Wrocławia",()=>{const f={icon:model({t:5})},n=h=>{const a=load(NOW,undefined,h);return a.daily(f,null,a.hourly(f,null),0).norm};assert.ok(n("")>0);assert.ok(n("#lat=51.05&lon=17.1&h=125")>0);assert.equal(n("#lat=50.06&lon=19.94&h=219"),null)});
test("pomiary bierze najbliższa stacja na podobnej wysokości, która ma świeże dane",()=>{
 const k={lat:50.061,lon:19.937,ele:219},r=x.nearStations(LIST,k);assert.deepEqual(plain(r.map(s=>s.name)),["Kraków-Balice"]);near(r[0].km,10,1);
 assert.deepEqual(plain(x.nearStations(LIST,{lat:49.232,lon:19.982,ele:1987}).map(s=>s.name)),["Kasprowy Wierch"]);assert.equal(x.nearStations(LIST,{lat:54,lon:18,ele:10}).length,0)});
test("archiwum i ciśnienie: numer WMO z kodu stacji, ciśnienie nie ze szczytów",()=>{
 assert.equal(x.archiveStation(LIST,SYN,{lat:50.061,lon:19.937,ele:219}).wmo,"12566");assert.equal(x.archiveStation(LIST,SYN,{lat:49.232,lon:19.982,ele:1987}).wmo,"12650");assert.equal(x.archiveStation(LIST,SYN,{lat:49.25,lon:20,ele:1400}),null);
 assert.equal(x.nearPressure(LIST,SYN,{lat:49.232,lon:19.982,ele:1987}),null);assert.equal(x.nearPressure(LIST,SYN,{lat:50.061,lon:19.937,ele:219}).pr,1001.5)});
test("ostrzeżenia dotyczą powiatu wybranego miejsca",async()=>{
 const w=t=>({nazwa_zdarzenia:"Silny wiatr",stopien:"1",obowiazuje_od:"2027-01-01 20:00:00",obowiazuje_do:"2027-01-02 09:00:00",tresc:"",teryt:t}),go=r=>load(NOW,u=>/powiat/.test(u)?new Response(r):/ostrzezenia/.test(u)?[w(["1261"]),w(["1218"]),w(["0264"])]:{},"#lat=50.06&lon=19.94").loadNow().then(n=>n.warn);
 const a=await go("0\n1261|powiat Kraków|małopolskie\n");assert.equal(a.city.length,1);assert.equal(a.region.length,1);assert.equal(a.woj,"małopolskie");assert.equal((await go("-1 brak wyników")).abroad,true);assert.equal(await go("<html>awaria"),null);
 const far=load(NOW,()=>({}),"#lat=40.7&lon=-74");assert.equal((await far.loadNow()).warn.abroad,true);assert.ok(!far.urls.some(u=>/powiat/.test(u)))});
test("pył: omija stanowiska ręczne i stacje bez pomiaru pyłu",async()=>{
 const g=(id,lat)=>({"Identyfikator stacji":id,"Nazwa stacji":"S"+id,"WGS84 φ N":String(lat),"WGS84 λ E":"17.03"}),q=(id,c)=>({"Identyfikator stanowiska":id,"Wskaźnik - kod":c}),v={"Lista danych pomiarowych":[{Data:"2027-01-01 19:00:00","Wartość":9}]};
 const a=load(NOW,u=>/gios/.test(u)?{"Lista stacji pomiarowych":[g(3,51.2),g(1,51.12),g(2,51.15),g(4,52)]}:/stanowiska\/1/.test(u)?{"Lista stanowisk pomiarowych dla podanej stacji":[q(10,"NO2")]}:/stanowiska\/2/.test(u)?{"Lista stanowisk pomiarowych dla podanej stacji":[q(20,"PM10"),q(21,"PM10"),q(22,"PM2.5")]}:/stanowiska\/3/.test(u)?{"Lista stanowisk pomiarowych dla podanej stacji":[q(30,"PM2.5")]}:/pyl\/20/.test(u)?new Response("",{status:400}):v),r=await a.loadDust();
 assert.deepEqual(plain(r.map(s=>[s.id,s.pm25?.v??null,s.pm10?.v??null])),[[2,9,9],[3,9,null]]);assert.ok(!a.urls.some(u=>/stanowiska\/4/.test(u)))});
test("szczyty do porównania: najbliższy i najwyższe, zawsze wyżej niż miejsce",()=>{
 const P=[["Mały",50.1,20,400],["Bliski",49.9,20,600],["Średni",49.6,20,1700],["Wielki",49.2,20,2600],["Daleki",47,20,3000]];assert.deepEqual(plain(x.pickSpots(P,{name:"K",lat:50.06,lon:19.94,ele:219}).map(s=>s.name)),["K","Bliski","Średni","Wielki"]);assert.equal(x.pickSpots(P,{name:"G",lat:54.3,lon:18.6,ele:5}).length,0)});
test("punkt z mapy działa bez nazwy i zawija długość geograficzną",async()=>{
 const a=load(NOW,u=>/nazwa/.test(u)?new Response("",{status:503}):{elevation:12,timezone:"Asia/Tokyo"}),p=await a.describePoint(35.68123,139.7-360);assert.deepEqual(plain(p),{name:"35,681° 139,7°",lat:35.681,lon:139.7,ele:12,tz:"Asia/Tokyo"});
 const b=load(NOW,u=>/nazwa/.test(u)?{address:{suburb:"Górka",town:"Sobótka"}}:{elevation:200,timezone:"Europe/Warsaw"});assert.equal((await b.describePoint(50.9,16.7)).name,"Górka, Sobótka")});

test("odmowa z powodu równoczesnych zapytań jest ponawiana",async()=>{let n=0;const a=load(NOW,()=>n++?{ok:1}:new Response("Too many concurrent requests",{status:429}));assert.equal((await a.pull("prognoza")).status,200);assert.equal(n,2)});

test("szansa na słońce poza miastem jest taka sama jak na mapie gór",()=>{
 const app=root("public/app.js"),ctx={console,Intl,Date,setTimeout,clearTimeout,location:{protocol:"http:"},localStorage:{getItem:()=>null,setItem(){},removeItem(){}}};vm.createContext(ctx);
 vm.runInContext([root("public/sky.js"),root("public/layers.js"),root("public/snow.js"),app.slice(0,app.indexOf("/* ---------- mapa ---------- */")),"globalThis.A={MODELS,at}"].join("\n"),ctx);const{MODELS,at}=ctx.A;
 assert.deepEqual(plain(Object.fromEntries(Object.entries(x.CLOUD).map(([m,c])=>[m,[c[0],c[1],c[2]||1]]))),plain(Object.fromEntries(Object.entries(MODELS).map(([m,M])=>[m,[M.id,M.lv,M.wt||1]]))));
 let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
 for(const p of x.SPOTS)for(let k=0;k<25;k++){const M={},n={key:p.name+k,floor:p.floor,m:{},H:{},T:{},W:{}};
  for(const m in MODELS){const lv=MODELS[m].lv,low=[rnd()*100|0],mid=[rnd()*100|0],high=[rnd()*100|0],c=lv.map(()=>[rnd()<.4?0:rnd()*100|0]);n.m[m]={low,mid,high,c};M[m]={cloud_cover_low:low,cloud_cover_mid:mid,cloud_cover_high:high};lv.forEach((l,i)=>M[m][`cloud_cover_${l}hPa`]=c[i])}
  for(const l of MODELS.gfs.lv){const H=[Math.round(44330*(1-(l/1013)**.19))];n.H[l]=H;M.gfs[`geopotential_height_${l}hPa`]=H}
  near(x.sunChance(M,p,0),at([[n,1]],p.ele,0).sun,1e-5)}});
/* ---------- mapa synoptyczna i skew-T ---------- */
const HEAD="time,longitude,latitude,pressure_hPa,geopotential height_m,temperature_C,dew point temperature_C,ice point temperature_C,relative humidity_%,humidity wrt ice_%,mixing ratio_g/kg,wind direction_degree,wind speed_m/s";
const sonde=(T,D=t=>t-5)=>{const r=[];for(let z=120;z<16000;z+=30){const p=1000*Math.exp(-z/7800),t=T(z);r.push(`2027-01-01 11:16:00, 16.9,51.1, ${p.toFixed(1)}, ${z}, ${t.toFixed(2)}, ${D(t,z).toFixed(2)}, 0, 50, 50, 1,225, 9.7`)}return[HEAD,...r].join("\n")};
test("mapa: Wrocław leży tam, gdzie jego stacja na mapie DWD, a termin wynika z czasu publikacji",()=>{
 const[a,b]=x.chartXY(51.11,17.03);near(a,3075,6);near(b,1700,6);const[c,d]=x.chartXY(50,10);near(c,2791,2);near(d,1790,4);assert.equal(x.chartXY(-34,151),null);assert.equal(x.chartXY(40.7,-110),null);
 for(const[t,w]of[["2027-01-01T20:08:57Z","18"],["2027-01-02T00:59:51Z","00"],["2027-01-01T07:22:26Z","06"],["2027-01-01T14:36:58Z","12"]])assert.equal(new Date(x.chartTerm(Date.parse(t))).toISOString().slice(11,13),w)});
test("sondaż: bierze ostatni gotowy termin, a gdy serwer jest zajęty, próbuje ponownie",async()=>{
 const T=s=>plain(x.sondeTerms(Date.parse(s)).map(t=>new Date(t).toISOString().slice(0,13)));assert.deepEqual(T("2027-01-01T12:20:00Z"),["2027-01-01T12","2027-01-01T00","2026-12-31T12"]);assert.equal(T("2027-01-01T12:05:00Z")[0],"2027-01-01T00");
 const a=load(NOW,u=>/01-01\/12/.test(u)?new Response("",{status:400}):new Response(sonde(z=>10-z/150))),r=await a.loadSonde();assert.equal(new Date(r.term).toISOString(),"2027-01-01T00:00:00.000Z");assert.equal(r.at,Date.parse("2027-01-01T11:16Z"));assert.deepEqual(a.urls.map(u=>u.slice(-13)),["2027-01-01/12","2027-01-01/00"]);
 let n=0;const b=load(NOW,()=>n++?new Response(sonde(z=>10-z/150)):new Response("",{status:503}));assert.equal(new Date((await b.loadSonde()).term).toISOString(),"2027-01-01T12:00:00.000Z");
 assert.throws(()=>x.parseSonde("<html>awaria"),/innym formacie/);assert.throws(()=>x.parseSonde(sonde(z=>5).split("\n").slice(0,40).join("\n")),/niepełny/)});
test("profil: izoterma zero, inwersja, podstawa chmur i energia dla burz",()=>{
 const S=(T,D)=>x.soundingStats(x.parseSonde(sonde(T,D)).L),a=S(z=>10-.0065*(z-120));near(a.zero[0],120+10/.0065,5);assert.equal(a.inv,null);near(a.lcl.z,840,60);assert.ok(a.cape<5);
 const inv=S(z=>z<400?-4+(z-120)/70:-(z-400)*.0065);near(inv.inv.dt,4,.15);near(inv.inv.lo,120,1);near(inv.inv.hi,400,35);assert.equal(S(z=>-2-.0065*z).zero.length,0);
 const hot=S(z=>z<11000?30-.0075*(z-120):-51.6,(t,z)=>z<1500?Math.min(t,20):t-8);assert.ok(hot.cape>1500&&hot.cape<6000,String(hot.cape));assert.ok(hot.pw>25&&hot.pw<60);
 let t=20;for(let p=1000;p>500;p-=5)t=x.moistStep(t,p,p-5);near(t,-8.4,.4)});
test("profil z modelu: poziomy pod ziemią odpadają, a sondaż jest tylko w pobliżu stacji",async()=>{
 const H={time:times("2027-01-01",168)},c=v=>H.time.map(()=>v);Object.assign(H,{temperature_2m:c(2),dew_point_2m:c(0),surface_pressure:c(905),wind_speed_10m:c(36),wind_direction_10m:c(270)});
 x.PLV.forEach((p,i)=>Object.assign(H,{[`temperature_${p}hPa`]:c(5-i*4),[`relative_humidity_${p}hPa`]:c(50),[`geopotential_height_${p}hPa`]:c(Math.round(44330*(1-(p/1013)**.19))),[`wind_speed_${p}hPa`]:c(72),[`wind_direction_${p}hPa`]:c(250)}));
 const a=load(NOW,u=>({elevation:900,hourly:/gfs/.test(u)?H:{time:H.time}})),r=await a.loadModelSonde(),L=a.modelSonde(r.d,5);assert.equal(r.name,"GFS");assert.deepEqual(plain(L.slice(0,2).map(o=>o.p)),[905,900].slice(0,1).concat(L[1].p));assert.ok(L[1].p<901);assert.equal(L[0].ws,10);assert.equal(L[2].ws,20);assert.ok(L.every(o=>o.td<=o.t));
 assert.equal(x.hasSonde,true);assert.equal(load(NOW,undefined,"#lat=49.23&lon=19.98").hasSonde,false);assert.equal(load(NOW,undefined,"#lat=50.9&lon=16.7").hasSonde,true)});

/* ---------- część dla zaawansowanych ---------- */
const prof=(w,T=z=>15-.0065*z)=>Array.from({length:170},(_,i)=>{const z=i*80,[wd,ws]=w(z);return{p:1000*Math.exp(-z/7800),z:z+100,t:T(z),td:T(z)-4,wd,ws}});
test("wiatr z wysokością: uskok, ruch superkomórki i helikalność",()=>{
 const st=L=>x.stormStats(L,x.soundingStats(L)),a=st(prof(()=>[270,10]));near(a.s6,0);assert.equal(a.rm,null);assert.equal(a.h3,null);
 const b=st(prof(z=>[270,z/200]));near(b.s6,30,.2);near(b.rm[0],15,.2);near(b.rm[1],-7.5,.1); // uskok na wschód, więc ruch odchyla się na południe
 const veer=z=>[180+Math.min(90,z/3000*90),10+z/600];assert.ok(st(prof(veer)).h3>100);assert.ok(st(prof(z=>[360-veer(z)[0],veer(z)[1]])).h3<st(prof(veer)).h3);
 const w=x.windAt(prof(()=>[225,10]),1000);near(w[0],7.071,.01);near(w[1],7.071,.01);assert.equal(x.windAt(prof(()=>[225,10]),2e4),null)});
test("indeksy K, Total Totals i lifted index; w górach bez poziomu 850 hPa",()=>{
 const L=prof(()=>[270,10],z=>25-.0075*z),s=x.soundingStats(L),q=x.stormStats(L,s),at=p=>x.levelAt(L,p),A=at(850),B=at(700),C=at(500);near(q.k,A.t-C.t+A.td-(B.t-B.td),1e-6);near(q.tt,A.t+A.td-2*C.t,1e-6);assert.ok(q.li<0&&s.cape>500);assert.ok(s.cin===null||s.cin>=0);
 const H=L.filter(o=>o.p<800);assert.equal(x.stormStats(H,x.soundingStats(H)).k,null)});
test("przekrój: osie, kierunek przez północ i punkty poza profilem",()=>{
 for(const z of[0,700,4000,9500,15000])near(x.zAt(x.uAt(z)),z,1e-6);const L=[{z:100,t:10,td:10,wd:350,ws:10},{z:200,t:0,td:-5,wd:10,ws:10}],o=x.atHeight(L,150);assert.ok(o.wd<1e-6||o.wd>359.999);near(o.t,5);assert.ok(o.rh>60&&o.rh<90);near(x.atHeight(L,100).rh,100,1e-6);assert.equal(x.atHeight(L,300),null)});
test("wiązka: rozrzut, suma doby od północy i chwila rozejścia wariantów",()=>{
 const n=15*24,H={time:times("2027-01-01",n)},k=m=>m?`_member${String(m).padStart(2,"0")}`:"";for(let m=0;m<51;m++)Object.assign(H,{["temperature_2m"+k(m)]:H.time.map(()=>m/10),["temperature_850hPa"+k(m)]:H.time.map((_,h)=>h<120?m/50:m/2),["wind_gusts_10m"+k(m)]:H.time.map((_,h)=>h===5?90:20),["precipitation"+k(m)]:H.time.map((_,h)=>h===0?9:h===24?2:h===25&&m<10?3:-.03)});
 const E=x.parseEnsemble({hourly:H});assert.equal(E.t.M.length,51);near(E.t.S[3].md,2.5);near(E.t.S[3].lo,.5);near(E.t.S[3].hi,4.5);assert.equal(E.split,120);near(E.p.S[0].md,2);assert.equal(E.p.S[0].wet,1);near(E.p.S[1].wet,10/51);assert.equal(E.g.S[2].md,90);assert.equal(E.g.S[1].md,20);assert.equal(E.p.S.length,x.ENSD);
 assert.throws(()=>x.parseEnsemble({hourly:{...H,time:times("2026-12-31",n)}}),/innego dnia/);assert.throws(()=>x.parseEnsemble({hourly:{time:H.time}}),/bez danych/)});
test("satelita: terminy co 10 albo 15 minut, zawsze podane w adresie obrazu",async()=>{
 const a=load(NOW,()=>new Response('<Layer><Dimension name="time" default="2027-01-01T18:45:00Z" units="ISO8601">…</Dimension>')),t=await a.loadSatTimes("air");assert.equal(t.length,13);assert.equal(new Date(t[12]).toISOString(),"2027-01-01T18:45:00.000Z");assert.equal(t[1]-t[0],9e5);assert.equal((await a.loadSatTimes("ir")).length,19);
 assert.match(x.satUrl("mtg_fd/ir105_hrfi",t[0]),/layers=mtg_fd:ir105_hrfi&time=2027-01-01T15:45:00\.000Z$/);assert.throws(()=>x.parseSatTime("<html>awaria"),/bez terminu/);assert.equal(x.satSees(x.HOME),true);assert.equal(x.satSees({lat:40.7,lon:-74}),false);const b=x.satBox();near((b[0]+b[2])/2,17.03*111319.49,2)});

test("każde źródło ma swój adres w nginx",()=>{
 const c=root("docker/default.conf.template"),L=[...c.matchAll(/location (=|~) "?(\S+?)"? \{/g)].map(m=>m[1]==="="?u=>u===m[2]:u=>new RegExp(m[2]).test(u)),has=u=>L.some(f=>f("/"+u));
 const tail={historia:["2027/12566"],stanowiska:["400"],pyl:["744"],sondaz:["2027-01-01/12"],satelita:["mtg_fd/ir105_hrfi","mtg_fd/rgb_fog","mtg_fd/rgb_geocolour","msg_fes/rgb_airmass"]};for(const k in x.SRC)for(const t of tail[k]||[""]){const u=x.SRC[k][0].split("?")[0]+t;assert.ok(has(u),u)}assert.ok(!has("api/wro/pyl/1/2"));assert.ok(!has("api/wro/historia/2027/99999"));assert.ok(!has("api/wro/sondaz/2027-01-01/06"))});
test("każdy element używany przez skrypt istnieje na stronie",()=>{
 const html=root("public/wroclaw.html"),ids=new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1])),used=[...(root("public/wroclaw.js")+root("public/wro-zaaw.js")).matchAll(/\$\("([^"]+)"\)/g)].map(m=>m[1]);assert.ok(used.length>40);assert.deepEqual(used.filter(i=>!ids.has(i)),[]);assert.equal(ids.size,[...html.matchAll(/ id="/g)].length)});
