import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { candidateFromRecord } from '../lib/lyrics.ts';
import { importCandidate } from './catalog-db.mjs';

const quote=s=>'"'+s.replaceAll('"','""')+'"';
export function scanSource(source,destination,max=100000) {
 const tables=source.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(t=>t.name);
 const columns=table=>source.prepare(`PRAGMA table_info(${quote(table)})`).all().map(c=>c.name);
 let query;
 // LRCLIB's published schema stores metadata and lyric revisions in separate tables.
 if(tables.includes('tracks')&&tables.includes('lyrics')&&columns('tracks').includes('last_lyrics_id')&&columns('lyrics').includes('synced_lyrics')) {
  query=`SELECT t.id,t.name AS trackName,t.artist_name AS artistName,
    COALESCE(t.album_name,'') AS albumName,t.duration,l.synced_lyrics AS syncedLyrics
    FROM tracks t JOIN lyrics l ON l.id=t.last_lyrics_id WHERE l.synced_lyrics IS NOT NULL`;
 } else {
  for(const table of tables) {
   const cols=columns(table);const pick=(...names)=>names.find(n=>cols.includes(n));
   const mapping={id:pick('id'),trackName:pick('track_name','trackName','name'),artistName:pick('artist_name','artistName'),albumName:pick('album_name','albumName'),duration:pick('duration'),syncedLyrics:pick('synced_lyrics','syncedLyrics')};
   if(Object.values(mapping).every(Boolean)) {
    const fields=Object.entries(mapping).map(([alias,col])=>`${quote(col)} AS ${quote(alias)}`).join(',');
    query=`SELECT ${fields} FROM ${quote(table)} WHERE ${quote(mapping.syncedLyrics)} IS NOT NULL`;break;
   }
  }
 }
 if(!query)throw Error('Unsupported dump schema: expected LRCLIB tracks + lyrics tables, or a flat synced-lyrics table.');
 let scanned=0,found=0;
 for(const row of source.prepare(query).iterate()) {
  if(scanned>=max)break;scanned++;
  const candidate=candidateFromRecord(row);
  if(candidate?.cues.length){importCandidate(destination,candidate);found++;}
 }
 return {scanned,found};
}
export function scanDump(path,destination,max) {
 const source=new DatabaseSync(resolve(path),{readOnly:true});
 try{const result=scanSource(source,destination,max);console.log(`Scanned ${result.scanned} recordings; found ${result.found} with clock references.`);return result;}
 finally{source.close();}
}
