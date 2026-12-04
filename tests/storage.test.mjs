import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCatalog, loadEntries, installFeaturedVideos, saveEntries, readCatalog, cacheCandidates, parseBackup, readSetting, saveDebugMode } from '../lib/catalog-store.ts';
import { storeAudio, readAudio } from '../lib/audio-store.ts';
import { INITIAL_ENTRIES } from '../lib/clock.ts';
import { candidateFromRecord, entryFromCue } from '../lib/lyrics.ts';

test('legacy database upgrade preserves audio and migrates saved cues only once',async()=>{
 const old=await new Promise((resolve,reject)=>{const req=indexedDB.open('song-oclock-audio',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
 await new Promise((resolve,reject)=>{const tx=old.transaction('files','readwrite');tx.objectStore('files').put(new Blob(['audio']),'existing-file');tx.oncomplete=resolve;tx.onerror=reject;});old.close();
 const legacy=[{...INITIAL_ENTRIES[0],id:'existing-cue',lyricSeconds:82.3}];
 assert.deepEqual(await loadEntries(JSON.stringify(legacy),INITIAL_ENTRIES),legacy);
 assert.equal(await (await readAudio('existing-file')).text(),'audio');
 await saveEntries([]);
 assert.deepEqual(await loadEntries(JSON.stringify(legacy),INITIAL_ENTRIES),[],'an intentionally empty collection must not resurrect old defaults');
});
test('recordings, precise corrections and verification survive database reloads and backups',async()=>{
 const candidate=candidateFromRecord({id:42,trackName:'Test',artistName:'Artist',albumName:'Album',duration:240,syncedLyrics:'[00:47.19] quarter after one'});
 const entry=entryFromCue(candidate,{...candidate.cues[0],correctionMs:321,verified:true});
 await cacheCandidates([candidate]);await saveEntries([entry]);
 assert.deepEqual(await loadEntries(null,[]),[entry]);
 assert.deepEqual(await readCatalog(),[candidate]);
 assert.deepEqual(parseBackup(JSON.parse(JSON.stringify({version:1,entries:[entry],candidates:[candidate]}))),{entries:[entry],candidates:[candidate]});
 await storeAudio('lrclib-42',new Blob(['shared audio']));
 assert.equal(await(await readAudio('lrclib-42')).text(),'shared audio');
 await storeAudio('lrclib-42',null);assert.equal(await readAudio('lrclib-42'),undefined);
});
test('invalid backups and writes cannot overwrite valid saved cues',async()=>{
 const before=await loadEntries(null,[]);
 await assert.rejects(saveEntries([{...INITIAL_ENTRIES[0],time:'27:00'}]));
 assert.throws(()=>parseBackup({version:1,entries:[null],candidates:[]}));
 assert.throws(()=>parseBackup({version:1,entries:[INITIAL_ENTRIES[0],INITIAL_ENTRIES[0]],candidates:[]}));
 assert.deepEqual(await loadEntries(null,[]),before);
});
test('debug mode defaults off and persists independently of song and audio data',async()=>{
 const before=await loadEntries(null,[]);
 assert.equal(await readSetting('debugMode'),undefined);
 await saveDebugMode(true);assert.equal(await readSetting('debugMode'),true);
 await saveDebugMode(false);assert.equal(await readSetting('debugMode'),false);
 assert.deepEqual(await loadEntries(null,[]),before);
});

test('an updated source catalog reaches cached browsers without losing listening corrections',()=>{
 const cached=candidateFromRecord({id:700,trackName:'Song',artistName:'Artist',albumName:'Album',duration:240,syncedLyrics:'[00:47.19] quarter after one'},'2026-12-01T00:00:00Z');
 const snapshot=candidateFromRecord({id:700,trackName:'Song',artistName:'Artist',albumName:'Album',duration:240,syncedLyrics:'[00:48.00] quarter after one\n[01:30.00] 7 PM'},'2026-12-03T00:00:00Z');
 const corrected={...cached,cues:cached.cues.map(c=>({...c,correctionMs:123,verified:true})),recording:{...cached.recording,spotifyTrackId:'1A2b3C4d5E6f7G8h9I0j1K'}};
 const before=structuredClone(corrected);
 const merged=mergeCatalog([snapshot],[corrected])[0];
 assert.equal(merged.cues.length,3);assert.ok(merged.cues.some(c=>c.clockTime==='19:00'));
 assert.equal(merged.cues.find(c=>c.verified).correctionMs,123);assert.equal(merged.recording.spotifyTrackId,corrected.recording.spotifyTrackId);
 assert.deepEqual(corrected,before);
 assert.deepEqual(mergeCatalog([snapshot],[cached])[0].cues,snapshot.cues,'unreviewed cache must not hide fresh source timings');
});

test('Lady A calibration updates existing defaults once without changing album timing or custom edits',async()=>{
 const original={...INITIAL_ENTRIES[0],youtubeLyricSeconds:undefined,lyricSeconds:75,enabled:false};
 const custom={...original,id:'custom',youtubeLyricSeconds:71.25};
 await saveEntries([original,custom]);await storeAudio('need-you-now',new Blob(['existing audio']));
 const loaded=await loadEntries(null,INITIAL_ENTRIES);
 assert.equal(loaded[0].youtubeLyricSeconds,69);assert.equal(loaded[0].lyricSeconds,75);assert.equal(loaded[0].enabled,false);
 assert.deepEqual(loaded[1],custom);assert.equal(await(await readAudio('need-you-now')).text(),'existing audio');
 assert.deepEqual(await loadEntries(null,INITIAL_ENTRIES),loaded,'reloading must not subtract six seconds again');
 await saveEntries([{...original,youtubeLyricSeconds:70.5}]);assert.equal((await loadEntries(null,[]))[0].youtubeLyricSeconds,70.5);
});

test('the requested official-video pack installs once and preserves existing choices and removals',async()=>{
 const previous=[{...INITIAL_ENTRIES[0],youtubeLyricSeconds:70.5}, {...INITIAL_ENTRIES[0],id:'custom-slot',title:'My custom choice',time:'06:00',twiceDaily:false}];
 await saveEntries(previous);const installed=await installFeaturedVideos(previous);
 assert.equal(installed.length,7);assert.deepEqual(installed.slice(-2),previous);
 assert.equal(new Set(installed.map(e=>e.id)).size,7);
 assert.deepEqual(await loadEntries(null,[]),installed);
 assert.deepEqual(await installFeaturedVideos(installed),installed,'reload must not duplicate imported videos');
 await saveEntries(previous);assert.deepEqual(await installFeaturedVideos(previous),previous,'removed videos must not reappear on reload');
});
