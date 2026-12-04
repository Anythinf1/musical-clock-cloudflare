import { LEAD_SECONDS, type Entry } from "./clock.ts";

export const FADE_SECONDS = 2;

/** Resume the original envelope when a cue is started late; never move the lyric. */
export function cueFade(entry: Pick<Entry, "lyricSeconds">, offsetSeconds: number) {
  const lead = Math.min(LEAD_SECONDS, entry.lyricSeconds);
  const fadeSeconds = Math.min(FADE_SECONDS, lead);
  const elapsed = Math.max(0, offsetSeconds - (entry.lyricSeconds - lead));
  return {
    initialGain: fadeSeconds > 0 ? Math.min(1, elapsed / fadeSeconds) : 1,
    remainingSeconds: Math.max(0, fadeSeconds - elapsed),
  };
}

export function scheduleCueFade(
  param: Pick<AudioParam, "setValueAtTime" | "linearRampToValueAtTime">,
  at: number,
  entry: Pick<Entry, "lyricSeconds">,
  offsetSeconds: number,
) {
  const fade = cueFade(entry, offsetSeconds);
  param.setValueAtTime(fade.initialGain, at);
  if (fade.remainingSeconds > 0) param.linearRampToValueAtTime(1, at + fade.remainingSeconds);
}
