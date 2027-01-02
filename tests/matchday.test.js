import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtureFeed,officialMatch} from '../src/feeds.js';
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'});
const season=Number(date.slice(0,4))-(Number(date.slice(5,7))<=6?1:0);
const url='https://www.fcbarcelona.com/en/matches/138452/espanyol-fc-barcelona-la-liga-2026-2027';
const official={'@type':'SportsEvent',name:'La Liga',homeTeam:{name:'Espanyol'},awayTeam:{name:'FC Barcelona'},startDate:date,eventStatus:'Scheduled',location:{name:'Stage Front Stadium'},url};
const competitors=[{homeAway:'home',team:{id:'88',displayName:'Espanyol'}},{homeAway:'away',team:{id:'83',displayName:'Barcelona'}}];
const status={type:{state:'pre',completed:false}};
const competition={date:date+'T20:00:00Z',competitors,status};
const event={id:'401882754',date:competition.date,status,competitions:[competition]};
function mock({board=true,seasonFeed=false,wrongOpponent=false,wrongOrientation=false,summary=true}={}){
 const calls=[];globalThis.fetch=async input=>{
 const link=new URL(input);calls.push(link.href);
 if(link.hostname==='www.fcbarcelona.com')return new Response('<script type="application/ld+json">'+JSON.stringify(official)+'</script>');
 if(link.pathname.endsWith('/schedule'))return Response.json({events:seasonFeed&&link.pathname.includes('/esp.1/')?[event]:[]});
 if(link.pathname.endsWith('/scoreboard')){
  if(link.searchParams.get('dates')!==date.replaceAll('-','')||!board)return new Response('',{status:400});
  const c=structuredClone(event);if(wrongOpponent)c.competitions[0].competitors[0].team.displayName='Valencia';
  if(wrongOrientation)c.competitions[0].competitors.forEach(x=>x.homeAway=x.homeAway==='home'?'away':'home');
  return Response.json({events:[c]});
 }
 if(link.pathname.endsWith('/summary'))return summary?Response.json({header:{competitions:[competition]},rosters:[],keyEvents:[]}):new Response('',{status:503});
 throw Error('unhandled '+link);
 };return calls;
}
test('single-day live scoreboard repairs catalog when season schedule is stale, and official link stays valid',async()=>{
 const calls=mock();const r=await fixtureFeed(season,[]);assert.equal(r.data.length,1);assert.equal(r.data[0].fixture.id,2140401882754);assert.equal(r.data[0].officialUrl,url);
 const m=await officialMatch(4000000138452,season,[]);assert.equal(m[0].fixture.id,2140401882754);assert.deepEqual(m[0].lineups,[]);assert.equal(m[0].fixture.venue.name,'Stage Front Stadium');assert.equal(m[0].officialUrl,url);assert(calls.some(x=>x.includes('dates='+date.replaceAll('-','')+'&')));assert(!calls.some(x=>/dates=\d{8}-\d{8}/.test(x)));
});
test('old official ID survives live season calendar replacing synthetic ID',async()=>{
 mock({seasonFeed:true});const m=await officialMatch(4000000138452,season,[]);assert.equal(m[0].fixture.id,2140401882754);assert.equal(m[0].officialUrl,url);
});
test('wrong opponent, reversed fixture, or board failure cannot invent a match',async()=>{
 for(const option of [{wrongOpponent:true},{wrongOrientation:true},{board:false}]){mock(option);const m=await officialMatch(4000000138452,season,[]);assert.equal(m[0].fixture.id,4000000138452);assert.equal(m[0].lineups,undefined);assert.equal(m[0].goals.home,null)}
});
test('summary unavailable preserves genuine scoreboard without invented XI',async()=>{
 mock({summary:false});const m=await officialMatch(4000000138452,season,[]);assert.equal(m[0].fixture.id,2140401882754);assert.equal(m[0].lineups,undefined);
});
test('live calendar preserves known jornada instead of generic provider slug',async()=>{
 const saved=[{fixture:{id:1900000100,date:date+'T21:00:00+01:00',status:{short:'NS'},venue:{name:'Stage Front Stadium'}},league:{id:140,round:'Jornada 18'},teams:{home:{id:0,name:'Espanyol'},away:{id:529,name:'FC Barcelona'}},goals:{home:null,away:null}}];
 const prior=structuredClone(event);event.season={slug:'2026-27-laliga'};
 try{mock();const r=await fixtureFeed(season,saved);assert.equal(r.data[0].league.round,'Jornada 18')}finally{delete event.season}
});
