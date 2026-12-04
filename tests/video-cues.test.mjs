import test from 'node:test';import assert from 'node:assert/strict';
import {findYouTube,videoEntry,parseYouTubeId,isoDuration,validYouTubeMatch} from '../lib/video-cues.ts';
import {candidateFromRecord,entryFromCue} from '../lib/lyrics.ts';import {validEntry,playbackPlan} from '../lib/clock.ts';
const candidate=candidateFromRecord({id:42,trackName:'Song',artistName:'Artist',albumName:'Album',duration:240,syncedLyrics:'[00:47.19] quarter after one'});
const entry=entryFromCue(candidate,candidate.cues[0]);
test('video cue copies preserve album timing and keep a separate calibrated video position',()=>{
 const saved={...entry,videoId:'abcdefghijk',youtubeLyricSeconds:62.5};const before=structuredClone(saved);
 assert.ok(validEntry(saved));assert.equal(validEntry({...saved,youtubeLyricSeconds:NaN}),false);
 const video=videoEntry(saved);assert.equal(video.lyricSeconds,62.5);assert.equal(video.source,'youtube');assert.ok(validEntry(video));
 assert.equal(playbackPlan(video,100000,93000).offsetSeconds,55.5);assert.deepEqual(saved,before);assert.equal(videoEntry(entry),null);
});
test('video links only accept known YouTube hosts and valid IDs',()=>{
 for(const value of ['abcdefghijk','https://youtu.be/abcdefghijk?t=1','https://www.youtube.com/watch?v=abcdefghijk','https://www.youtube.com/embed/abcdefghijk'])assert.equal(parseYouTubeId(value),'abcdefghijk');
 for(const value of ['https://evil.example/watch?v=abcdefghijk','javascript:bad','short','https://www.youtube.com/watch?v=short'])assert.equal(parseYouTubeId(value),'');
 assert.equal(isoDuration('PT1H2M3S'),3723);assert.equal(isoDuration('PT4M'),240);
});
test('automatic matches require embeddability and the matching album duration',async()=>{
 const urls=[];const mock=async url=>{urls.push(new URL(url));return {ok:true,json:async()=>urls.length===1?{items:[{id:{videoId:'abcdefghijk'}},{id:{videoId:'12345678901'}}]}:{items:[{id:'abcdefghijk',status:{embeddable:true},contentDetails:{duration:'PT4M40S'}},{id:'12345678901',status:{embeddable:true},contentDetails:{duration:'PT4M1S'}}]}};};
 const match=await findYouTube(entry,'test-key',mock);assert.equal(match.videoId,'12345678901');assert.ok(validYouTubeMatch(match));
 assert.equal(urls[0].hostname,'www.googleapis.com');assert.equal(urls[0].searchParams.get('videoEmbeddable'),'true');
 assert.equal(urls[1].pathname,'/youtube/v3/videos');assert.equal(videoEntry(entry,match).lyricSeconds,entry.lyricSeconds);
});
test('missing keys, quota errors and mismatched edits never create guessed video mappings',async()=>{
 await assert.rejects(findYouTube(entry,''),/API key/);
 await assert.rejects(findYouTube(entry,'key',async()=>({ok:false,status:403})),/quota/);
 let n=0;const mock=async()=>({ok:true,json:async()=>++n===1?{items:[{id:{videoId:'abcdefghijk'}}]}:{items:[{id:'abcdefghijk',status:{embeddable:true},contentDetails:{duration:'PT5M'}},{id:'12345678901',status:{embeddable:false},contentDetails:{duration:'PT4M'}}]}});
 assert.equal(await findYouTube(entry,'key',mock),null);
});
