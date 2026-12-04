import { candidateFromRecord, type Candidate } from "./lyrics.ts";

const cache=new Map<string,Candidate[]>();
let availableAt=0;
let searching=false;
export async function searchLyrics(query: string, signal?: AbortSignal): Promise<Candidate[]> {
  const q=query.trim().slice(0,200);
  if (q.length<2) throw new Error("Enter a song title and artist.");
  if (cache.has(q)) return cache.get(q)!;
  if (searching) throw new Error("Wait for the current lyrics search to finish.");
  if (Date.now()<availableAt) throw new Error(`LRCLIB asks us to wait ${Math.ceil((availableAt-Date.now())/1000)} seconds before another search.`);
  searching=true;
  try {
    const url=new URL("https://lrclib.net/api/search");url.searchParams.set("q",q);
    const response=await fetch(url,{signal,headers:{"X-User-Agent":"SongOClock/1.1 (https://github.com/rydercalmdown/music-clock)"}});
    if (response.status===429 || response.status===503) {
      const retry=response.headers.get("Retry-After");
      const delay=retry && /^\d+$/.test(retry) ? Number(retry)*1000 : retry ? Date.parse(retry)-Date.now() : 60000;
      availableAt=Date.now()+Math.max(1000,Number.isFinite(delay)?delay:60000)+Math.random()*1000;
      throw new Error("LRCLIB is busy. Please wait before searching again.");
    }
    availableAt=Date.now()+500;
    if (!response.ok) throw new Error(`Lyrics search failed (${response.status}). Your saved catalog is still available.`);
    const data:unknown=await response.json();
    if (!Array.isArray(data)) throw new Error("LRCLIB returned an unexpected response.");
    const candidates=data.slice(0,20).map(record=>candidateFromRecord(record)).filter((r):r is Candidate=>r!==null);
    cache.set(q,candidates);return candidates;
  } finally {searching=false;}
}
