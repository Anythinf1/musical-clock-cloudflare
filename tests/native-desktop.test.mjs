import test from 'node:test';import assert from 'node:assert/strict';
import {parseNativeSettings,CLOCK_STYLES} from '../lib/native-desktop.ts';
import {FEATURED_VIDEO_ENTRIES} from '../lib/featured-videos.ts';
import {INITIAL_ENTRIES} from '../lib/clock.ts';
const base=()=>({musicEnabled:true,volume:65,style:'classic',ticking:true,entries:[...FEATURED_VIDEO_ENTRIES,...INITIAL_ENTRIES]});
test('native live settings accept playable cues and preserve precise custom corrections',()=>{
 const value=base();value.entries=value.entries.map((e,i)=>i?e:{...e,enabled:false,youtubeLyricSeconds:37.875});
 assert.deepEqual(parseNativeSettings(value),value);
 for(const volume of [0,100])for(const style of Object.keys(CLOCK_STYLES))assert.ok(parseNativeSettings({...value,volume,style}));
});
test('invalid native preferences cannot replace clock settings or cue data',()=>{
 const value=base();
 for(const change of [{volume:NaN},{volume:-1},{volume:101},{style:'unknown'},{style:12},{musicEnabled:'true'},{ticking:1},{entries:[]},{entries:[{...value.entries[0],time:'25:00'}]},{entries:[{...value.entries[0],youtubeLyricSeconds:-1}]}])assert.equal(parseNativeSettings({...value,...change}),null);
 for(const value of [null,{},false])assert.equal(parseNativeSettings(value),null);
});

test('old native preferences retain song choices and timing when adopting styles',()=>{
 const value=base();delete value.style;value.borderWidth=12;
 value.entries=value.entries.map((e,i)=>i?e:{...e,enabled:false,youtubeLyricSeconds:37.875});
 const parsed=parseNativeSettings(value);assert.equal(parsed.style,'classic');assert.deepEqual(parsed.entries,value.entries);
});
