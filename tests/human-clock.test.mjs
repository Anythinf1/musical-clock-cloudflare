import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {humanClockTime,validHumanSong} from '../lib/human-clock.ts';
import {sameSong,matchHumanRecord} from '../scripts/human-clock-match.mjs';
import {openCatalog,saveHumanSong,importCandidate} from '../scripts/catalog-db.mjs';
const source={id:'human-01234567890123456789',artist:'The Artist',title:'A Song',timeLabel:'1:15pm',clockTime:'13:15',twiceDaily:false,contributor:'Contributor',sourceUrl:'https://humanclock.com/songlist',fetchedAt:'2026-12-03T00:00:00Z',status:'pending',recordingIds:[]};
const record={id:42,trackName:'Song',artistName:'Artist',albumName:'Album',duration:240,syncedLyrics:'[00:47.19] quarter after one\n[01:30.00] quarter after one'};

test('Human Clock time labels preserve midnight, noon and weekday-only references',()=>{
 assert.equal(humanClockTime('12:00am'),'00:00');assert.equal(humanClockTime('12:00pm'),'12:00');
 assert.equal(humanClockTime('17:00pm'),'17:00');assert.equal(humanClockTime('0:11'),'00:11');assert.equal(humanClockTime('18:05'),'18:05');
 assert.equal(humanClockTime('1:15pm'),'13:15');assert.equal(humanClockTime('1:15'),'01:15');
 for(const label of ['Monday','13:00am','24:00','1:60am','unknown'])assert.equal(humanClockTime(label),null);
 assert.equal(validHumanSong(source),true);assert.equal(validHumanSong({...source,clockTime:'25:15'}),false);
});
test('matching requires the correct song and refines ambiguous cues without inventing offsets',()=>{
 assert.equal(sameSong(record,source),true);
 assert.equal(sameSong({...record,artistName:'Cover Artist'},source),false);
 assert.equal(sameSong({...record,trackName:'Another Song'},source),false);
 const match=matchHumanRecord(record,[source]);
 assert.ok(match.matched.has(source.id));
 assert.deepEqual(match.candidate.cues.map(c=>[c.clockTime,c.twiceDaily,c.lineStartMs,c.verified]),[['13:15',false,47190,false],['13:15',false,90000,false]]);
 assert.equal(matchHumanRecord({...record,syncedLyrics:null},[source]),null);
 assert.equal(matchHumanRecord({...record,syncedLyrics:'[00:10] seven oclock'},[source]).matched.size,0);
 assert.equal(matchHumanRecord({...record,syncedLyrics:'[00:10] 1:15 am'},[source]).matched.size,0,'an explicit AM lyric must not match a PM reference');
});
test('unparsed curated phrases use an exact quoted lyric line, with no guessed offsets',()=>{
 const song={...source,clockTime:'02:55',timeLabel:'2:55am',quote:"Now it's two fifty-five and I'm awake"};
 const recording={...record,syncedLyrics:"[00:32.42] Now it's two fifty-five and I'm awake"};
 const result=matchHumanRecord(recording,[song]);
 assert.ok(result.matched.has(song.id));assert.equal(result.candidate.cues[0].lineStartMs,32420);
 assert.equal(result.candidate.cues[0].clockTime,'02:55');assert.equal(result.candidate.cues[0].verified,false);
 assert.equal(matchHumanRecord({...recording,syncedLyrics:'[00:32.42] Different words at two fifty-five'},[song]).matched.size,0);
 assert.equal(matchHumanRecord({...recording,syncedLyrics:'[00:32.42] A line with no numbers'},[{...song,quote:'A line with no numbers'}]).matched.size,0);
 assert.equal(matchHumanRecord({...recording,syncedLyrics:'[00:32.42] It is 1:15 in the morning'},[{...source,quote:'It is 1:15 in the morning'}]).matched.size,0,'exact quotation cannot override an explicit conflicting AM/PM');
});
test('source rows and recording imports preserve reviewed SQLite cue corrections',()=>{
 const db=openCatalog(':memory:');
 try{
  const {candidate}=matchHumanRecord(record,[source]);importCandidate(db,candidate);saveHumanSong(db,source);
  db.prepare('UPDATE cues SET verified=1,correction_ms=125 WHERE id=?').run(candidate.cues[0].id);
  importCandidate(db,candidate);saveHumanSong(db,{...source,status:'timed',recordingIds:['lrclib-42']});
  assert.equal(db.prepare('SELECT count(*) n FROM human_songs').get().n,1);
  assert.equal(db.prepare('SELECT correction_ms FROM cues WHERE id=?').get(candidate.cues[0].id).correction_ms,125);
 }finally{db.close();}
});
test('HTML extraction handles entities, missing titles and mobile duplication with stable IDs',()=>{
 const fixture='<table><tr class="tsList_row"><td>1:00am</td><td>Artist &amp; Friends<br/><i>Song</i></td><td>words</td><td>Person</td></tr><tr class="tsList_row"><td>Monday</td><td>Artist<br/><i></i></td><td>words</td><td>Other</td></tr></table><div class="tsList_stackedItem">duplicated mobile view</div>';
 const script="import runpy,json,sys; m=runpy.run_path('scripts/human-clock-parse.py'); print(json.dumps(m['parse'](sys.stdin.read())))";
 const parse=()=>JSON.parse(execFileSync('python3',['-c',script],{input:fixture,encoding:'utf8'}));
 const a=parse();assert.deepEqual(a,parse());assert.equal(a.length,2);assert.equal(a[0].artist,'Artist & Friends');assert.equal(a[1].title,'');
});
test('the entire source list is shipped and unresolved songs never acquire fake recording IDs',()=>{
 const catalog=JSON.parse(readFileSync(new URL('../public/human-clock.json',import.meta.url)));
 assert.equal(catalog.songs.length,1413);assert.equal(new Set(catalog.songs.map(s=>s.id)).size,1413);
 for(const song of catalog.songs){assert.ok(validHumanSong(song),song.id);assert.notEqual(song.status,'pending',song.id);if(song.status!=='timed')assert.deepEqual(song.recordingIds,[]);}
 assert.equal(catalog.songs.filter(s=>s.status==='weekday-only').length,13);
 const recordings=JSON.parse(readFileSync(new URL('../public/catalog.json',import.meta.url))).candidates;
 const ids=new Set(recordings.map(c=>c.recording.id));
 for(const song of catalog.songs)for(const id of song.recordingIds){assert.ok(ids.has(id),`missing ${id}`);assert.ok(recordings.find(c=>c.recording.id===id).cues.some(c=>c.clockTime===song.clockTime));}
});
