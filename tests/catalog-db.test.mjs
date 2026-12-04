import test from 'node:test';
import assert from 'node:assert/strict';
import { openCatalog, importCandidate } from '../scripts/catalog-db.mjs';
import { candidateFromRecord } from '../lib/lyrics.ts';
import { DatabaseSync } from 'node:sqlite';
import { scanSource } from '../scripts/catalog-scan.mjs';
test('SQLite reimports preserve reviewed corrections and keep versions separate',()=>{
 const db=openCatalog(':memory:');
 try {
 const a=candidateFromRecord({id:1,trackName:'Song',artistName:'Artist',albumName:'Album',duration:200,syncedLyrics:'[00:47.19] quarter after one'});
 const b=candidateFromRecord({id:2,trackName:'Song',artistName:'Artist',albumName:'Single',duration:210,syncedLyrics:'[00:49.21] quarter after one'});
 importCandidate(db,a);importCandidate(db,b);
 db.prepare('UPDATE cues SET correction_ms=150,verified=1 WHERE recording_id=?').run(a.recording.id);
 importCandidate(db,a);
 const rows=db.prepare('SELECT * FROM cues ORDER BY recording_id').all();
 assert.equal(rows.length,2);assert.equal(rows[0].correction_ms,150);assert.equal(rows[0].verified,1);assert.equal(rows[1].line_start_ms,49210);
 }finally{db.close();}
});
test('dump scanner joins the latest LRCLIB lyric revision, respects bounds, and leaves source intact',()=>{
 const source=new DatabaseSync(':memory:');const destination=openCatalog(':memory:');
 try{
 source.exec(`CREATE TABLE tracks(id INTEGER,name TEXT,artist_name TEXT,album_name TEXT,duration REAL,last_lyrics_id INTEGER);
 CREATE TABLE lyrics(id INTEGER,track_id INTEGER,synced_lyrics TEXT);
 INSERT INTO tracks VALUES(1,'Song','Artist','Album',200,11),(2,'Other','Artist','Album',200,12);
 INSERT INTO lyrics VALUES(10,1,'[00:10.00] six oclock'),(11,1,'[00:47.19] quarter after one'),(12,2,'[00:22.00] 7 AM');`);
 assert.deepEqual(scanSource(source,destination,1),{scanned:1,found:1});
 const row=destination.prepare('SELECT * FROM cues').get();assert.equal(row.line_start_ms,47190);assert.equal(row.clock_time,'01:15');
 assert.equal(source.prepare('SELECT COUNT(*) AS n FROM lyrics').get().n,3);
 }finally{source.close();destination.close();}
});
