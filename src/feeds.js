const root='https://site.api.espn.com/apis/site/v2/sports/soccer/';
const comps={140:'esp.1',2:'uefa.champions',143:'esp.copa_del_rey',556:'esp.super_cup',902:'club.friendly',903:'uefa.super_cup'};
const names={140:'Lliga',2:'Champions',143:'Copa del Rei',556:'Supercopa',901:'Trofeu Joan Gamper',902:'Amistós',903:'Supercopa d’Europa'};
const idFor=(id,l)=>2000000000000+Number(l)*1000000000+Number(id);
const get=async u=>{const r=await fetch(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
const logo=t=>t?.logo||t?.logos?.[0]?.href||null;
const team=t=>({id:Number(t?.id)===83?529:Number(t?.id),name:t?.displayName||t?.shortDisplayName||t?.name||'Equip',logo:logo(t)});
const score=v=>v==null||v===''?null:Number(typeof v==='object'?v.value??v.displayValue:v);
function event(e,l){const c=e.competitions?.[0]||{},s=e.status||c.status||{},t=s.type||{},h=c.competitors?.find(x=>x.homeAway==='home'),a=c.competitors?.find(x=>x.homeAway==='away');if(!h||!a||!e.id||!e.date)return null;const short=t.completed?'FT':t.state==='in'?(t.name?.includes('HALFTIME')?'HT':'LIVE'):t.name?.includes('POSTPONED')?'PST':t.name?.includes('CANCEL')?'CANC':'NS';return {fixture:{id:idFor(e.id,l),date:e.date,venue:{name:c.venue?.fullName},status:{short,elapsed:Math.floor(Number(s.clock||0)/60)}},league:{id:Number(l),name:names[l],round:c.notes?.[0]?.headline||e.season?.slug||''},teams:{home:team(h.team),away:team(a.team)},goals:{home:short==='NS'?null:score(h.score),away:short==='NS'?null:score(a.score)}}}
const arr=a=>Array.isArray(a)?a:[];
function stats(s){const o=Object.fromEntries(arr(s).map(x=>[x.name,x.value??x.displayValue]));const v=(...keys)=>{for(const k of keys)if(o[k]!==undefined&&Number.isFinite(Number(o[k])))return Number(o[k]);return '—'};return {rank:v('rank','position'),points:v('points'),goalsDiff:v('pointDifferential','goalDifference'),all:{played:v('gamesPlayed'),win:v('wins'),draw:v('ties','draws'),lose:v('losses')}}}
function groups(d){const out=[];function walk(x){if(x?.standings?.entries?.length)out.push(x.standings.entries);for(const y of arr(x?.children))walk(y)}walk(d);return out.map(g=>g.map((x,i)=>{const s=stats(x.stats);return {...s,rank:s.rank==='—'?i+1:s.rank,team:team(x.team)}}))}
const all=async tasks=>{const r=await Promise.allSettled(tasks);const ok=r.filter(x=>x.status==='fulfilled').map(x=>x.value);if(!ok.length)throw Error('Font temporalment no disponible');return ok};
const schedule=async (l,season)=>{const d=await get(root+comps[l]+'/teams/83/schedule?season='+season);const start=Date.UTC(season,6,1),end=Date.UTC(season+1,6,1);return arr(d.events).filter(x=>Date.parse(x.date)>=start&&Date.parse(x.date)<end).map(x=>event(x,l)).filter(Boolean)};
const decodeId=id=>{const n=Number(id)-2000000000000;return [Math.floor(n/1000000000),n%1000000000]};
function lineup(ro){const players=arr(ro.roster);const formation=String(ro.formation||'');const sizes=[1,...formation.split('-').map(Number).filter(x=>x>0)];const starters=players.filter(p=>p.starter===true);const ordered=starters.slice().sort((a,b)=>Number(a.formationPlace||999)-Number(b.formationPlace||999));let index=0;const grid=formation&&sizes.reduce((a,b)=>a+b,0)===11&&ordered.length===11&&ordered.every(p=>Number(p.formationPlace)>0);return {team:team(ro.team),formation,startXI:ordered.map(p=>{let row=1,col=index+1;if(grid){let n=index;for(let i=0;i<sizes.length;i++){if(n<sizes[i]){row=i+1;col=n+1;break}n-=sizes[i]}}index++;return {player:{id:Number(p.athlete?.id),name:p.athlete?.displayName,number:p.jersey,grid:grid?row+':'+col:null}}}),substitutes:players.filter(p=>!p.starter).map(p=>({player:{name:p.athlete?.displayName}}))}}
async function espn(path,q,season){const league=Number(q.get('league'));if(path==='/api/fixtures'){const data=(await all(Object.keys(comps).map(l=>schedule(Number(l),season)))).flat();if(!data.length)throw Error('Calendari de la temporada no disponible');return [...new Map(data.map(x=>[x.fixture.id,x])).values()]}if(path==='/api/cup')return schedule(143,season);if(path==='/api/standings'){if(![140,2].includes(league))throw Error('Competició no vàlida');const d=await get('https://site.api.espn.com/apis/v2/sports/soccer/'+comps[league]+'/standings?season='+season);const g=groups(d);if(!g.length)throw Error('Classificació no disponible');return [{league:{standings:g}}]}if(path==='/api/round'){const f=q.get('from'),t=q.get('to');if(!comps[league]||!/^\d{4}-\d{2}-\d{2}$/.test(f||'')||!/^\d{4}-\d{2}-\d{2}$/.test(t||'')||(Date.parse(t)-Date.parse(f))/86400000>7||t<f)throw Error('Dates no vàlides');const d=await get(root+comps[league]+'/scoreboard?dates='+f.replaceAll('-','')+'-'+t.replaceAll('-','')+'&limit=100');return arr(d.events).map(x=>event(x,league)).filter(Boolean)}if(path==='/api/squad'){const d=await get(root+'esp.1/teams/83/roster');const list=arr(d.athletes).flatMap(a=>Array.isArray(a.items)?a.items:[a]);if(!list.length)throw Error('Plantilla no disponible');return [{players:list.filter(x=>x.id||x.athlete?.id).map(x=>{const a=x.athlete||x,p=a.position?.abbreviation||x.position?.abbreviation||'';return {id:Number(a.id),name:a.displayName||a.fullName||a.name,number:a.jersey||x.jersey,age:a.age,position:({G:'Goalkeeper',GK:'Goalkeeper',D:'Defender',M:'Midfielder',F:'Attacker',FW:'Attacker',DF:'Defender',MF:'Midfielder'})[p]||a.position?.displayName||p,photo:a.headshot?.href||null}})}]}if(path==='/api/match'){const [l,id]=decodeId(q.get('id'));if(!comps[l]||!Number.isSafeInteger(id)||id<=0)throw Error('Identificador no vàlid');const d=await get(root+comps[l]+'/summary?event='+id);const h=d.header,c=h?.competitions?.[0];const m=event({id:String(id),date:c?.date,status:c?.status,competitions:h?.competitions},l);if(!m)throw Error('Fitxa no disponible');m.lineups=arr(d.rosters).map(lineup).filter(x=>x.startXI.length===11);m.events=arr(d.keyEvents).map(e=>({time:{elapsed:e.clock?.displayValue||e.time?.displayValue||''},player:{name:e.athletesInvolved?.[0]?.displayName||e.text||''},team:{name:e.team?.displayName||''},detail:e.type?.text||e.text||''}));return [m]}if(path==='/api/injuries')throw Error('Disponibilitat mèdica no confirmada per la font.');if(path==='/api/transfers')throw Error('Moviments oficials no disponibles en aquesta font.');throw Error('Consulta no disponible')}
function clean(s){return String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp|#\d+|#x[\da-f]+);/gi,x=>{const z=x.slice(1,-1);if(z.startsWith('#')){let n=z[1]==='x'?parseInt(z.slice(2),16):Number(z.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):''}return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '})[z]||''}).trim()}
const itemTag=(s,t)=>clean(s.match(new RegExp('<'+t+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+t+'>','i'))?.[1]);

function attr(tag,name){const hit=tag.match(new RegExp('\\b'+name+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27)','i'));return clean(hit?.[1]??hit?.[2]??'')}
function imageURL(v){try{const u=new URL(String(v));if(u.protocol!=='https:'||/\.svg(?:$|\?)/i.test(u.href)||/placeholder|favicon|tracking|pixel|logo[-_.]/i.test(u.pathname))return '';return u.href}catch{return ''}}
function itemImage(s){for(const tag of s.matchAll(/<(?:media:content|media:thumbnail|enclosure|img)\b[^>]*>/gi)){const t=tag[0],mime=attr(t,'type');if(mime&&!mime.startsWith('image/'))continue;const img=imageURL(attr(t,'url')||attr(t,'src')||attr(t,'data-src'));if(img)return img}return ''}
async function rss(u,defaultSource){const r=await fetch(u,{signal:AbortSignal.timeout(6500),headers:{Accept:'application/rss+xml, application/xml, text/xml'}});if(!r.ok)throw Error('RSS '+r.status);const xml=await r.text();if(!/<(?:rss|feed)\b/i.test(xml))throw Error('RSS no disponible');return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(m=>{const s=m[1],title=itemTag(s,'title'),link=itemTag(s,'link'),date=itemTag(s,'pubDate'),source=itemTag(s,'source')||defaultSource;return {title,link,date,source,image:itemImage(s)}}).filter(x=>x.title&&/^https:\/\//i.test(x.link)&&Number.isFinite(Date.parse(x.date)))}
const google=q=>'https://news.google.com/rss/search?q='+encodeURIComponent(q)+'&hl=es&gl=ES&ceid=ES:es';
const club=/(?:barça|barca|fc barcelona|f\.c\. barcelona|blaugrana|azulgrana|cul[eé]s?|barcelonista)/i;
const market=/(?:fichaj|fitxatg|traspas|transfer|mercat|mercado|renovaci|renovac|oferta|inter[eèé]s|pretend|negoci|cesi[oó]|cl[aà]usul|contrat|contract|salida|sortida|sondea|seguimiento|objetivo|objectiu|refuerzo|reforç)/i;
const otherSport=/(?:baloncesto|bàsquet|basket|balonmano|handbol|femenin[oa]|femení|futsal|fútbol sala|futbol sala|hockey|hoquei)/i;
const publisher=u=>{try{const x=new URL(u);return x.protocol==='https:'&&/(^|\.)(sport\.es|mundodeportivo\.com|lesportiudecatalunya\.cat|marca\.com|as\.com|fcbarcelonanoticias\.com|fcbarcelona\.cat|fcbarcelona\.com|theguardian\.com)$/.test(x.hostname)}catch{return false}};
async function preview(x){if(x.image||!publisher(x.link))return x;try{const r=await fetch(x.link,{signal:AbortSignal.timeout(3000),redirect:'manual',headers:{Accept:'text/html'}});if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))return x;let image='';const reader=r.body?.getReader();if(!reader)return x;let html='';const decoder=new TextDecoder();while(html.length<180000&&!html.includes('</head>')){const {value,done}=await reader.read();if(done)break;html+=decoder.decode(value,{stream:true})}reader.cancel().catch(()=>{});for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const t=m[0];if(['og:image','og:image:secure_url','twitter:image'].includes(attr(t,'property')||attr(t,'name'))){image=imageURL(attr(t,'content'));if(image)break}}return {...x,image}}catch{return x}}

async function pageHTML(u,ms=6500){const r=await fetch(u,{signal:AbortSignal.timeout(ms),headers:{Accept:'text/html','Accept-Language':'ca,es;q=0.9,en;q=0.8'}});if(!r.ok)throw Error('HTTP '+r.status);return r.text()}
function extractClubNews(html,now=Date.now()){
 const out=[],seen=new Set(),base='https://www.fcbarcelona.cat';
 for(const m of html.matchAll(/<a\b[^>]*href="([^"]*\/futbol\/primer-equip\/noticies\/\d+\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)){
 const link=new URL(m[1],base).href;if(seen.has(link))continue;
 const block=m[2],title=clean(block.match(/<(?:div|span)[^>]*class="(?:thumbnail__title|news-hero__title)"[^>]*>([\s\S]*?)<\//i)?.[1]);
 const img=block.match(/<img\b[^>]*>/i)?.[0],image=imageURL(attr(img||'','data-image-src')||attr(img||'','src'));
 const rel=block.match(/\bFa\s+(\d+)\s*(min|h|d)/i),absolute=block.match(/\b(\d{1,2})\s+de\s+(gen|feb|mar|abr|mai|jun|jul|ago|set|oct|nov|des)\./i);
 let date;if(rel)date=new Date(now-Number(rel[1])*({min:60000,h:3600000,d:86400000})[rel[2]]).toISOString();
 else if(absolute){const n=['gen','feb','mar','abr','mai','jun','jul','ago','set','oct','nov','des'].indexOf(absolute[2].toLowerCase());const d=new Date(now);const y=d.getUTCFullYear()-(n>d.getUTCMonth()?1:0);date=new Date(Date.UTC(y,n,Number(absolute[1]),12)).toISOString()}
 if(title&&date&&image){seen.add(link);out.push({title,link,date,source:'FC Barcelona',image,official:true})}
 }return out;
}
async function clubNews(){return extractClubNews(await pageHTML('https://www.fcbarcelona.cat/ca/futbol/primer-equip/noticies'))}
// Cover pages are editions, not news thumbnails: verify the article date and choose actual gallery slides.
const md='https://www.mundodeportivo.com';
function galleryLink(html,date){
 for(const m of html.matchAll(/<a\b[^>]*>/gi)){
 const href=attr(m[0],'href');try{const u=new URL(href,md);
 if(u.origin===md&&/\/vaya-mundo\/\d{8}\/\d+\/[^/]*portadas[^/]*\.html$/i.test(u.pathname)&&(!date||u.pathname.split('/')[2]===date.replaceAll('-',''))&&/galeria|dct\.html/i.test(u.pathname))return u.origin+u.pathname
 }catch{}
 }
}
function coverTitle(s){
 const t=clean(s).replace(/^Portada(?:\s+(?:diario|peri[oó]dico|de))?\s+/i,'').trim();
 if(!t||!/^(Mundo Deportivo|Sport|Marca|As|L['’]Esportiu|L['’][ÉE]quipe|La Gazzetta dello Sport|Corriere dello Sport|Tuttosport|A Bola|O Jogo|Estadio Deportivo|Superdeporte)$/i.test(t))return '';
 return 'Portada '+(/^(as|sport)$/i.test(t)?t.toUpperCase():t)
}
function combineCovers(...sets){
 const rows=[],titles=new Set(),images=new Set();
 for(const row of sets.flat()){const title=coverTitle(row.title);if(!title||titles.has(title.toLowerCase())||images.has(row.image))continue;titles.add(title.toLowerCase());images.add(row.image);rows.push({...row,title})}
 return rows
}
function extractCovers(html,link,date){
 const rows=[];
 for(const m of html.matchAll(/<(?:img|amp-img)\b[^>]*>/gi)){
 const t=m[0],caption=attr(t,'data-caption'),slide=/\bid\s*=\s*["']?galeria-foto-\d+/i.test(t);
 // The hero and thumbnail carousel can be labelled incorrectly; they are not slides.
 if(!caption&&!slide)continue;
 const title=coverTitle(caption||attr(t,'alt')),image=imageURL(attr(t,'data-full-src')||attr(t,'src'));
 if(!title||!image||!/^https:\/\/imagenes\d*\.mundodeportivo\.com\//i.test(image))continue;
 rows.push({title,image,link,date,source:'Mundo Deportivo · galeria de portades'})
 }
 return combineCovers(rows)
}
function extractNeoCovers(html,link,date){
 const rows=[];
 for(const m of html.matchAll(/<strong[^>]*>\s*(?:La\s+)?(Portada\s+(?:diario\s+)?(?:As|Marca|Sport|Mundo Deportivo))\s*<\/strong>([\s\S]*?)(?=<strong[^>]*>\s*(?:La\s+)?Portada|<\/article>|$)/gi)){
 const title=coverTitle(m[1]);
 const img=[...m[2].matchAll(/<img\b[^>]*>/gi)].map(x=>imageURL(attr(x[0],'src'))).find(u=>u&&/^https:\/\/www\.neogol\.com\/wp-content\/uploads\//.test(u));
 if(img&&title)rows.push({title,image:img,link,date,source:'Neogol · revista de premsa'});
 }return combineCovers(rows)
}
function extractKioskCovers(html){
 const rows=[];
 for(const m of html.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure>/gi)){
 const t=m[1],image=imageURL(attr(t.match(/<img\b[^>]*>/i)?.[0]||'','data-original')),a=t.match(/<a\b[^>]*>/i)?.[0]||'';
 const title=coverTitle('Portada '+itemTag(t,'h3')),date=clean(t.match(/<div[^>]*class=["']txtdt["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
 const link=attr(a,'href');
 if(!title||!/^https:\/\/cdn\.verportadas\.es\/covers\//.test(image)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!image.includes('-'+date+'-')||!/^https:\/\/www\.verportadas\.es\/portada\//.test(link))continue;
 rows.push({title,image,link,date,source:'VerPortadas · revista de premsa'})
 }
 return rows
}
async function coverHTML(u,ms=8500){
 const r=await fetch(u,{signal:AbortSignal.timeout(ms),headers:{Accept:'text/html,application/xhtml+xml','Accept-Language':'es-ES,es;q=0.9','User-Agent':'Mozilla/5.0 (compatible; BarcaWorld/1.0; press links)'}});
 if(!r.ok)throw Error('HTTP '+r.status);return r.text()
}
// Use the original explicitly published on the paper's detail page only if it
// matches the exact kiosk edition. A page may roll over while being fetched.
function fullKioskCover(html,row){
 const t=[...html.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]).find(t=>attr(t,'id')==='imcover');
 if(!t)return row;
 const image=imageURL(attr(t,'src'));
 if(!/^https:\/\/cdn\.verportadas\.es\/covers\//.test(image)||image!==row.image.replace('/th/','/')||!(Number(attr(t,'width'))>=400))return row;
 return {...row,image};
}
async function dateCovers(date,section='',kiosk=[]){
 const weekday=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'][new Date(date+'T12:00:00Z').getUTCDay()];
 const [y,m,d]=date.split('-'),neo='https://www.neogol.com/portadas-deportivas-'+weekday+'-'+d+'-'+m+'-'+y+'/';
 const primary=async()=>{let link=galleryLink(section,date);if(!link)link=galleryLink(await coverHTML(md+'/temas/noticias/'+date),date);if(!link)return [];return extractCovers(await coverHTML(link),link,date)};
 const secondary=async()=>extractNeoCovers(await coverHTML(neo),neo,date);
 const rows=await Promise.allSettled([primary(),secondary()]);
 const combined=combineCovers(...rows.map(x=>x.status==='fulfilled'?x.value:[]),kiosk.filter(x=>x.date===date));
 // Avoid unnecessary extra calls if the gallery already has the paper.
 const missing=combined.filter(x=>x.source.startsWith('VerPortadas'));
 const upgraded=new Map();
 for(let i=0;i<missing.length;i+=4){
  const results=await Promise.all(missing.slice(i,i+4).map(async row=>{try{return fullKioskCover(await coverHTML(row.link,3500),row)}catch{return row}}));
  for(const row of results)upgraded.set(row.title,row);
 }
 return combined.map(row=>upgraded.get(row.title)||row);
}
async function covers(now=Date.now()){
 const dates=[0,1,2,3].map(offset=>new Date(now-offset*86400000).toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'}));
 // Fetch the short current section once (it links to recent dated galleries) and a backup kiosk.
 // Work newest-first rather than opening eight concurrent origin connections.
 const [section,kiosk]=await Promise.all([coverHTML(md+'/vaya-mundo').catch(()=>''),coverHTML('https://www.verportadas.es/prensa-deportiva/').then(extractKioskCovers).catch(()=>[])]);
 for(const date of dates){const rows=await dateCovers(date,section,kiosk);if(rows.length)return rows;}
 throw Error('Cap portada recent disponible a les fonts originals');
}
const feeds=[['https://www.mundodeportivo.com/feed/rss/futbol','Mundo Deportivo'],['https://www.sport.es/es/rss/last-news/news.xml','SPORT'],['https://www.theguardian.com/football/barcelona/rss','The Guardian']];
async function news(kind){const rumor=kind==='rumours',q=rumor?'("FC Barcelona" OR Barça) (fichajes OR fitxatges OR traspaso OR renovación OR rumores) when:3d':'("FC Barcelona" OR Barça) (fútbol OR futbol OR Champions OR Liga) when:3d';const data=(await all([...feeds.map(([u,n])=>rss(u,n)),rss(google(q),'Google News'),...(rumor?[]:[clubNews()])])).flat(),now=Date.now(),seen=new Set();const sorted=data.filter(x=>(x.official||club.test(x.title)||/theguardian\.com\/football\/barcelona/.test(x.link))&&!otherSport.test(x.title)&&(!rumor||market.test(x.title))&&Date.parse(x.date)<=now+3600000&&now-Date.parse(x.date)<72*3600000).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));const selected=sorted.sort((a,b)=>Number(!!b.image)-Number(!!a.image)||Date.parse(b.date)-Date.parse(a.date)).filter(x=>{const k=x.title.toLowerCase().replace(/[^a-zà-ÿ0-9 ]/g,'').split(' ').filter(Boolean).slice(0,10).join(' ');if(seen.has(k))return false;seen.add(k);return true}).slice(0,rumor?12:18);const candidates=selected.filter(x=>!x.image&&publisher(x.link)).slice(0,5);const enriched=await Promise.all(candidates.map(preview));const map=new Map(enriched.map(x=>[x.link,x]));return selected.map(x=>({...map.get(x.link)||x,kind:rumor?'Rumor · no confirmat':'Actualitat'})).sort((a,b)=>Number(!!b.image)-Number(!!a.image)||Date.parse(b.date)-Date.parse(a.date))}

const clubBase='https://www.fcbarcelona.com/en/football/first-team/';
const day=x=>new Date(x.fixture.date).toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'});
const officialId=n=>4000000000000+n;
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(fc|cf|rcd|cd|real|club|de|ud|ac|ca|1907|ltd)\b/g,'').replace(/[^a-z0-9]/g,'');
const opponent=x=>norm(x.teams.home.id===529?x.teams.away.name:x.teams.home.name);
function same(a,b){if(a.league.id!==b.league.id)return false;const d=Math.abs(Date.parse(day(a))-Date.parse(day(b)))/86400000;if(d>3)return false;return (a.league.id!==902&&a.league.id!==901&&d===0)||opponent(a)===opponent(b)}
function compId(n){if(/champions/i.test(n))return 2;if(/copa del rey|copa del rei/i.test(n))return 143;if(/supercopa.*europ|uefa super cup/i.test(n))return 903;if(/supercopa|spanish super cup/i.test(n))return 556;if(/gamper/i.test(n))return 901;if(/friendly|amist/i.test(n))return 902;if(/la liga|laliga/i.test(n))return 140;return null}
async function officialSchedule(which,season){
 const r=await fetch(clubBase+which,{headers:{Accept:'text/html','Accept-Language':'en'},signal:AbortSignal.timeout(8500)});if(!r.ok)throw Error('FC Barcelona '+r.status);
 const html=await r.text(),out=[];
 for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
 let data;try{data=JSON.parse(m[1])}catch{continue}
 for(const e of (Array.isArray(data)?data:[data])){
 if(e['@type']!=='SportsEvent'||!e.homeTeam?.name||!e.awayTeam?.name||!/^https:\/\/www\.fcbarcelona\.com\/en\/matches\/\d+\//.test(e.url||''))continue;
 const date=e.startDate;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<season+'-07-01'||date>=(season+1)+'-07-01')continue;
 const l=compId(e.name),id=Number(e.url.match(/\/matches\/(\d+)\//)[1]);if(!l||!id)continue;
 const makeTeam=name=>({id:/^FC Barcelona$/i.test(name)?529:0,name,logo:/^FC Barcelona$/i.test(name)?'https://a.espncdn.com/i/teamlogos/soccer/500/83.png':null});
 const h=makeTeam(e.homeTeam.name),a=makeTeam(e.awayTeam.name);if(h.id!==529&&a.id!==529)continue;
 out.push({fixture:{id:officialId(id),date:date+'T12:00:00+01:00',dateOnly:true,venue:{name:e.location?.name||''},status:{short:e.eventStatus==='Complete'?'FT':'NS'}},league:{id:l,name:names[l],round:''},teams:{home:h,away:a},goals:{home:null,away:null},officialUrl:e.url,officialEvent:true,snapshot:true})
 }
 }if(!out.length)throw Error('Calendari oficial sense dades');return out;
}
// Prefer the live score source for finished and ongoing matches, the club's
// schedule for upcoming dates, and a labelled historical copy only for gaps.
const meaningfulRound=s=>s&&!/^\d{4}(?:-\d{2,4})?-/i.test(s);
const betterRound=(live,known)=>meaningfulRound(live)?live:known||live;
function mergeFixtures(saved,official,liveRows){
 const rows=[];
 for(const x of saved||[]){if(x.fixture.status.short==='NS'&&Date.parse(x.fixture.date)<Date.now()-3*86400000)continue;rows.push({...x,fromBackup:true})}
 for(const x of official){const i=rows.findIndex(y=>same(x,y));if(i<0){rows.push(x);continue}const y=rows[i];if(x.fixture.status.short==='FT'&&y.fixture.status.short==='FT'&&y.goals.home!=null){rows[i]={...y,officialUrl:x.officialUrl};continue}rows[i]={...x,fixture:{...x.fixture,date:day(x)===day(y)&&!y.fixture.dateOnly?y.fixture.date:x.fixture.date,dateOnly:day(x)===day(y)?y.fixture.dateOnly:x.fixture.dateOnly},league:{...x.league,round:y.league.round}}}
 for(const x of liveRows){const i=rows.findIndex(y=>same(x,y));if(i<0){rows.push(x);continue}const y=rows[i];rows[i]={...x,officialUrl:y.officialUrl||x.officialUrl,fixture:{...x.fixture,venue:{name:x.fixture.venue?.name||y.fixture.venue?.name},...(x.fixture.status.short==='NS'&&y.officialEvent&&day(x)!==day(y)?{date:y.fixture.date,dateOnly:true}:{})},league:{...x.league,round:betterRound(x.league.round,y.league.round)}}}
 return rows.sort((a,b)=>Date.parse(a.fixture.date)-Date.parse(b.fixture.date));
}
// The ESPN date-range scoreboard can return HTTP400 even when the single-day
// endpoint has the exact match. Resolve by the local football date, never guess.
async function scoreboardDay(l,date){
 const d=await get(root+comps[l]+'/scoreboard?dates='+date.replaceAll('-','')+'&limit=100');
 return arr(d.events).map(e=>event(e,l)).filter(x=>x&&(x.teams.home.id===529||x.teams.away.id===529));
}
const matchingTeams=(a,b)=>a.league.id===b.league.id&&opponent(a)===opponent(b)&&(a.teams.home.id===529)===(b.teams.home.id===529);
async function lookupMatch(row){
 if(!comps[row.league.id])return null;
 const date=day(row),l=row.league.id;
 // Prefer the known date. Adjacent dates cover timezone/reschedule discrepancies.
 for(const offset of [0,-1,1]){
  const d=new Date(Date.parse(date)+offset*86400000).toISOString().slice(0,10);
  try{const candidate=(await scoreboardDay(l,d)).find(x=>matchingTeams(x,row));if(candidate)return candidate}catch{}
 }
 return null;
}
async function fixtureFeed(season,saved){
 const tasks=[officialSchedule('schedule',season),officialSchedule('results',season),...Object.keys(comps).map(l=>schedule(Number(l),season))];
 const [a,b,...rest]=await Promise.allSettled(tasks);const official=[a,b].flatMap(x=>x.status==='fulfilled'?x.value:[]),liveRows=rest.flatMap(x=>x.status==='fulfilled'?x.value:[]);
 if(!official.length&&!liveRows.length)throw Error('Fonts de calendari temporalment no disponibles');
 let data=mergeFixtures(saved,official,liveRows);
 // A season feed can lag the match-day scoreboard. Enrich only nearby unresolved
 // fixtures, keeping historical fallback labels and confirmed future dates intact.
 const today=Date.parse(new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'}));
 const recent=data.filter(x=>comps[x.league.id]&&Math.abs(Date.parse(day(x))-today)<=2&&(x.snapshot||x.fromBackup||x.fixture.status.short!=='FT'));
 const extra=(await Promise.allSettled(recent.map(async x=>(await scoreboardDay(x.league.id,day(x))).find(y=>matchingTeams(y,x))))).flatMap(x=>x.status==='fulfilled'&&x.value?[x.value]:[]);
 if(extra.length){liveRows.push(...extra);data=mergeFixtures(saved,official,liveRows)}
 return {data,source:['Calendari i resultats FC Barcelona',liveRows.length?'ESPN · marcadors i alineacions':null,data.some(x=>x.fromBackup)?'còpia històrica en partits sense font actual':null].filter((x,i)=>x&&(i!==0||official.length)).join(' · '),partial:!official.length||!liveRows.length};
}
async function officialMatch(id,season,saved){
 const data=(await fixtureFeed(season,saved)).data;
 const found=data.find(x=>x.fixture.id===id||Number(x.officialUrl?.match(/\/matches\/(\d+)\//)?.[1])+4000000000000===id)
  ||saved?.find(x=>x.fixture.id===id);
 if(!found)throw Error('Fitxa no disponible');
 try{
  const candidate=found.fixture.id>=2000000000000&&found.fixture.id<3000000000000?found:await lookupMatch(found);
  if(candidate){
   const m=await espn('/api/match',new URLSearchParams({id:String(candidate.fixture.id)}),season);
   if(m[0]&&matchingTeams(m[0],found))return m.map(x=>({...x,officialUrl:found.officialUrl,fixture:{...x.fixture,venue:{name:x.fixture.venue?.name||found.fixture.venue?.name}},league:{...x.league,round:betterRound(x.league.round,found.league.round)}}));
  }
 }catch{}return [found];
}

export {espn,news,fixtureFeed,officialMatch,mergeFixtures,covers,extractClubNews,extractCovers,galleryLink,extractNeoCovers,extractKioskCovers,fullKioskCover};
