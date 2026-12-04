import test from 'node:test';import assert from 'node:assert/strict';
import {videoPlaybackPlan,videoWarmupSeconds} from '../lib/video-reveal.ts';
import {cueFade} from '../lib/fade.ts';import {playbackPlan} from '../lib/clock.ts';
test('video adds five muted seconds before the existing two-second fade and five-second lead',()=>{
 const e={lyricSeconds:75};const plan=videoPlaybackPlan(e,100000,80000);
 assert.equal(plan.start,88000);assert.equal(plan.offsetSeconds,63);assert.equal(videoWarmupSeconds(e,63),5);
 assert.equal(cueFade(e,plan.offsetSeconds+5).initialGain,0);
 assert.equal(cueFade(e,plan.offsetSeconds+6).initialGain,.5);
 assert.equal(cueFade(e,plan.offsetSeconds+7).initialGain,1);
 assert.equal(plan.offsetSeconds+12,75);assert.equal(plan.end,108000);
 assert.equal(playbackPlan(e,100000,80000).start,93000,'local audio keeps its existing seven-second lead');
});
test('late starts and short intros never invent negative source positions or move the target',()=>{
 const e={lyricSeconds:75};const late=videoPlaybackPlan(e,100000,90000);
 assert.equal(late.offsetSeconds,65);assert.equal(videoWarmupSeconds(e,late.offsetSeconds),3);
 assert.equal(late.offsetSeconds+(100000-90000)/1000,75);
 for(const seconds of [0,.5,6,8,10]){
  const plan=videoPlaybackPlan({lyricSeconds:seconds},100000,80000);
  assert.ok(plan.offsetSeconds>=0);assert.ok(videoWarmupSeconds({lyricSeconds:seconds},plan.offsetSeconds)<=5);
  assert.equal(plan.offsetSeconds+(100000-plan.start)/1000,seconds);
 }
});

test('the six-second Lady A correction puts the measured video phrase at the clock target',async()=>{
 const {INITIAL_ENTRIES}=await import('../lib/clock.ts');const {videoEntry}=await import('../lib/video-cues.ts');
 const video=videoEntry(INITIAL_ENTRIES[0]);const target=100000;
 const plan=videoPlaybackPlan(video,target,80000);
 assert.equal(video.lyricSeconds,69);assert.equal(plan.start,88000);assert.equal(plan.offsetSeconds,57);
 assert.equal(plan.start+(69-plan.offsetSeconds)*1000,target);
 const old=videoPlaybackPlan({lyricSeconds:75},target,80000);
 assert.equal(old.start+(69-old.offsetSeconds)*1000,target-6000);
});
