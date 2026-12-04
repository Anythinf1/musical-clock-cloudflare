import type { Entry } from "./clock";

export type Recording = {
  id: string; lrclibId: number; title: string; artist: string; album: string;
  durationMs: number; sourceUrl: string; fetchedAt: string; spotifyTrackId?: string;
};
export type Cue = {
  id: string; recordingId: string; clockTime: string; twiceDaily: boolean;
  lineStartMs: number; correctionMs: number; verified: boolean; excerpt: string;
};
export type Candidate = { recording: Recording; cues: Cue[] };
export type Catalog = { version: 1; generatedAt: string; candidates: Candidate[] };
export type LyricsRecord = {
  id: number; trackName: string; artistName: string; albumName: string;
  duration: number; syncedLyrics: string | null;
};
const WORDS: Record<string, number> = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12 };
const HOUR = "(?:twelve|eleven|seven|eight|three|four|five|nine|six|ten|two|one|1[0-2]|[1-9])";
const hourNumber = (value: string) => WORDS[value] ?? Number(value);

export function parseLrc(lrc: string): { ms: number; text: string }[] {
  const offset = Number(lrc.match(/\[offset:([+-]?\d+)\]/i)?.[1] ?? 0);
  const result: {ms:number;text:string}[] = [];
  for (const line of lrc.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, "").replace(/<\d{1,3}:[0-5]\d(?:[.:]\d{1,3})?>/g, "").trim();
    if (!text) continue;
    for (const tag of tags) {
      // LRC positive offsets bring the lyric earlier, unlike our user correction.
      const ms = Number(tag[1]) * 60000 + Number(tag[2]) * 1000 + Number((tag[3] ?? "").padEnd(3,"0")) - offset;
      if (ms >= 0) result.push({ms,text});
    }
  }
  return result.sort((a,b) => a.ms - b.ms);
}

/** Conservative clock-reference detection. Ambiguous AM/PM stays explicit for review. */
export function clockReferences(text: string, context = ""): { time: string; twiceDaily: boolean }[] {
  const line = text.toLowerCase().replace(/[’‘]/g,"'").replace(/\b(half|quarter)[-–—](past|after|to|before)\b/g,"$1 $2").replace(/\ba\s*\.\s*m\.?/g,"am").replace(/\bp\s*\.\s*m\.?/g,"pm");
  const matches: {hour:number;minute:number;marker:string}[] = [];
  for (const m of line.matchAll(new RegExp(`\\b(quarter|half) (?:past|after|to|before) (${HOUR})\\b`,"g"))) {
    const to = / (to|before) /.test(m[0]);
    const amount = m[1] === "half" ? 30 : 15;
    matches.push({hour:hourNumber(m[2]) - (to ? 1 : 0), minute:to ? 60-amount : amount,marker:m[0]});
  }
  for (const m of line.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)) matches.push({hour:Number(m[1]),minute:Number(m[2]),marker:m[0]});
  for (const m of line.matchAll(new RegExp(`\\b(${HOUR}) (?:o'?[ -]?clock|in the (?:mornin'?g?|afternoon|evening))\\b|\\b(${HOUR})\\s*(?:am|pm)\\b`,"g"))) {
    matches.push({hour:hourNumber(m[1] ?? m[2]),minute:0,marker:m[0]});
  }
  // Specific spoken forms used in time lyrics, avoiding unrelated number phrases.
  for (const m of line.matchAll(new RegExp(`\\b(${HOUR}) (fifteen|thirty|forty[ -]five)\\b`,"g"))) {
    matches.push({hour:hourNumber(m[1]),minute:m[2] === "fifteen" ? 15 : m[2] === "thirty" ? 30 : 45,marker:m[0]});
  }
  // Countdown references name the resulting time, rather than midnight itself.
  const countdown = [...line.matchAll(new RegExp(`\\b(${HOUR}) minutes? (?:to|before) midnight\\b`,"g"))];
  for (const m of countdown) matches.push({hour:23,minute:60-hourNumber(m[1]),marker:m[0]});
  if (!countdown.length && /\bmidnight\b/.test(line)) matches.push({hour:0,minute:0,marker:"midnight"});
  for (const m of line.matchAll(new RegExp(`\\b(${HOUR})[- ](?:oh|o|0)[- ](five|[1-9])\\b`,"g"))) {
    matches.push({hour:hourNumber(m[1]),minute:hourNumber(m[2]),marker:m[0]});
  }
  // Chicago's lyric explicitly offers two alternatives: 25 or 26 minutes to four.
  if (/\b(?:twenty[ -]five|25) or (?:six|6) to (?:four|4)\b/.test(line)) {
    matches.push({hour:3,minute:34,marker:"25 or 6 to 4"},{hour:3,minute:35,marker:"25 or 6 to 4"});
  }
  // Enumerated hours, as in Rock Around the Clock. LRC only times the whole line;
  // every resulting cue remains unverified until the individual word is marked.
  for (const m of line.matchAll(new RegExp(`\\b((?:${HOUR}[, ]+)+)(${HOUR}) o'?[ -]?clock\\b`,"g"))) {
    for (const h of m[1].matchAll(new RegExp(`\\b(${HOUR})\\b`,"g"))) matches.push({hour:hourNumber(h[1]),minute:0,marker:m[0]});
  }
  if (/\bnoon\b/.test(line)) matches.push({hour:12,minute:0,marker:"noon"});
  const hasAM = /\bam\b|\bmornin(?:g|')?\b/.test(line);
  const hasPM = /\bpm\b|in the afternoon|in the evening|at night|saturday night/.test(line) || /saturday night/i.test(context);
  const result = new Map<string,{time:string;twiceDaily:boolean}>();
  for (const match of matches) {
    let hour = match.hour;
    const specific = hasAM || hasPM || hour > 12 || /midnight|noon/.test(match.marker);
    if (hasAM) hour %= 12;
    else if (hasPM) hour = hour % 12 + 12;
    else if (!specific) hour = (hour + 12) % 12;
    const time = `${String(hour).padStart(2,"0")}:${String(match.minute).padStart(2,"0")}`;
    result.set(time,{time,twiceDaily:!specific});
  }
  return [...result.values()];
}

export function candidateFromRecord(value: unknown, fetchedAt = new Date().toISOString()): Candidate | null {
  if (!value || typeof value !== "object") return null;
  const r = value as LyricsRecord;
  if (!Number.isSafeInteger(r.id) || r.id <= 0 || ![r.trackName,r.artistName,r.albumName].every(v => typeof v === "string" && v.length <= 500)
    || !Number.isFinite(r.duration) || r.duration <= 0 || r.duration > 21600 || typeof r.syncedLyrics !== "string" || r.syncedLyrics.length > 500000) return null;
  const clean=(text:string)=>text.replace(/[\u0000-\u001f]/g," ").trim();
  const recording: Recording = {id:`lrclib-${r.id}`,lrclibId:r.id,title:clean(r.trackName),artist:clean(r.artistName),album:clean(r.albumName),durationMs:Math.round(r.duration*1000),sourceUrl:`https://lrclib.net/api/get/${r.id}`,fetchedAt};
  const cues: Cue[] = [];
  const seen = new Set<string>();
  for (const line of parseLrc(r.syncedLyrics)) {
    if (line.ms >= recording.durationMs) continue;
    for (const reference of clockReferences(line.text,r.trackName)) {
      const id=`${recording.id}-${line.ms}-${reference.time.replace(":","")}`;
      if (seen.has(id)) continue;
      seen.add(id);
      cues.push({id,recordingId:recording.id,clockTime:reference.time,twiceDaily:reference.twiceDaily,lineStartMs:line.ms,correctionMs:0,verified:false,excerpt:line.text.slice(0,200)});
    }
  }
  return {recording,cues};
}

export function entryFromCue(candidate: Candidate, cue: Cue): Entry {
  return {
    id:cue.id,title:candidate.recording.title.slice(0,200),artist:candidate.recording.artist.slice(0,200),lyric:cue.excerpt,
    time:cue.clockTime,twiceDaily:cue.twiceDaily,videoId:"",lyricSeconds:(cue.lineStartMs+cue.correctionMs)/1000,
    enabled:true,source:"local",recording:candidate.recording,lineStartMs:cue.lineStartMs,
    correctionMs:cue.correctionMs,verified:cue.verified,
  };
}

export function formatMs(ms: number): string {
  const centiseconds=Math.round(ms/10);
  return `${String(Math.floor(centiseconds/6000)).padStart(2,"0")}:${String(Math.floor(centiseconds/100)%60).padStart(2,"0")}.${String(centiseconds%100).padStart(2,"0")}`;
}

export function spotifyLink(recording: Pick<Recording,"title"|"artist"|"spotifyTrackId">): string {
  return recording.spotifyTrackId && /^[a-zA-Z0-9]{22}$/.test(recording.spotifyTrackId)
    ? `https://open.spotify.com/track/${recording.spotifyTrackId}`
    : `https://open.spotify.com/search/${encodeURIComponent(`${recording.title} ${recording.artist}`)}`;
}

export function validCandidate(value: unknown): value is Candidate {
  if (!value || typeof value !== "object") return false;
  const c = value as Candidate; const r=c.recording;
  return !!r && typeof r.id === "string" && r.id === `lrclib-${r.lrclibId}` && Number.isSafeInteger(r.lrclibId) && r.lrclibId>0
    && [r.title,r.artist,r.album,r.sourceUrl,r.fetchedAt].every(v=>typeof v === "string" && v.length<=500)
    && r.sourceUrl === `https://lrclib.net/api/get/${r.lrclibId}` && Number.isFinite(r.durationMs) && r.durationMs>0 && r.durationMs<=21600000
    && (r.spotifyTrackId === undefined || typeof r.spotifyTrackId === "string" && /^[a-zA-Z0-9]{22}$/.test(r.spotifyTrackId))
    && Array.isArray(c.cues) && c.cues.length<=1000 && c.cues.every(cue=>!!cue && typeof cue === "object" && typeof cue.id === "string" && cue.id.length>0 && cue.id.length<=200
      && cue.recordingId===r.id && /^([01]\d|2[0-3]):[0-5]\d$/.test(cue.clockTime)
      && typeof cue.twiceDaily === "boolean" && Number.isInteger(cue.lineStartMs) && cue.lineStartMs>=0 && cue.lineStartMs<r.durationMs
      && Number.isInteger(cue.correctionMs) && Math.abs(cue.correctionMs)<=300000
      && cue.lineStartMs+cue.correctionMs>=0 && cue.lineStartMs+cue.correctionMs<r.durationMs
      && typeof cue.verified === "boolean" && typeof cue.excerpt === "string" && cue.excerpt.length<=200);
}
