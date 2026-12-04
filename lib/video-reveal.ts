import { LEAD_SECONDS, type Entry } from './clock.ts';
export const VIDEO_WARMUP_SECONDS=5;
export const VIDEO_LEAD_SECONDS=VIDEO_WARMUP_SECONDS+LEAD_SECONDS;
export const IRIS_SECONDS=1.2;
export const VIDEO_TAIL_SECONDS=8;
/** Extra pre-roll is taken from the video, without moving its marked lyric. */
export function videoPlaybackPlan(entry:Pick<Entry,'lyricSeconds'>,target:number,now:number){
 const lead=Math.min(VIDEO_LEAD_SECONDS,entry.lyricSeconds);
 const start=target-lead*1000;
 return {start,delaySeconds:Math.max(0,(start-now)/1000),offsetSeconds:Math.max(0,entry.lyricSeconds-lead+Math.max(0,(now-start)/1000)),end:target+VIDEO_TAIL_SECONDS*1000};
}
export function videoWarmupSeconds(entry:Pick<Entry,'lyricSeconds'>,offsetSeconds:number){
 return Math.min(VIDEO_WARMUP_SECONDS,Math.max(0,entry.lyricSeconds-offsetSeconds-LEAD_SECONDS));
}
