export type HumanSong = {
  id: string; artist: string; title: string; timeLabel: string; clockTime: string | null;
  twiceDaily: boolean; contributor: string; sourceUrl: string; fetchedAt: string;
  status: 'pending' | 'timed' | 'no-recording' | 'no-synced-lyrics' | 'unmatched-time' | 'weekday-only' | 'error';
  recordingIds: string[];
};
export type HumanCatalog = { version: 1; generatedAt: string; sourceUrl: string; songs: HumanSong[] };
export function humanClockTime(label: string): string | null {
  const m = label.match(/^(\d{1,2}):([0-5]\d)(am|pm)?$/i);
  if (!m || Number(m[1]) > 23) return null;
  const rawHour=Number(m[1]);
  if(rawHour>12 && m[3]?.toLowerCase()==='am')return null;
  // A few source rows already use 24-hour notation (including “17:00pm”).
  const hour=rawHour>12||rawHour===0?rawHour:rawHour%12+(m[3]?.toLowerCase()==='pm'?12:0);
  return `${String(hour).padStart(2,'0')}:${m[2]}`;
}
export function humanTwiceDaily(label: string): boolean {
  const hour=Number(label.split(':')[0]);
  return humanClockTime(label)!==null && !/(?:am|pm)$/i.test(label) && hour>=1 && hour<=12;
}

export function validHumanSong(value: unknown): value is HumanSong {
  if (!value || typeof value !== 'object') return false;
  const s = value as HumanSong;
  return typeof s.id === 'string' && /^human-[a-f\d]{20}$/.test(s.id)
    && [s.artist,s.title,s.timeLabel,s.contributor,s.fetchedAt].every(v=>typeof v==='string' && v.length<=500)
    && typeof s.twiceDaily === 'boolean'
    && s.sourceUrl === 'https://humanclock.com/songlist'
    && (s.clockTime === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(s.clockTime))
    && ['pending','timed','no-recording','no-synced-lyrics','unmatched-time','weekday-only','error'].includes(s.status)
    && Array.isArray(s.recordingIds) && s.recordingIds.every(id=>typeof id==='string' && /^lrclib-\d+$/.test(id));
}
export const humanStatus: Record<HumanSong['status'], string> = {
  pending:'Timing lookup pending', timed:'Timed recordings available', 'no-recording':'No matching recording found',
  'no-synced-lyrics':'No synced lyrics available', 'unmatched-time':'Time lyric needs manual timing',
  'weekday-only':'Weekday reference · no clock time', error:'Timing lookup needs retry',
};
