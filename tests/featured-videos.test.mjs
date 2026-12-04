import test from 'node:test';import assert from 'node:assert/strict';
import {FEATURED_VIDEO_ENTRIES,calibrateFeaturedVideos} from '../lib/featured-videos.ts';
import {INITIAL_ENTRIES,validEntry,nextDebugCue} from '../lib/clock.ts';
import {buildDebugSchedule} from '../lib/debug.ts';import {videoPlaybackPlan,videoWarmupSeconds} from '../lib/video-reveal.ts';
test('all five official videos are enabled, have distinct clock times and allow the complete pre-roll',()=>{
 assert.equal(FEATURED_VIDEO_ENTRIES.length,5);
 assert.deepEqual(FEATURED_VIDEO_ENTRIES.map(e=>e.time),['00:30','02:00','03:00','06:00','21:00']);
 assert.equal(new Set(FEATURED_VIDEO_ENTRIES.map(e=>e.videoId)).size,5);
 for(const entry of FEATURED_VIDEO_ENTRIES){assert.ok(validEntry(entry),entry.title);assert.equal(entry.enabled,true);assert.equal(entry.verified,false);
  const plan=videoPlaybackPlan(entry,100000,80000);assert.equal(plan.start,88000);assert.equal(videoWarmupSeconds(entry,plan.offsetSeconds),5);
 }
 const schedule=buildDebugSchedule([...FEATURED_VIDEO_ENTRIES,...INITIAL_ENTRIES],[]);
 let target=null;const visited=[];
 for(let i=0;i<schedule.length;i++){const next=nextDebugCue(schedule,new Date(2026,11,3,0,0).getTime(),target);visited.push(next.entry.title);target=next.at;}
 for(const entry of FEATURED_VIDEO_ENTRIES)assert.ok(visited.includes(entry.title));
});

test('listening corrections align each phrase without changing pre-roll',async()=>{
 const {videoEntry}=await import('../lib/video-cues.ts');
 const deltas=[1.5,4,2,1,2];
 const old=FEATURED_VIDEO_ENTRIES.map(e=>({...e,youtubeLyricSeconds:e.lyricSeconds,enabled:false}));
 const fixed=calibrateFeaturedVideos(old);
 for(let i=0;i<fixed.length;i++){
  const video=videoEntry(fixed[i]);const plan=videoPlaybackPlan(video,100000,80000);
  const actualPhrase=old[i].lyricSeconds+deltas[i];
  assert.ok(Math.abs(plan.start+(actualPhrase-plan.offsetSeconds)*1000-100000)<.001);
  assert.equal(fixed[i].lyricSeconds,old[i].lyricSeconds);assert.equal(fixed[i].enabled,false);
 }
 assert.deepEqual(calibrateFeaturedVideos(fixed),fixed,'migration is idempotent');
 const custom={...old[0],youtubeLyricSeconds:37.25};assert.deepEqual(calibrateFeaturedVideos([custom]),[custom]);
});

test("later ABBA refinement updates the previous correction once",()=>{const e={...FEATURED_VIDEO_ENTRIES[0],youtubeLyricSeconds:38};assert.equal(calibrateFeaturedVideos([e])[0].youtubeLyricSeconds,37.5);});
