import {resolve,join} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {openCatalog,importCandidate,exportCatalog,saveHumanSong,exportHumanCatalog} from './catalog-db.mjs';
import {humanClockTime,humanTwiceDaily} from '../lib/human-clock.ts';
import {sameSong,matchHumanRecord,normalizeName} from './human-clock-match.mjs';

const [input,cacheDir,...options]=process.argv.slice(2);
const refresh=options.includes("--refresh");
if(!input||!cacheDir)throw Error('Usage: node --experimental-strip-types scripts/human-clock.mjs /Volumes/External/.../songs.json /Volumes/External/.../cache');
mkdirSync(cacheDir,{recursive:true});
const source=JSON.parse(readFileSync(input,'utf8'));
const quoteById=new Map(source.map(s=>[s.id,s.quote]));
const fetchedAt=new Date().toISOString();
const songs=source.map(({quote,...s})=>({...s,clockTime:humanClockTime(s.timeLabel),twiceDaily:humanTwiceDaily(s.timeLabel),
 fetchedAt,status:humanClockTime(s.timeLabel)?'pending':'weekday-only',recordingIds:[]}));
const db=openCatalog(resolve('data/catalog.sqlite'));
const groups=new Map();
for(const song of songs){
 const existing=db.prepare('SELECT * FROM human_songs WHERE id=?').get(song.id);
 if(!refresh && existing && existing.clock_time===song.clockTime && !['pending','error'].includes(existing.status)) {
  song.status=existing.status;song.recordingIds=JSON.parse(existing.recording_ids);song.fetchedAt=existing.fetched_at;
 }
 saveHumanSong(db,song);
 if(!song.clockTime)continue;
 const key=normalizeName(song.artist)+'|'+normalizeName(song.title);
 if(!groups.has(key))groups.set(key,[]);groups.get(key).push(song);
}
function checkpoint(){exportCatalog(db,resolve('public/catalog.json'));exportHumanCatalog(db,resolve('public/human-clock.json'));}
checkpoint();
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let nextAt=0;
// Two in-flight requests at most; starts are spaced at least 500 ms apart.
async function gate(){
 while(true){const wait=nextAt-Date.now();if(wait>0){await delay(wait);continue;}nextAt=Date.now()+500;return;}
}
async function search(song){
 const key=createHash('sha256').update(`${song.artist}\n${song.title}`).digest('hex');
 const path=join(cacheDir,key+'.json');
 if(existsSync(path))return JSON.parse(readFileSync(path,'utf8'));
 const url=new URL('https://lrclib.net/api/search');url.searchParams.set('track_name',song.title);url.searchParams.set('artist_name',song.artist);
 for(let attempt=0;attempt<3;attempt++){
  await gate();
  let response;
  try{response=await fetch(url,{headers:{'User-Agent':'SongOClock/1.2 (https://github.com/rydercalmdown/music-clock)'},signal:AbortSignal.timeout(15000)});}
  catch(error){if(attempt===2)throw error;await delay(2000*(attempt+1));continue;}
  if(response.status===429||response.status===503){
   const retry=response.headers.get('Retry-After');const ms=retry&&/^\d+$/.test(retry)?Number(retry)*1000:retry?Date.parse(retry)-Date.now():60000;
   nextAt=Math.max(nextAt,Date.now()+Math.max(1000,Number.isFinite(ms)?ms:60000));
   if(attempt===2)throw Error(`Rate limited (${response.status})`);continue;
  }
  if(!response.ok)throw Error(`LRCLIB ${response.status}`);
  const records=await response.json();if(!Array.isArray(records))throw Error('Invalid LRCLIB result');
  writeFileSync(path,JSON.stringify(records));return records;
 }
}
const queue=[...groups.values()];let cursor=0,completed=0,errors=0;
async function worker(){
 while(cursor<queue.length){
  const group=queue[cursor++];
  try{
   if(group.every(song=>!['pending','error'].includes(song.status))){completed++;continue;}
   const raw=group[0].title?await search(group[0]):[];
   const records=raw.filter(r=>sameSong(r,group[0]));
   const matches=records.map(r=>matchHumanRecord(r,group.map(song=>({...song,quote:quoteById.get(song.id)})))).filter(m=>m?.matched.size && m.candidate.recording.durationMs<=900000)
    .sort((a,b)=>Number(/live|karaoke|drumless|tribute/i.test(a.candidate.recording.album))-Number(/live|karaoke|drumless|tribute/i.test(b.candidate.recording.album)));
   const durations=new Set();const selected=[];
   for(const match of matches){const duration=Math.round(match.candidate.recording.durationMs/1000);if(durations.has(duration))continue;durations.add(duration);selected.push(match);if(selected.length===3)break;}
   for(const {candidate}of selected)importCandidate(db,candidate);
   for(const song of group){
    song.recordingIds=selected.filter(m=>m.matched.has(song.id)).map(m=>m.candidate.recording.id);
    song.status=song.recordingIds.length?'timed':!records.length?'no-recording':!records.some(r=>r.syncedLyrics)?'no-synced-lyrics':'unmatched-time';
    saveHumanSong(db,song);
   }
  }catch(error){errors++;for(const song of group){song.status='error';saveHumanSong(db,song);}console.log(`Lookup error: ${group[0].artist} — ${group[0].title}: ${error.message}`);}
  completed++;
  if(completed%25===0){checkpoint();console.log(`Processed ${completed}/${queue.length} songs; ${songs.filter(s=>s.status==='timed').length} source references timed; ${errors} errors.`);}
 }
}
try{
 console.log(`Imported all ${songs.length} source references; resolving ${queue.length} distinct clock-song queries.`);
 await Promise.all([worker(),worker()]);checkpoint();
 console.log('Finished:',JSON.stringify(songs.reduce((n,s)=>(n[s.status]=(n[s.status]??0)+1,n),{})));
}finally{db.close();}
