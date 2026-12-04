import { calibrateFeaturedVideos, FEATURED_VIDEO_ENTRIES, FEATURED_VIDEO_PACK_KEY } from "./featured-videos.ts";
import { openMusicDatabase } from "./audio-store.ts";
import { validEntry, type Entry } from "./clock.ts";
import { validCandidate, type Candidate } from "./lyrics.ts";

export async function readSetting<T>(key: string): Promise<T | undefined> {
  const db=await openMusicDatabase();
  try { return await new Promise<T | undefined>((resolve,reject)=>{
    const request=db.transaction("settings").objectStore("settings").get(key);
    request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error);
  }); } finally {db.close();}
}
export async function saveSetting(key:string,value:unknown) {
  const db=await openMusicDatabase();
  try { await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("settings","readwrite");
    tx.objectStore("settings").put(value,key);
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  }); } finally {db.close();}
}
export async function saveDebugMode(enabled: boolean) { await saveSetting("debugMode",enabled); }
export async function saveEntries(entries: Entry[]) {
  if (entries.length>1000 || !entries.every(validEntry)) throw new Error("Invalid saved song cues.");
  const db=await openMusicDatabase();
  try { await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("settings","readwrite");
    tx.objectStore("settings").put(entries,"entries");
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  }); } finally {db.close();}
}
// Ryder measured the original video cue six seconds early. Only replace the
// starter's old 75-second estimate; preserve custom video and audio calibration.
function calibrateStarterVideo(entries:Entry[]):Entry[] {
  return entries.map(entry=>entry.id==='need-you-now'&&entry.videoId==='eM213aMKTHg'
    &&entry.lyricSeconds===75&&(entry.youtubeLyricSeconds===undefined||entry.youtubeLyricSeconds===75)
      ?{...entry,youtubeLyricSeconds:69}:entry);
}
export async function loadEntries(legacy: string | null, initial: Entry[]): Promise<Entry[]> {
  const saved=await readSetting<unknown>("entries");
  if (saved !== undefined) {
    if (!Array.isArray(saved) || saved.length>1000 || !saved.every(validEntry)) throw new Error("Saved cues could not be read. Export your data before resetting storage.");
    const calibrated=calibrateFeaturedVideos(calibrateStarterVideo(saved));
    if(calibrated.some((entry,index)=>entry!==saved[index]))await saveEntries(calibrated);
    return calibrated;
  }
  let entries=initial;
  if (legacy) {
    const parsed:unknown=JSON.parse(legacy);
    if (!Array.isArray(parsed) || parsed.length>1000 || !parsed.every(validEntry)) throw new Error("The old song settings could not be migrated.");
    entries=parsed;
  }
  entries=calibrateFeaturedVideos(calibrateStarterVideo(entries));
  await saveEntries(entries);
  return entries;
}
/** Install requested videos once, without replacing saved choices or audio. */
export async function installFeaturedVideos(entries:Entry[]):Promise<Entry[]> {
  if(await readSetting(FEATURED_VIDEO_PACK_KEY)===true)return entries;
  const normalize=(value:string)=>value.toLowerCase().replace(/\([^)]*\)/g,'').replace(/\bthe\b/g,'').replace(/[^a-z0-9]/g,'');
  const additions=FEATURED_VIDEO_ENTRIES.filter(video=>!entries.some(entry=>entry.id===video.id||entry.videoId===video.videoId
    ||normalize(entry.title)===normalize(video.title)&&normalize(entry.artist)===normalize(video.artist)));
  // Existing choices come last so they retain priority at occupied clock times.
  const merged=[...additions,...entries];
  if(merged.length>1000||!merged.every(validEntry))throw Error('The song collection cannot accept these videos.');
  const db=await openMusicDatabase();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('settings','readwrite');const settings=tx.objectStore('settings');
    settings.put(merged,'entries');settings.put(true,FEATURED_VIDEO_PACK_KEY);
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
  return merged;
}
export async function readCatalog(): Promise<Candidate[]> {
  const db=await openMusicDatabase();
  try { return await new Promise<Candidate[]>((resolve,reject)=>{
    const req=db.transaction("catalog").objectStore("catalog").getAll();
    req.onsuccess=()=>resolve(req.result.filter(validCandidate));req.onerror=()=>reject(req.error);
  }); } finally {db.close();}
}
export async function cacheCandidates(candidates: Candidate[]) {
  if (!candidates.every(validCandidate)) throw new Error("Invalid recording metadata.");
  const db=await openMusicDatabase();
  try { await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("catalog","readwrite");
    for (const candidate of candidates) tx.objectStore("catalog").put(candidate,candidate.recording.id);
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  }); } finally {db.close();}
}

export function parseBackup(value: unknown): {entries:Entry[];candidates:Candidate[]} {
  if (!value || typeof value!=="object") throw new Error("Not a music clock backup.");
  const b=value as {version?:unknown;entries?:unknown;candidates?:unknown};
  if (b.version!==1 || !Array.isArray(b.entries) || b.entries.length>1000 || !b.entries.every(validEntry)
    || !Array.isArray(b.candidates) || b.candidates.length>10000 || !b.candidates.every(validCandidate)) throw new Error("This backup contains invalid songs or recordings.");
  if (new Set(b.entries.map(e=>e.id)).size!==b.entries.length) throw new Error("Duplicate song IDs in backup.");
  return {entries:b.entries,candidates:b.candidates};
}

/** Refresh imported metadata while preserving personally corrected catalog cues. */
export function mergeCatalog(snapshot: Candidate[], cached: Candidate[]): Candidate[] {
  const merged=new Map(snapshot.map(candidate=>[candidate.recording.id,candidate]));
  for(const previous of cached) {
    const current=merged.get(previous.recording.id);
    if(!current){merged.set(previous.recording.id,previous);continue;}
    const newer=Date.parse(previous.recording.fetchedAt)>Date.parse(current.recording.fetchedAt)?previous:current;
    const cues=new Map(newer.cues.map(cue=>[cue.id,cue]));
    for(const cue of previous.cues)if(cue.verified||cue.correctionMs!==0)cues.set(cue.id,cue);
    merged.set(previous.recording.id,{
      recording:{...newer.recording,...(previous.recording.spotifyTrackId?{spotifyTrackId:previous.recording.spotifyTrackId}:{})},
      cues:[...cues.values()],
    });
  }
  return [...merged.values()];
}
