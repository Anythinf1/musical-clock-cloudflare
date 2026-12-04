import test from 'node:test';
import assert from 'node:assert/strict';
import { cueFade, scheduleCueFade } from '../lib/fade.ts';
import { playbackPlan } from '../lib/clock.ts';

test('every cue gets a two-second fade plus five full-volume seconds before the lyric',()=>{
 const entry={lyricSeconds:47.19};
 const plan=playbackPlan(entry,100000,90000);
 assert.equal(plan.start,93000);
 assert.equal(plan.offsetSeconds,40.19);
 const events=[];
 const param={setValueAtTime:(value,time)=>events.push(['set',value,time]),linearRampToValueAtTime:(value,time)=>events.push(['ramp',value,time])};
 scheduleCueFade(param,20,entry,plan.offsetSeconds);
 assert.deepEqual(events,[['set',0,20],['ramp',1,22]]);
 assert.equal(cueFade(entry,41.19).initialGain,0.5);
 assert.equal(cueFade(entry,47.19).initialGain,1);
 assert.equal(plan.offsetSeconds+7,entry.lyricSeconds);
 assert.equal(7-events[1][2]+events[0][2],5,'five seconds at full volume remain after the fade');
});
test('late starts resume the fade instead of delaying or fading over the lyric',()=>{
 const entry={lyricSeconds:47.19};
 assert.deepEqual(cueFade(entry,41.19),{initialGain:0.5,remainingSeconds:1});
 assert.deepEqual(cueFade(entry,44.19),{initialGain:1,remainingSeconds:0});
});
test('short lead-ins finish the fade by the lyric, including a lyric at the start of a track',()=>{
 assert.deepEqual(cueFade({lyricSeconds:0.5},0),{initialGain:0,remainingSeconds:0.5});
 assert.deepEqual(cueFade({lyricSeconds:0.5},0.5),{initialGain:1,remainingSeconds:0});
 assert.deepEqual(cueFade({lyricSeconds:0},0),{initialGain:1,remainingSeconds:0});
});
