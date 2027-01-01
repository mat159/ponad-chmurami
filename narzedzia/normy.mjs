// Liczy normy 1991–2020 dla Wrocławia i zapisuje public/wro-normy.js.
// Uruchomienie: node narzedzia/normy.mjs
// Bez opadów: reanaliza zawyża je tu o kilkanaście procent.
// Reanaliza ERA5 opisuje pole siatki, a nie stację, dlatego przesuwamy ją o średnią różnicę względem pomiarów z lotniska (Meteostat, 2023–2026).
import{writeFileSync}from"node:fs";import{gunzipSync}from"node:zlib";import{fileURLToPath}from"node:url";
const api=(a,b)=>fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=51.103&longitude=16.9&models=era5&timezone=Europe%2FWarsaw&daily=temperature_2m_max,temperature_2m_min&start_date=${a}&end_date=${b}`).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(j=>j.daily);
const YEARS=[2023,2024,2025,2026],avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const[C,N,...obs]=await Promise.all([api("1991-01-01","2020-12-31"),api("2023-01-01","2026-12-20"),...YEARS.map(y=>fetch(`https://data.meteostat.net/hourly/${y}/12424.csv.gz`).then(r=>r.arrayBuffer()).then(b=>gunzipSync(Buffer.from(b)).toString()))]);
const local=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Warsaw"}),day={};
for(const t of obs)for(const l of t.trim().split(/\r?\n/).slice(1)){const c=l.split(",");if(c[4]===""||/mosmix/.test(c[5]))continue;const k=local.format(Date.UTC(c[0],c[1]-1,c[2],c[3]));(day[k]??=[]).push(+c[4])}
const dm=Array.from({length:12},()=>[[],[]]);
N.time.forEach((t,i)=>{const o=day[t];if(!o||o.length<24||N.temperature_2m_max[i]==null)return;const m=+t.slice(5,7)-1;dm[m][0].push(Math.max(...o)-N.temperature_2m_max[i]);dm[m][1].push(Math.min(...o)-N.temperature_2m_min[i])});
const fix=dm.map(x=>x.map(avg));console.log("przesunięcie max/min w kolejnych miesiącach:",fix.map(x=>x.map(v=>v.toFixed(1)).join("/")).join(" "));
const doy=t=>Math.round((Date.parse("2020-"+t.slice(5))-Date.parse("2020-01-01"))/864e5),by=Array.from({length:366},()=>[[],[]]);
C.time.forEach((t,i)=>{const d=doy(t);for(let k=-7;k<=7;k++){const b=by[(d+k+366)%366];b[0].push(C.temperature_2m_max[i]);b[1].push(C.temperature_2m_min[i])}});
const shift=(d,q)=>{const t=new Date(Date.UTC(2020,0,1+d)),p=t.getUTCMonth()+(t.getUTCDate()-15)/30,a=Math.floor(p),f=p-a;return fix[(a+12)%12][q]*(1-f)+fix[(a+1)%12][q]*f}; // płynnie między miesiącami
const r=v=>Math.round(v*10)/10;
const out={max:by.map((b,d)=>r(avg(b[0])+shift(d,0))),min:by.map((b,d)=>r(avg(b[1])+shift(d,1)))};
writeFileSync(fileURLToPath(new URL("../public/wro-normy.js",import.meta.url)),`"use strict";\n/* Normy 1991–2020 dla Wrocławia: średnia najwyższa i najniższa temperatura każdego dnia roku (366 dni).\n   Plik z narzedzia/normy.mjs. Dane: ERA5 przez Open-Meteo (CC BY 4.0), przesunięte do pomiarów stacji. */\nconst NORMY=${JSON.stringify(out)};\n`);
console.log("styczeń 1:",out.max[0],out.min[0],"lipiec 15:",out.max[196],out.min[196]);
