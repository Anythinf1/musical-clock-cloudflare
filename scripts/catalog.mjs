import { resolve } from 'node:path';
import { candidateFromRecord } from '../lib/lyrics.ts';
import { openCatalog, importCandidate, exportCatalog } from './catalog-db.mjs';
import { scanDump } from './catalog-scan.mjs';

const seeds=[
 ['Need You Now','Lady Antebellum'],['Gimme! Gimme! Gimme!','ABBA'],
 ['Breathe (2 AM)','Anna Nalick'],['3AM','Matchbox Twenty'],
 ['4 In The Morning','Gwen Stefani'],['Manic Monday','The Bangles'],
 ['Friday','Rebecca Black'],['Piano Man','Billy Joel'],
 ['10:15 Saturday Night','The Cure'],['The Day Before You Came','ABBA'],
 ["It's Five O'Clock Somewhere",'Alan Jackson'],["She's Leaving Home",'The Beatles'],
 ['What Time Is It?','Spin Doctors'],['11:59','Blondie'],
 ['Wake Up Call','Maroon 5'],['5 O’Clock','T-Pain'],
 ['Last Nite','The Strokes'],['Enchanted','Taylor Swift'],
 ['I Wish You Would','Taylor Swift'],['Just A Friend','Biz Markie'],
 ['Living After Midnight','Judas Priest'],['Gin and Juice','Snoop Dogg'],
 ['One for My Baby','Frank Sinatra'],['Quarter to Three','Gary'],
 ['25 or 6 to 4','Chicago'],['Famous Blue Raincoat','Leonard Cohen'],
 ['5-15','The Who'],['Warning','The Notorious B.I.G.'],
 ["Saturday Night's Alright",'Elton John'],['8:05','Moby Grape'],
 ['10:35','Tiësto'],['11:11','Rufus Wainwright'],
 ['2 Minutes to Midnight','Iron Maiden'],['Rock Around the Clock','Bill Haley'],
];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchRecords(title,artist) {
 const url=new URL('https://lrclib.net/api/search');
 url.searchParams.set('track_name',title);if(artist)url.searchParams.set('artist_name',artist);
 for(let attempt=0;attempt<3;attempt++) {
  const response=await fetch(url,{headers:{'User-Agent':'SongOClock/1.1 (https://github.com/rydercalmdown/music-clock)'},signal:AbortSignal.timeout(20000)});
  if(response.status===429||response.status===503){
   const retry=response.headers.get('Retry-After');
   const wait=retry&&/^\d+$/.test(retry)?Number(retry)*1000:retry?Date.parse(retry)-Date.now():60000;
   if(attempt===2||wait>55000)throw Error(`LRCLIB requests a pause. Retry later (${retry??'60 seconds'}).`);
   await delay(Math.max(1000,Number.isFinite(wait)?wait:60000)+Math.random()*500);continue;
  }
  if(!response.ok)throw Error(`LRCLIB returned ${response.status} for ${title}`);
  const data=await response.json();if(!Array.isArray(data))throw Error('Unexpected LRCLIB response');return data;
 }
 return [];
}
const [command='export',...args]=process.argv.slice(2);
const db=openCatalog(resolve('data/catalog.sqlite'));
try {
 if(command==='seed'||command==='search') {
  const queries=command==='seed'?seeds:[[args[0],args[1]??'']];
  if(!queries[0][0])throw Error('Usage: npm run catalog -- search "Song title" "Artist"');
  for(const [title,artist] of queries) {
   const records=await fetchRecords(title,artist);
   const candidates=records.map(r=>candidateFromRecord(r)).filter(c=>c?.cues.length && c.recording.durationMs<=900000);
   // Keep a few distinct recording durations; avoid filling the catalog with compilations.
   const durations=new Set();let count=0;
   for(const c of candidates) {
    const key=Math.round(c.recording.durationMs/1000);
    if(durations.has(key))continue;
    durations.add(key);importCandidate(db,c);if(++count>=3)break;
   }
   console.log(`${title}: ${count} recordings with timed clock references.`);
   await delay(400);
  }
 } else if(command==='scan') {
  if(!args[0])throw Error('Usage: npm run catalog -- scan /Volumes/External/path/to/lrclib.sqlite [max-recordings]');
  const max=Number(args[1]??100000);if(!Number.isSafeInteger(max)||max<=0)throw Error('max-recordings must be a positive integer');
  scanDump(args[0],db,max);
 } else if(command!=='export')throw Error('Commands: seed, search, scan, export');
 const catalog=exportCatalog(db,resolve('public/catalog.json'));
 console.log(`Exported ${catalog.candidates.length} recordings and ${catalog.candidates.reduce((n,c)=>n+c.cues.length,0)} cues.`);
} finally {db.close();}
