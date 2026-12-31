const base='https://v3.football.api-sports.io/';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const leagueIds=[140,2,143,556,902,903];
const season=()=>{const d=new Date();return d.getUTCMonth()<6?d.getUTCFullYear()-1:d.getUTCFullYear()};
function route(path,q){const league=Number(q.get('league'));const id=Number(q.get('id'));const valid=Number.isSafeInteger(id)&&id>0;const from=q.get('from'),to=q.get('to');const dateOK=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'');const s=season();switch(path){case '/api/fixtures':return ['fixtures',{team:529,season:s},180];case '/api/standings':if([140,2].includes(league))return ['standings',{league,season:s},1800];break;case '/api/round':if(leagueIds.includes(league)&&dateOK(from)&&dateOK(to)&&(Date.parse(to)-Date.parse(from))/86400000>=0&&(Date.parse(to)-Date.parse(from))/86400000<=7)return ['fixtures',{league,season:s,from,to,timezone:'Europe/Madrid'},180];break;case '/api/cup':return ['fixtures',{league:143,season:s,team:529},180];case '/api/squad':return ['players/squads',{team:529},3600];case '/api/injuries':if(valid)return ['injuries',{fixture:id,team:529},900];break;case '/api/match':if(valid)return ['fixtures',{id},60];break;case '/api/transfers':return ['transfers',{team:529},3600];}return null}
import {espn,news,fixtureFeed,officialMatch,covers} from './feeds.js';
import {coverArchive} from './cover-archive.js';
import {backup} from '../public/verified-data.js';
import {squadBackup} from '../public/squad-data.js';
import {enrichSquad,officialPortrait} from './squad-photos.js';
const handler={async fetch(req,env,ctx){
const u=new URL(req.url);if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
if(req.method!=='GET')return json({error:'Mètode no permès'},405);
if(u.pathname==='/api/player-photo'){const n=Number(u.searchParams.get('id'));if(!Number.isInteger(n)||n<1||n>29)return json({error:'Jugador no vàlid'},400);const key=new Request(new URL('/__barca_portrait/'+n,u.origin));const cache=globalThis.caches?.default;try{const hit=cache&&await cache.match(key);if(hit)return hit;const photo=await officialPortrait(n);if(!photo)return json({error:'Retrat no disponible'},404);const out=new Response(null,{status:302,headers:{Location:photo,'Cache-Control':'public,max-age=86400'}});if(cache)ctx.waitUntil(cache.put(key,out.clone()).catch(()=>{}));return out}catch{return json({error:'Retrat no disponible'},404)}}
if(u.pathname==='/api/status')return json({configured:true,primary:env.FOOTBALL_API_KEY?'API-Football':'ESPN',secondary:'ESPN',premiumConfigured:!!env.FOOTBALL_API_KEY,season:season()});
const fallback=u.pathname==='/api/squad'?squadBackup():backup(u.pathname,u.searchParams);
const isNews=['/api/news','/api/rumours','/api/covers'].includes(u.pathname),r=isNews?null:route(u.pathname,u.searchParams);
if(!isNews&&!r)return json({error:'Consulta no vàlida'},400);
const ttl=isNews?900:r[2],q=new URLSearchParams(u.searchParams);q.sort();
const key=new Request(new URL((u.pathname==='/api/covers'?'/__barca_world_cache_v13':'/__barca_world_cache_v12')+u.pathname+'?'+q.toString(),u.origin));const cache=globalThis.caches?.default;
try{const hit=cache&&await cache.match(key);if(hit)return hit}catch{}
let data,source,partial,stale,updatedAt;
try{
if(u.pathname==='/api/squad'){data=[{players:await enrichSquad(async()=>{try{const r=await espn('/api/squad',q,season());return r[0]?.players||[]}catch{return []}})}];source='FC Barcelona · plantilla oficial; Transfermarkt · valors històrics; fotos de fonts originals'}
else if(['/api/fixtures','/api/cup'].includes(u.pathname)){const feed=await fixtureFeed(season(),backup('/api/fixtures',q)?.data);data=u.pathname==='/api/cup'?feed.data.filter(x=>x.league.id===143):feed.data;source=feed.source;partial=feed.partial}
else if(u.pathname==='/api/match'&&(fallback||Number(q.get('id'))>=4000000000000)){data=await officialMatch(Number(q.get('id')),season(),backup('/api/fixtures',q)?.data);source='FC Barcelona · calendari oficial / ESPN'}
else if(u.pathname==='/api/covers'){try{data=await covers();source=[...new Set(data.map(c=>c.source).filter(Boolean))].join(' · ')||'Galeria de portades publicada';stale=data[0]?.date!==new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'});}catch{data=coverArchive;source='Mundo Deportivo · darrera galeria verificada (24/12/2026); actualització temporalment no disponible';stale=true;updatedAt='2026-12-24T07:21:00+01:00';}}
else if(isNews){data=await news(u.pathname.slice(5));source='FC Barcelona · notícies oficials i RSS de mitjans'}
else{
const [endpoint,params]=r;
if(env.FOOTBALL_API_KEY&&Number(q.get('id')||0)<1000000000){try{
const upstream=new URL(endpoint,base);Object.entries(params).forEach(([k,v])=>upstream.searchParams.set(k,v));const res=await fetch(upstream,{headers:{'x-apisports-key':env.FOOTBALL_API_KEY},signal:AbortSignal.timeout(10000)});const d=await res.json();if(!res.ok||Object.keys(d.errors||{}).length||!Array.isArray(d.response))throw Error('API-Football no disponible');data=d.response;source='API-Football'
}catch{}}
if(!data||!data.length){data=await espn(u.pathname,q,season());source='ESPN · font pública no oficial'}
}
if(fallback&&(!data?.length||(u.pathname==='/api/standings'&&data[0]?.league?.standings?.flat().length!==(Number(q.get('league'))===140?20:36))))return Response.json(fallback,{headers:{'Cache-Control':'public, max-age=60'}});
const out=Response.json({data,source,partial,stale,updatedAt:updatedAt||new Date().toISOString()},{headers:{'Cache-Control':'public, max-age='+ttl}});
if(cache)ctx.waitUntil(cache.put(key,out.clone()).catch(()=>{}));return out
}catch(e){if(fallback)return Response.json(fallback,{headers:{'Cache-Control':'public, max-age=60'}});return json({error:e.message||'La font de dades no està disponible. Torna-ho a provar.'},502)}
}};
export default handler;
