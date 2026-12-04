import type { Entry } from "./clock.ts";
import { LEAD_SECONDS } from "./clock.ts";
import { entryFromCue, type Candidate } from "./lyrics.ts";

/** One stop per clock time; saved choices take precedence over catalog suggestions. */
export function buildDebugSchedule(saved: Entry[], catalog: Candidate[]): Entry[] {
  const slots = new Map<string, Entry | null>();
  function add(entry: Entry, savedChoice: boolean) {
    const [h,m] = entry.time.split(":").map(Number);
    const hours = entry.twiceDaily ? [h % 12, h % 12 + 12] : [h];
    for (const hour of hours) {
      const time = `${String(hour).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
      if (savedChoice || !slots.has(time)) slots.set(time, entry.enabled ? {...entry,time,twiceDaily:false} : null);
    }
  }
  for (const entry of saved) add(entry,true);
  const suggestions = catalog.flatMap(candidate => candidate.cues.map(cue => entryFromCue(candidate,cue)));
  suggestions.sort((a,b) => Number(b.lyricSeconds >= LEAD_SECONDS) - Number(a.lyricSeconds >= LEAD_SECONDS));
  for (const entry of suggestions) add(entry,false);
  return [...slots.values()].filter((entry):entry is Entry=>entry!==null).sort((a,b)=>a.time.localeCompare(b.time));
}
