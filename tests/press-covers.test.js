import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryLink, extractCovers, extractKioskCovers, covers } from '../src/feeds.js';
const date='2030-01-02',root='https://www.mundodeportivo.com',link=root+'/vaya-mundo/20300102/12345/portadas-deportivas-galeria-dct.html',old=root+'/vaya-mundo/20300101/12344/portadas-dct.html';
const section='<a href="'+old+'">Yesterday</a><a href="'+link.slice(root.length)+'">Today</a>';
const image=(n)=>'https://imagenes2.mundodeportivo.com/uploads/2030/01/02/'+n+'.jpeg';
const slide=(title,n)=>'<img data-caption="'+title+'" data-full-src="'+image(n)+'" id=galeria-foto-'+n+'>';
const gallery='<img alt="Portada Marca" data-full-src="'+image(1)+'">'+slide('Portada Mundo Deportivo',1)+slide('Portada Marca',2)+slide('Portada Sport',3);
const kioskImage='https://cdn.verportadas.es/covers/sport/2030/th/portada-sport-2030-01-02-fixture.jpg';
const kiosk='<figure><a href="https://www.verportadas.es/portada/sport.html"><img data-original="'+kioskImage+'"><figcaption><h3>Sport</h3><div class="txtdt">2030-01-02</div></figcaption></a></figure>';
test('date-specific link discovery and real slides, not mismatched hero',()=>{
 assert.equal(galleryLink(section,date),link);
 assert.equal(galleryLink(section,'2030-01-01'),old);
 assert.equal(galleryLink(section,'2030-01-03'),undefined);
 const slides=extractCovers(gallery,link,date);assert.equal(slides.length,3);assert.equal(slides.find(x=>x.title==='Portada Marca').image,image(2));assert.equal(new Set(slides.map(x=>x.image)).size,3);
});
test('kiosk date provenance must match visible date and published filename',()=>{
 assert.equal(extractKioskCovers(kiosk)[0].date,date);
 assert.equal(extractKioskCovers(kiosk.replace('>2030-01-02<','>2030-01-03<')).length,0);
});
test('newest edition preferred even if only one published cover is available',async()=>{
 const original=globalThis.fetch,seen=[];
 globalThis.fetch=async (u)=>{seen.push(u);if(u.endsWith('/prensa-deportiva/'))return new Response(kiosk);return new Response('',{status:404})};
 try{const rows=await covers(Date.parse(date+'T09:00:00Z'));assert.equal(rows.length,1);assert.equal(rows[0].date,date);assert(!seen.some(u=>u.includes('01-01-2030')));}finally{globalThis.fetch=original}
});
test('detail page upgrades only exact edition, with a safe thumbnail fallback',async()=>{
 const original=globalThis.fetch;
 const fullImage=kioskImage.replace('/th/','/');
 const detail='<img id="imcover" width="800" height="1085" src="'+fullImage+'">';
 const cases=[[detail,fullImage],[detail.replace('2030-01-02','2030-01-03'),kioskImage],['<img src="'+fullImage+'">',kioskImage],['',kioskImage]];
 try{
  for(const [html,expected] of cases){
   globalThis.fetch=async u=>u.endsWith('/prensa-deportiva/')?new Response(kiosk):u.endsWith('/portada/sport.html')?new Response(html):new Response('',{status:404});
   const [row]=await covers(Date.parse(date+'T09:00:00Z'));
   assert.equal(row.image,expected); assert.equal(row.date,date); assert.equal(row.link,'https://www.verportadas.es/portada/sport.html');
  }
 }finally{globalThis.fetch=original}
});
