import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLrc, clockReferences, candidateFromRecord, entryFromCue, formatMs, spotifyLink, validCandidate } from '../lib/lyrics.ts';
import { playbackPlan, validEntry, audioKey } from '../lib/clock.ts';

const record={id:42,trackName:'Test',artistName:'Artist',albumName:'Album',duration:240,syncedLyrics:'[offset:100]\n[00:47.19][01:51.820] It is a quarter after one\n[03:10.00] No time here'};
test('LRC handles repeated tags, millisecond precision, offset metadata and CRLF',()=>{
 assert.deepEqual(parseLrc(record.syncedLyrics.replaceAll('\n','\r\n')).map(l=>l.ms),[47090,111720,189900]);
 assert.equal(parseLrc('[offset:-321]\n[00:47.19] later')[0].ms,47511);
 assert.equal(parseLrc('[00:01.00]<00:01.00> words <00:02.00> only')[0].text,'words  only');
 assert.deepEqual(parseLrc('[ar:Someone]\n[00:59.999] line\n[99:99] invalid').map(l=>l.ms),[59999]);
});
test('clock references support spoken times, AM/PM, punctuation and hyphens',()=>{
 for(const [text,time,twiceDaily] of [['quarter after one','01:15',true],['Half-past twelve','00:30',true],['quarter to four','03:45',true],['7 a.m., waking up','07:00',false],['10:15 Saturday night','22:15',false],["six o’clock already",'06:00',true],['four thirty','04:30',true],['Midnight','00:00',false],['12 PM','12:00',false],['12 AM','00:00',false]]){
  assert.deepEqual(clockReferences(text),[{time,twiceDaily}],text);
 }
 assert.deepEqual(clockReferences('I have five friends and nine lives'),[]);
});
test('recordings keep separate timings and provenance, with imported cues unverified',()=>{
 const a=candidateFromRecord(record,'2026-12-03T00:00:00Z');
 const b=candidateFromRecord({...record,id:43,duration:236,syncedLyrics:'[00:49.21] quarter after one'});
 assert.ok(validCandidate(a));assert.ok(validCandidate(b));
 assert.equal(a.cues[0].lineStartMs,47090);assert.equal(b.cues[0].lineStartMs,49210);
 assert.equal(a.cues[0].verified,false);assert.notEqual(a.recording.id,b.recording.id);
 assert.equal(a.recording.sourceUrl,'https://lrclib.net/api/get/42');
 const entry=entryFromCue(a,{...a.cues[0],correctionMs:320});
 assert.equal(validEntry(entry),true);assert.equal(entry.source,'local');
 assert.equal(entry.lyricSeconds,47.41);assert.equal(audioKey(entry),'lrclib-42');
 const plan=playbackPlan(entry,100000,90000);
 assert.equal(plan.offsetSeconds+(100000-plan.start)/1000,47.41);
});
test('external data rejects malformed recordings, invalid cues and out-of-range offsets',()=>{
 for(const bad of [null,{}, {...record,duration:-1},{...record,syncedLyrics:null}])assert.equal(candidateFromRecord(bad),null);
 const c=candidateFromRecord(record);
 assert.equal(validCandidate({...c,cues:[null]}),false);
 assert.equal(validCandidate({...c,cues:[{...c.cues[0],correctionMs:-999999}]}),false);
 assert.equal(validCandidate({...c,recording:{...c.recording,sourceUrl:'javascript:bad'}}),false);
 assert.equal(validEntry({...entryFromCue(c,c.cues[0]),correctionMs:1}),false);
});
test('Spotify identifiers are links, with safe search fallback',()=>{
 const r={title:'Test & title',artist:'Artist',spotifyTrackId:'1A2b3C4d5E6f7G8h9I0j1K'};
 assert.equal(spotifyLink(r),'https://open.spotify.com/track/1A2b3C4d5E6f7G8h9I0j1K');
 assert.ok(spotifyLink({...r,spotifyTrackId:'javascript:bad'}).startsWith('https://open.spotify.com/search/'));
 assert.equal(formatMs(59999),'01:00.00');
});
test('shipped catalog has valid recording-specific cues and matches recommended songs',()=>{
 const catalog=JSON.parse(readFileSync(new URL('../public/catalog.json',import.meta.url)));
 assert.ok(catalog.candidates.length>=20);
 for(const candidate of catalog.candidates){assert.equal(validCandidate(candidate),true,candidate.recording.id);for(const cue of candidate.cues)assert.ok(validEntry(entryFromCue(candidate,cue)),cue.id);}
 assert.ok(catalog.candidates.some(c=>c.recording.artist.toUpperCase()==='ABBA'&&c.cues.some(cue=>cue.clockTime==='00:30')));
});

// These forms previously disappeared from discovery or produced the wrong time.
test('recommended songs retain countdowns, alternatives, enumerated hours and morning context',()=>{
 for(const [text,time] of [["Two in the mornin'",'02:00'],['Woke up this morning at 11:11','11:11'],['2 minutes to midnight','23:58']]) {
  assert.deepEqual(clockReferences(text),[{time,twiceDaily:false}]);
 }
 assert.deepEqual(clockReferences('Eight-oh-five'),[{time:'08:05',twiceDaily:true}]);
 assert.deepEqual(clockReferences('Twenty five or 6 to 4').map(r=>r.time),['03:34','03:35']);
 const counted=['One, two, three o’clock, four o’clock rock','Five, six, seven o’clock, eight o’clock rock','Nine, ten, eleven o’clock, twelve o’clock rock'].flatMap(line=>clockReferences(line));
 assert.equal(new Set(counted.map(r=>r.time)).size,12);
 assert.deepEqual(clockReferences("It's seven o'clock", "Saturday Night's Alright"),[{time:'19:00',twiceDaily:false}]);
});

test('every additional recommendation is in the shipped timed catalog',()=>{
 const {candidates}=JSON.parse(readFileSync(new URL('../public/catalog.json',import.meta.url)));
 const recommendations=[
  ['Judas Priest',/Living After Midnight/i,'01:00'],['Snoop Dogg',/Gin.*Juice/i,'02:00'],
  ['Frank Sinatra',/One for My Baby/i,'02:45'],['Gary',/Quarter to Three/i,'02:45'],
  ['Chicago',/25 or 6 to 4/i,'03:34'],['Leonard Cohen',/Famous Blue Raincoat/i,'04:00'],
  ['The Who',/5[-:]15/i,'05:15'],['The Notorious B.I.G.',/Warning/i,'05:46'],
  ['Elton John',/Saturday Night/i,'19:00'],['Moby Grape',/8:05/i,'08:05'],
  ['Tiësto',/10:35/i,'10:35'],['Rufus Wainwright',/11:11/i,'11:11'],
  ['Iron Maiden',/2 Minutes to Midnight/i,'23:58'],['Bill Haley',/Rock Around the Clock/i,'01:00'],
 ];
 for(const [artist,title,time] of recommendations) assert.ok(candidates.some(c=>c.recording.artist.includes(artist)&&title.test(c.recording.title)&&c.cues.some(q=>q.clockTime===time)),`${artist}: ${title} at ${time}`);
});
