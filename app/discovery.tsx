"use client";
import { memo, useEffect, useRef, useState } from "react";
import { cacheCandidates, mergeCatalog, readCatalog } from "../lib/catalog-store";
import { formatMs, spotifyLink, validCandidate, type Candidate, type Cue } from "../lib/lyrics";
import { humanStatus, validHumanSong, type HumanSong } from "../lib/human-clock";
import { searchLyrics } from "../lib/lrclib";

function Discovery({onAdd,addedIds}:{onAdd:(candidate:Candidate,cue:Cue)=>void;addedIds:string[]}) {
  const recordingsHeading=useRef<HTMLDivElement>(null);
  const [catalog,setCatalog]=useState<Candidate[]>([]);
  const [humanSongs,setHumanSongs]=useState<HumanSong[]>([]);
  const [humanError,setHumanError]=useState("");
  const [humanLimit,setHumanLimit]=useState(12);
  const [results,setResults]=useState<Candidate[]|null>(null);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("");
  const [busy,setBusy]=useState(false);
  const [limit,setLimit]=useState(8);
  const [notice,setNotice]=useState("Loading your catalog…");
  useEffect(()=>{
    const controller=new AbortController();let cancelled=false;
    async function load() {
      const saved=await readCatalog().catch(()=>[]);
      if(!cancelled)setCatalog(saved);
      try {
        const response=await fetch("/catalog.json",{signal:controller.signal});
        if(!response.ok)throw Error("The starter catalog is unavailable. Search LRCLIB or use your saved catalog.");
        const data=await response.json();
        if(data.version!==1||!Array.isArray(data.candidates)||!data.candidates.every(validCandidate))throw Error("The starter catalog could not be read.");
        const merged=mergeCatalog(data.candidates,saved);
        if(cancelled)return;
        setCatalog(merged);
        try{await cacheCandidates(merged);setNotice("Imported timings need a listening check. Match the album and duration before attaching audio.");}
        catch{setNotice("Catalog loaded, but this browser could not save it for offline use.");}
      } catch(error){if(!cancelled)setNotice(error instanceof Error?error.message:String(error));}
    }
    void load();return()=>{cancelled=true;controller.abort();};
  },[]);

  useEffect(()=>{
    const controller=new AbortController();
    void (async()=>{
      try {
        const response=await fetch("/human-clock.json",{signal:controller.signal});
        if(!response.ok)throw Error("The Human Clock list could not be loaded.");
        const data=await response.json();
        if(data.version!==1||!Array.isArray(data.songs)||!data.songs.every(validHumanSong))throw Error("The Human Clock list could not be read.");
        if(!controller.signal.aborted)setHumanSongs(data.songs);
      }catch(error){if(!controller.signal.aborted)setHumanError(error instanceof Error?error.message:String(error));}
    })();
    return()=>controller.abort();
  },[]);

  async function search(event:React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();await runSearch(query);
  }

  async function runSearch(value:string) {
    setBusy(true);
    try {
      const found=await searchLyrics(value);
      setResults(found);setLimit(8);
      const timed=found.filter(c=>c.cues.length);
      const merged=[...new Map([...catalog,...timed].map(c=>[c.recording.id,c])).values()];
      await cacheCandidates(timed);setCatalog(merged);
      setNotice(timed.length?`Found ${timed.length} recordings with clock references. Results are saved locally.`:"No timed clock references found. Try another title or artist; not all songs have synced lyrics.");
    } catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  }

  const normalized=filter.trim().toLowerCase();
  const shown=(results??catalog).filter(c=>c.cues.length && (!normalized || `${c.recording.title} ${c.recording.artist} ${c.recording.album} ${c.cues.map(cue=>`${cue.clockTime} ${cue.excerpt}`).join(" ")}`.toLowerCase().includes(normalized)));
  const humanShown=humanSongs.filter(song=>!normalized||`${song.title} ${song.artist} ${song.timeLabel} ${song.clockTime??""}`.toLowerCase().includes(normalized));
  const totalCues=catalog.reduce((sum,c)=>sum+c.cues.length,0);
  return <section className="discovery" aria-label="Discover timed lyrics">
    <div className="panel-heading" ref={recordingsHeading}><div><span className="eyebrow">FIND YOUR NEXT MOMENT</span><h2>A library of time, in song.</h2></div><span className="catalog-count">{catalog.length} recordings · {totalCues} cues</span></div>
    <p className="catalog-intro">Browse the collection or find recordings in LRCLIB. Every cue includes its source timestamp. Audio files stay on your device.</p>
    <form className="catalog-search" onSubmit={search}><label>Find a song in LRCLIB<input value={query} minLength={2} maxLength={200} placeholder="Song title or artist" onChange={e=>setQuery(e.target.value)} required /></label><button className="primary" disabled={busy}>{busy?"Searching…":"Search LRCLIB ↗"}</button></form>
    <div className="catalog-tools"><label>Filter catalog<input value={filter} placeholder="Title, artist, or time (01:15)" onChange={e=>{setFilter(e.target.value);setLimit(8);setHumanLimit(12);}} /></label>{results!==null&&<button className="text-button" onClick={()=>{setResults(null);setFilter("");setLimit(8);}}>Back to saved catalog ↗</button>}</div>
    <p className="note" role="status">{notice}</p>
    <div className="catalog-results">{shown.slice(0,limit).map(candidate=><article className="catalog-recording" key={candidate.recording.id}>
      <div className="recording-heading"><div><h3>{candidate.recording.title} <span>— {candidate.recording.artist}</span></h3><p>{candidate.recording.album} · {formatMs(candidate.recording.durationMs)}</p></div><div className="recording-links"><a href={candidate.recording.sourceUrl} target="_blank" rel="noreferrer">LRCLIB ↗</a><a href={spotifyLink(candidate.recording)} target="_blank" rel="noreferrer">Find on Spotify ↗</a></div></div>
      <div className="catalog-cues">{candidate.cues.map(cue=><div key={cue.id} className="catalog-cue"><div className="candidate-time"><strong>{cue.clockTime}</strong><small>{cue.twiceDaily?"AM / PM · review":"ONCE DAILY"}</small></div><div className="cue-quote"><p>{cue.excerpt}</p><small>Lyric line at <b>{formatMs(cue.lineStartMs)}</b> · {cue.verified?"Verified":"Needs listening check"}</small></div><button className="outline" disabled={addedIds.includes(cue.id)} onClick={()=>onAdd(candidate,cue)}>{addedIds.includes(cue.id)?"Added":"+ Add cue"}</button></div>)}</div>
    </article>)}</div>
    {shown.length>limit&&<button className="outline show-more" onClick={()=>setLimit(n=>n+8)}>Show more recordings ({shown.length-limit})</button>}
    {!shown.length&&!busy&&<p className="note">No matches in this view. Search LRCLIB above or clear the filter.</p>}
    <details className="source-library">
      <summary>All Human Clock songs ({humanSongs.length})</summary>
      <p className="note">Every source reference is included, including songs awaiting lyric timing. Only timed cues can join playback. {humanSongs.filter(song=>song.status==="timed").length} references have matched recordings. <a href="https://humanclock.com/songlist" target="_blank" rel="noreferrer">Human Clock · Craig Giffen and contributors ↗</a></p>
      {humanError&&<p className="note" role="status">{humanError}</p>}
      <div className="catalog-results">{humanShown.slice(0,humanLimit).map(song=><article className="catalog-recording" key={song.id}>
        <div className="recording-heading"><div><h3>{song.title||"Untitled in source"} <span>— {song.artist}</span></h3><p>{song.timeLabel} · {humanStatus[song.status]}{song.twiceDaily&&song.clockTime?" · AM / PM ambiguous":""}</p><p>Submitted by {song.contributor||"a Human Clock contributor"}</p></div>
          {song.title&&<button className="outline" disabled={busy} onClick={()=>{
            if(song.status==="timed"){
              setResults(catalog.filter(candidate=>song.recordingIds.includes(candidate.recording.id)));setFilter("");setLimit(8);
              setNotice(`Timed recordings for ${song.title} — ${song.artist}. Review the recording and lyric before adding a cue.`);
              recordingsHeading.current?.scrollIntoView({block:"start"});
            }
            else {const value=`${song.title} ${song.artist}`;setQuery(value);setFilter("");void runSearch(value);}
          }}>{song.status==="timed"?"Show timed recordings":"Search for timings"}</button>}
        </div>
      </article>)}</div>
      {humanShown.length>humanLimit&&<button className="outline show-more" onClick={()=>setHumanLimit(n=>n+24)}>Show more songs ({humanShown.length-humanLimit})</button>}
      {!humanShown.length&&!humanError&&<p className="note">{humanSongs.length?"No source songs match this filter.":"Loading the full song list…"}</p>}
    </details>
    <aside className="spotify-note"><strong>About Spotify</strong><p>Spotify links help you identify the recording. Scheduled playback is not connected: Spotify requires written approval for alarm functionality, and its controls do not guarantee exact timing. Attach matching local audio to play this clock.</p><a href="https://developer.spotify.com/policy" target="_blank" rel="noreferrer">Spotify developer policy ↗</a></aside>
  </section>;
}

export default memo(Discovery);
