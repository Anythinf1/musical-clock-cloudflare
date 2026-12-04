import type { Recording } from "./lyrics";
export type Entry = {
  id: string; title: string; artist: string; lyric: string; time: string;
  twiceDaily: boolean; videoId: string; lyricSeconds: number; enabled: boolean;
  youtubeLyricSeconds?: number; source?: "local" | "youtube"; recording?: Recording;
  lineStartMs?: number; correctionMs?: number; verified?: boolean;
};
export const INITIAL_ENTRIES: Entry[] = [{
  id: "need-you-now", title: "Need You Now", artist: "Lady A",
  lyric: "It’s a quarter after one", time: "01:15", twiceDaily: true,
  videoId: "eM213aMKTHg", lyricSeconds: 75, youtubeLyricSeconds: 69, enabled: true,
}];
// Two seconds to fade in, then five full-volume seconds before the lyric.
export const LEAD_SECONDS = 7;
export const TAIL_SECONDS = 18;
export function validEntry(value: unknown): value is Entry {
  if (!value || typeof value !== "object") return false;
  const e = value as Entry;
  return [e.id, e.title, e.artist, e.lyric].every(v => typeof v === "string" && v.trim().length>0 && v.length <= 200)
    && typeof e.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)
    && typeof e.videoId === "string" && (e.source === "local" ? e.videoId === "" || /^[\w-]{11}$/.test(e.videoId) : /^[\w-]{11}$/.test(e.videoId))
    && (e.youtubeLyricSeconds === undefined || Number.isFinite(e.youtubeLyricSeconds) && e.youtubeLyricSeconds>=0 && e.youtubeLyricSeconds<=21600)
    && Number.isFinite(e.lyricSeconds) && e.lyricSeconds >= 0 && e.lyricSeconds <= 21600
    && typeof e.enabled === "boolean" && typeof e.twiceDaily === "boolean"
    && (e.source === undefined || e.source === "local" || e.source === "youtube")
    && (e.verified === undefined || typeof e.verified === "boolean")
    && (e.recording === undefined || (e.source === "local" && !!e.recording && typeof e.recording === "object"
      && Number.isSafeInteger(e.recording.lrclibId) && e.recording.lrclibId>0
      && e.recording.id === `lrclib-${e.recording.lrclibId}`
      && [e.recording.title,e.recording.artist,e.recording.album,e.recording.sourceUrl,e.recording.fetchedAt].every(v=>typeof v === "string" && v.length<=500)
      && e.recording.sourceUrl === `https://lrclib.net/api/get/${e.recording.lrclibId}`
      && Number.isFinite(e.recording.durationMs) && e.recording.durationMs>0 && e.recording.durationMs<=21600000
      && (e.recording.spotifyTrackId === undefined || typeof e.recording.spotifyTrackId === "string" && /^[a-zA-Z0-9]{22}$/.test(e.recording.spotifyTrackId))
      && Number.isInteger(e.lineStartMs) && e.lineStartMs!>=0 && Number.isInteger(e.correctionMs) && Math.abs(e.correctionMs!)<=300000
      && Math.abs(e.lyricSeconds*1000 - (e.lineStartMs!+e.correctionMs!))<0.01
      && e.lyricSeconds*1000<e.recording.durationMs));
}
export function audioKey(entry: Entry): string { return entry.recording?.id ?? entry.id; }
export function nextDebugCue(entries: Entry[], now: number, afterTarget: number | null = null) {
  const from = afterTarget === null ? now : Math.max(now, afterTarget + 1000);
  return entries.filter(entry=>entry.enabled)
    .map(entry=>({entry,at:nextOccurrence(entry,from)}))
    .sort((a,b)=>a.at-b.at)[0];
}
/** Local calendar arithmetic preserves wall time through midnight and DST changes. */
export function nextOccurrence(entry: Entry, now: number, graceMs = 0): number {
  const [hour, minute] = entry.time.split(":").map(Number);
  const hours = entry.twiceDaily ? [hour % 12, hour % 12 + 12] : [hour];
  const candidates: number[] = [];
  for (let day = 0; day < 3; day++) for (const h of hours) {
    const date = new Date(now);
    date.setDate(date.getDate() + day);
    date.setHours(h, minute, 0, 0);
    if (date.getHours() === h && date.getMinutes() === minute && date.getTime() >= now - graceMs) candidates.push(date.getTime());
  }
  return Math.min(...candidates);
}
export function playbackPlan(entry: Entry, target: number, now: number) {
  const lead = Math.min(LEAD_SECONDS, entry.lyricSeconds);
  const start = target - lead * 1000;
  return {
    start, delaySeconds: Math.max(0, (start - now) / 1000),
    offsetSeconds: Math.max(0, entry.lyricSeconds - lead + Math.max(0, (now - start) / 1000)),
    end: target + TAIL_SECONDS * 1000,
  };
}
export function shortTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}`;
}
