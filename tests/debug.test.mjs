import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildDebugSchedule} from '../lib/debug.ts';
import {INITIAL_ENTRIES,nextDebugCue} from '../lib/clock.ts';
const catalog=JSON.parse(readFileSync(new URL('../public/catalog.json',import.meta.url))).candidates;

test('a clock saved with only Lady A still steps through the full catalog in debug',()=>{
 const schedule=buildDebugSchedule(INITIAL_ENTRIES,catalog);
 assert.ok(schedule.length>12);
 assert.equal(new Set(schedule.map(e=>e.time)).size,schedule.length,'versions and repeated choruses must not duplicate a clock stop');
 let wall=new Date(2026,11,3,1,0).getTime(),last=null;
 const visited=[];
 for(let i=0;i<schedule.length+1;i++){
  const stop=nextDebugCue(schedule,wall,last);
  if(last!==null)assert.ok(stop.at>last);
  visited.push(stop.entry);last=stop.at;wall=stop.at-10000;
 }
 assert.ok(visited.some(e=>e.id===INITIAL_ENTRIES[0].id),'saved Lady A choice remains in the full schedule');
 assert.notEqual(visited[0].time,visited[1].time);
 assert.ok(new Set(visited.map(e=>e.title)).size>=8);
 assert.ok(visited.some(e=>Number(e.time.slice(0,2))>=12));
});
test('saved times and disabled slots override catalog suggestions without mutating saved cues',()=>{
 const saved=[{...INITIAL_ENTRIES[0],time:'02:00',twiceDaily:false,enabled:false}, {...INITIAL_ENTRIES[0],id:'chosen',title:'My choice',time:'04:00',twiceDaily:false}];
 const before=structuredClone(saved);
 const schedule=buildDebugSchedule(saved,catalog);
 assert.equal(schedule.some(e=>e.time==='02:00'),false);
 assert.equal(schedule.find(e=>e.time==='04:00').title,'My choice');
 assert.deepEqual(saved,before);
});

test('debug prefers a later refrain that leaves the complete seven-second lead-in',()=>{
 const candidate={recording:catalog[0].recording,cues:[
  {...catalog[0].cues[0],id:'early',clockTime:'10:35',twiceDaily:false,lineStartMs:730},
  {...catalog[0].cues[0],id:'later',clockTime:'10:35',twiceDaily:false,lineStartMs:8320},
 ]};
 const schedule=buildDebugSchedule([], [candidate]);
 assert.equal(schedule.length,1);assert.equal(schedule[0].id,'later');
});
