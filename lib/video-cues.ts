import type { Entry } from './clock.ts';
export type YouTubeMatch = {videoId:string;durationSeconds:number;matchedAt:string};
export function validYouTubeMatch(value:unknown): value is YouTubeMatch {
 if(!value||typeof value!=='object')return false;
 const v=value as YouTubeMatch;
 return typeof v.videoId==='string'&&/^[\w-]{11}$/.test(v.videoId)&&Number.isFinite(v.durationSeconds)&&v.durationSeconds>0&&typeof v.matchedAt==='string';
}
export function videoMatchKey(entry:Entry){return `${entry.artist.toLowerCase()}|${entry.title.toLowerCase()}|${entry.recording?.durationMs??0}`;}
/** YouTube cues are a separate playback copy; album timestamps remain intact. */
export function videoEntry(entry:Entry,match?:YouTubeMatch|null):Entry|null {
 const videoId=entry.videoId||match?.videoId;
 if(!videoId)return null;
 const {recording: _recording,lineStartMs:_line,correctionMs:_correction,...rest}=entry;
 return {...rest,source:'youtube',videoId,lyricSeconds:entry.youtubeLyricSeconds??entry.lyricSeconds,verified:false};
}
export function parseYouTubeId(value:string):string {
 if(/^[\w-]{11}$/.test(value))return value;
 try {const url=new URL(value);if(url.hostname==='youtu.be')return parseYouTubeId(url.pathname.slice(1));
 if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(url.hostname))return parseYouTubeId(url.searchParams.get('v')??url.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})/)?.[1]??'');
 }catch{/* Input may still be incomplete. */}return '';
}
export function isoDuration(value:string):number {
 const m=value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);return m?Number(m[1]??0)*3600+Number(m[2]??0)*60+Number(m[3]??0):0;
}
export class YouTubeLookupError extends Error {
 retryAfterMs:number;
 constructor(message:string,retryAfterMs=60000){super(message);this.retryAfterMs=retryAfterMs;}
}
export async function findYouTube(entry:Entry,key:string,fetcher:typeof fetch=fetch):Promise<YouTubeMatch|null> {
 if(!key.trim())throw Error('Enter a YouTube Data API key in settings to match catalog songs.');
 const search=new URL('https://www.googleapis.com/youtube/v3/search');
 search.search=new URLSearchParams({key,part:'snippet',type:'video',videoEmbeddable:'true',videoSyndicated:'true',maxResults:'5',q:`${entry.artist} ${entry.title} official audio`}).toString();
 async function get(url:URL){const r=await fetcher(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw new YouTubeLookupError(r.status===403?'YouTube lookup was denied. Check the key, API access and daily quota.':`YouTube lookup failed (${r.status}).`,r.status===403?86400000:60000);return r.json();}
 const found=await get(search);const ids=(found.items??[]).map((v:{id?:{videoId?:string}})=>v.id?.videoId).filter((id:unknown)=>typeof id==='string'&&/^[\w-]{11}$/.test(id));
 if(!ids.length)return null;
 const details=new URL('https://www.googleapis.com/youtube/v3/videos');details.search=new URLSearchParams({key,part:'contentDetails,status',id:ids.join(',')}).toString();
 const data=await get(details);const duration=(entry.recording?.durationMs??0)/1000;
 const candidates=(data.items??[]).filter((v:{id:string;status?:{embeddable?:boolean};contentDetails?:{duration?:string}})=>/^[\w-]{11}$/.test(v.id)&&v.status?.embeddable&&isoDuration(v.contentDetails?.duration??'')>entry.lyricSeconds)
 .map((v:{id:string;contentDetails:{duration:string}})=>({videoId:v.id,durationSeconds:isoDuration(v.contentDetails.duration),matchedAt:new Date().toISOString()})) as YouTubeMatch[];
 // An intro or an alternate edit can invalidate every album lyric timestamp.
 return candidates.sort((a,b)=>Math.abs(a.durationSeconds-duration)-Math.abs(b.durationSeconds-duration)).find(v=>duration>0&&Math.abs(v.durationSeconds-duration)<=2)??null;
}
