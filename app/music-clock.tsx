"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import AnalogClock from "./analog-clock";
import { INITIAL_ENTRIES, audioKey, nextDebugCue, nextOccurrence, playbackPlan, shortTime, validEntry, type Entry } from "../lib/clock";
import { readAudio, storeAudio } from "../lib/audio-store";
import { loadYouTube, type Player } from "../lib/youtube";
import { cacheCandidates, mergeCatalog, loadEntries, installFeaturedVideos, parseBackup, readCatalog, readSetting, saveSetting, saveDebugMode, saveEntries } from "../lib/catalog-store";
import { entryFromCue, formatMs, spotifyLink, validCandidate, type Candidate, type Cue } from "../lib/lyrics";
import { cueFade, scheduleCueFade } from "../lib/fade";
import { findYouTube, YouTubeLookupError, parseYouTubeId, validYouTubeMatch, videoEntry, videoMatchKey, type YouTubeMatch } from "../lib/video-cues";
import { IRIS_SECONDS, videoPlaybackPlan, videoWarmupSeconds } from "../lib/video-reveal";
import {previewLeadSeconds,countdownDigit,parseRemoteAction,type PreviewOptions} from "../lib/remote-control";
import {parseNativeSettings,CLOCK_STYLES,type ClockStyle} from "../lib/native-desktop";
import { buildDebugSchedule } from "../lib/debug";

const Discovery = dynamic(() => import("./discovery"), { loading: () => <p className="note">Opening the timed lyrics catalog…</p> });

const STORAGE_KEY = "song-oclock.entries.v1";
const newEntry = (): Entry => ({ ...INITIAL_ENTRIES[0], id: crypto.randomUUID(), title: "", artist: "", lyric: "", time: "12:00", twiceDaily: true });

export default function MusicClock({displayOnly=false,desktopWidget=false,nativeDesktop=false}:{displayOnly?:boolean;desktopWidget?:boolean;nativeDesktop?:boolean}) {
  const [now, setNow] = useState<number | null>(null);
  const [entries, setEntries] = useState<Entry[]>(INITIAL_ENTRIES);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [debugCatalog, setDebugCatalog] = useState<Candidate[]>([]);
  const [debugCatalogReady, setDebugCatalogReady] = useState(false);
  const [debugCue, setDebugCue] = useState<Entry | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [message, setMessage] = useState("Starting the music clock…");
  const [needsAudioGesture,setNeedsAudioGesture]=useState(false);
  const startedAutomatically=useRef(false);
  const remoteAction=useRef<(action:string,entryId?:string,options?:PreviewOptions)=>void>(()=>{});
  const previewCountdown=useRef(false);
  const [countdown,setCountdown]=useState<number|null>(null);
  const [nativeStyle,setNativeStyle]=useState<ClockStyle>('classic');
  const [nativeTicking,setNativeTicking]=useState(true);
  const [volume, setVolume] = useState(65);
  const [siteOrigin,setSiteOrigin]=useState("");
  useEffect(()=>setSiteOrigin(window.location.origin),[]);
  const [apiKey,setApiKey]=useState("");
  const [keyDraft,setKeyDraft]=useState("");
  const [videoMatches,setVideoMatches]=useState<Record<string,YouTubeMatch|null>>({});
  const matchesRef=useRef<Record<string,YouTubeMatch|null>>({});
  const matchBusy=useRef(false);
  const matchRetryAt=useRef(0);
  const [videoCue,setVideoCue]=useState<{entry:Entry;target:number}|null>(null);
  const [videoRevealed,setVideoRevealed]=useState(false);
  const videoCloseTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const videoSession=useRef<{entry:Entry;warmupSeconds:number;playingSince?:number;revealed:boolean;countdown:boolean}|null>(null);
  const [autoplayBlocked,setAutoplayBlocked]=useState(false);
  const [calibrationReady,setCalibrationReady]=useState(false);
  const calibrationHost=useRef<HTMLDivElement>(null);
  const calibrationPlayer=useRef<Player|null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [localIds, setLocalIds] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [correctionDraft, setCorrectionDraft] = useState("0");
  const [timestampDraft, setTimestampDraft] = useState("0");
  const playerHost = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const audioPreview = useRef<HTMLAudioElement>(null);
  const context = useRef<AudioContext | null>(null);
  const gain = useRef<GainNode | null>(null);
  const buffers = useRef(new Map<string, AudioBuffer>());
  const sources = useRef<AudioBufferSourceNode[]>([]);
  const scheduled = useRef(new Set<string>());
  const playing = useRef(false);
  const virtualOffset = useRef(0);
  const debugTarget = useRef<number | null>(null);
  const previewGeneration = useRef(0);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const endAt = useRef(0);
  const editorHost = useRef<HTMLElement>(null);
  const writeLock = useRef(false);
  const volumeRef = useRef(volume);
  const youtubeFadeTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const addedIds=useMemo(()=>entries.map(e=>e.id),[entries]);
  const debugSchedule=useMemo(()=>buildDebugSchedule(entries,debugCatalog),[entries,debugCatalog]);
  const playbackSchedule=useMemo(()=>apiKey?debugSchedule:debugSchedule.filter(e=>!!videoEntry(e,videoMatches[videoMatchKey(e)])||entries.some(saved=>saved.id===e.id)),[apiKey,debugSchedule,videoMatches,entries]);

  function clearYouTubeFade() {
    if (youtubeFadeTimer.current !== null) clearInterval(youtubeFadeTimer.current);
    youtubeFadeTimer.current = null;
  }

  function beginYouTubeFade() {
    const session=videoSession.current;
    if(!session||session.playingSince!==undefined)return;
    session.playingSince=performance.now();
    const tick=()=>{
      if(videoSession.current!==session)return;
      const remaining=session.warmupSeconds-(performance.now()-session.playingSince!)/1000;
      setCountdown(session.countdown?countdownDigit(remaining):null);
      const settled=remaining<=0;
      if(!settled){player.current?.setVolume(0);return;}
      if(!session.revealed){session.revealed=true;setVideoRevealed(true);player.current?.unMute();}
      const fade=cueFade(session.entry,player.current?.getCurrentTime()??0);
      player.current?.setVolume(Math.round(volumeRef.current*fade.initialGain));
    };
    youtubeFadeTimer.current=setInterval(tick,50);tick();
  }

  function stopPlayback() {
    if(videoCloseTimer.current!==null)clearTimeout(videoCloseTimer.current);videoCloseTimer.current=null;
    clearYouTubeFade();videoSession.current=null;setVideoRevealed(false);setCountdown(null);
    sources.current.forEach(source => { try { source.stop(); } catch { /* Already ended. */ } });
    sources.current = [];
    player.current?.pauseVideo();
    player.current?.setVolume(volumeRef.current);
    playing.current = false;
    setActive(null); setVideoCue(null); setAutoplayBlocked(false);
    endAt.current = 0;
  }

  function finishVideo() {
    if(videoCloseTimer.current!==null)return;
    clearYouTubeFade();playing.current=false;endAt.current=0;
    player.current?.pauseVideo();player.current?.mute();setVideoRevealed(false);
    // Hold the last frame while the iris closes, then remove the player.
    videoCloseTimer.current=setTimeout(()=>{videoCloseTimer.current=null;stopPlayback();},IRIS_SECONDS*1000);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        if(nativeDesktop){setLoaded(true);return;}
        let legacy: string | null = null;
        try { legacy = localStorage.getItem(STORAGE_KEY); } catch { /* IndexedDB can still work. */ }
        const saved = await installFeaturedVideos(await loadEntries(legacy, INITIAL_ENTRIES));
        const debug = await readSetting<unknown>("debugMode");
        const key=await readSetting<unknown>("youtubeApiKey");
        const matches=await readSetting<unknown>("youtubeMatches");
        if(matches&&typeof matches==='object')matchesRef.current=Object.fromEntries(Object.entries(matches).filter(([id,value])=>id.length<=1200&&(value===null||validYouTubeMatch(value)&&Date.now()-Date.parse(value.matchedAt)<30*86400000)));
        if(!cancelled){if(typeof key==='string'){setApiKey(key);setKeyDraft(key);}setVideoMatches(matchesRef.current);}
        if (!cancelled) { setEntries(saved); setDebugMode(debug === true); setLoaded(true); }
      } catch (error) { if (!cancelled) setMessage(`Local database unavailable: ${error instanceof Error ? error.message : String(error)}`); }
    })();
    const tick = () => setNow(Date.now() + virtualOffset.current);
    tick();
    const timer = setInterval(tick, 1000);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (editing) {
      setCorrectionDraft(String(editing.correctionMs ?? 0));
      setTimestampDraft(String(editing.lyricSeconds));
      editorHost.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [editing?.id]);

  useEffect(() => {
    if (!loaded) return;
    if(displayOnly){setDebugCatalogReady(true);return;}
    let cancelled = false;
    const controller = new AbortController();
    setDebugCatalogReady(false);
    void (async () => {
      let cached: Candidate[] = [];
      try {
        cached = await readCatalog();
        const response = await fetch("/catalog.json", {signal:controller.signal});
        if (!response.ok) throw new Error("Catalog unavailable.");
        const snapshot = await response.json();
        if (!Array.isArray(snapshot.candidates) || !snapshot.candidates.every(validCandidate)) throw new Error("Invalid catalog.");
        if (!cancelled) setDebugCatalog(mergeCatalog(snapshot.candidates,cached));
      } catch {
        if (!cancelled) { setDebugCatalog(cached); setMessage("Could not load the full catalog. Debug will use saved and cached cues."); }
      } finally { if (!cancelled) setDebugCatalogReady(true); }
    })();
    return () => { cancelled = true; controller.abort(); };
  }, [loaded, entries,displayOnly]);

  useEffect(() => {
    let cancelled = false;
    if(nativeDesktop)return;
    Promise.all(entries.map(async entry => (await readAudio(audioKey(entry))) ? entry.id : null))
      .then(ids => { if (!cancelled) setLocalIds(ids.filter((id): id is string => id !== null)); })
      .catch(() => setMessage("Audio storage is unavailable in this browser. YouTube still works."));
    return () => { cancelled = true; };
  }, [entries]);

  useEffect(() => {
    let cancelled = false;
    let instance: Player | null = null;
    loadYouTube().then(api => {
      if (cancelled || !playerHost.current) return;
      const host = document.createElement("div");
      playerHost.current.appendChild(host);
      instance = new api.Player(host, {
        width: "100%", height: "200", videoId: INITIAL_ENTRIES[0].videoId,
        playerVars: { playsinline: 1, controls: 0, fs: 0, rel: 0, iv_load_policy: 3, cc_load_policy: 0, origin: window.location.origin },
        events: {
          onApiChange: () => {instance?.setOption?.("captions","track",{});if(instance?.getOptions?.().includes("captions"))instance.unloadModule?.("captions");},
          onReady: () => { if (!cancelled) { playerHost.current?.querySelector("iframe")?.setAttribute("tabindex","-1");instance?.setVolume(volumeRef.current); setReady(true); } },
          onError: event => { console.warn("Clock YouTube playback error",event.data); if (!cancelled) {stopPlayback();setMessage("This video cannot play here. Choose another video in settings.");} },
          onAutoplayBlocked: () => { if (!cancelled) {clearYouTubeFade();setCountdown(null);setVideoRevealed(false);if(videoSession.current){videoSession.current.revealed=false;videoSession.current.playingSince=undefined;}setAutoplayBlocked(true);setMessage("Tap Play video in the clock to allow sound.");} },
          onStateChange: ({ data }) => {
            if (data === 1) {
              instance?.setOption?.("captions","track",{});
              if (!playing.current) instance?.pauseVideo();
              else {setAutoplayBlocked(false);beginYouTubeFade();}
            } else if (data === 0 && playing.current) finishVideo();
            else if((data===2||data===3)&&videoSession.current&&!videoSession.current.revealed){
              clearYouTubeFade();setCountdown(null);videoSession.current.playingSince=undefined;
            }
          },
        },
      });
      player.current = instance;
    }).catch(error => { if (!cancelled) setMessage(String(error)); });
    return () => { cancelled = true; clearYouTubeFade();if(videoCloseTimer.current!==null)clearTimeout(videoCloseTimer.current);videoCloseTimer.current=null; instance?.destroy(); player.current = null; };
  }, []);

  useEffect(()=>{
    if(!editing||!panel)return;
    let cancelled=false;let instance:Player|null=null;
    setCalibrationReady(false);
    void loadYouTube().then(api=>{
      if(cancelled||!calibrationHost.current)return;
      const host=document.createElement("div");calibrationHost.current.appendChild(host);
      instance=new api.Player(host,{width:"100%",height:"220",videoId:editing.videoId||INITIAL_ENTRIES[0].videoId,
        playerVars:{playsinline:1,iv_load_policy:3,cc_load_policy:0,origin:window.location.origin},events:{
          onApiChange:()=>{instance?.setOption?.("captions","track",{});if(instance?.getOptions?.().includes("captions"))instance.unloadModule?.("captions");},
          onReady:()=>{if(!cancelled){setCalibrationReady(true);instance?.setVolume(volumeRef.current);}},
          onError:()=>{if(!cancelled)setMessage("This video cannot be embedded. Choose another link.");},
          onAutoplayBlocked:()=>{if(!cancelled)setMessage("Press play in the calibration player to allow video.");},onStateChange:()=>{},
        }});calibrationPlayer.current=instance;
    }).catch(()=>setMessage("YouTube calibration is unavailable."));
    return()=>{cancelled=true;instance?.destroy();calibrationPlayer.current=null;};
  },[editing?.id,panel]);

  useEffect(()=>{
    if(!videoCue||!ready)return;
    const plan=videoPlaybackPlan(videoCue.entry,videoCue.target,Date.now()+virtualOffset.current);
    if(plan.end<=Date.now()+virtualOffset.current){stopPlayback();return;}
    const box=playerHost.current?.getBoundingClientRect();
    if(!box||document.visibilityState!=="visible"||Math.max(0,Math.min(box.right,innerWidth)-Math.max(box.left,0))*Math.max(0,Math.min(box.bottom,innerHeight)-Math.max(box.top,0))<box.width*box.height/2){
      console.warn("Clock video is outside viewport",JSON.stringify({box,visibility:document.visibilityState,width:innerWidth,height:innerHeight}));stopPlayback();setMessage("Keep the clock visible to play its video cues.");return;
    }
    // This effect runs after the center player has become visible in the DOM.
    clearYouTubeFade();setVideoRevealed(false);
    videoSession.current={entry:videoCue.entry,warmupSeconds:videoWarmupSeconds(videoCue.entry,plan.offsetSeconds),revealed:false,countdown:previewCountdown.current};
    player.current?.setVolume(0);player.current?.mute();player.current?.loadVideoById({videoId:videoCue.entry.videoId,startSeconds:plan.offsetSeconds});
  },[videoCue,ready]);

  useEffect(()=>{
    if(!armed||!apiKey)return;
    let cancelled=false;
    const prepare=async()=>{
      const next=nextDebugCue(preview&&debugCue?[debugCue]:playbackSchedule,Date.now()+virtualOffset.current);
      if(!next||next.entry.videoId||buffers.current.has(next.entry.id)||matchBusy.current||Date.now()<matchRetryAt.current)return;
      const key=videoMatchKey(next.entry);
      if(Object.hasOwn(matchesRef.current,key))return;
      matchBusy.current=true;
      try{
        const match=await findYouTube(next.entry,apiKey);
        if(cancelled)return;
        matchesRef.current={...matchesRef.current,[key]:match};setVideoMatches(matchesRef.current);
        await saveSetting("youtubeMatches",matchesRef.current);
        if(!match)setMessage(`No matching-duration YouTube video found for ${next.entry.title}. Choose a video and mark its lyric in settings.`);
      }catch(error){if(!cancelled){matchRetryAt.current=Date.now()+(error instanceof YouTubeLookupError?error.retryAfterMs:60000);setMessage(error instanceof Error?error.message:String(error));}}
      finally{matchBusy.current=false;}
    };
    void prepare();const timer=setInterval(()=>void prepare(),1000);
    return()=>{cancelled=true;clearInterval(timer);};
  },[armed,apiKey,preview,debugCue,playbackSchedule]);

  useEffect(() => {
    volumeRef.current = volume;
    if (!videoSession.current) player.current?.setVolume(volume);
    if (gain.current && context.current) gain.current.gain.setTargetAtTime(volume / 100, context.current.currentTime, 0.03);
  }, [volume]);

  useEffect(() => {
    if (!armed || busy || panel) return;
    const tick = () => {
      const wall = Date.now() + virtualOffset.current;
      if (endAt.current && wall >= endAt.current) {if(videoSession.current)finishVideo();else stopPlayback();}
      if(document.visibilityState!=="visible")return;
      const clockEntries = preview && debugCue ? [debugCue] : playbackSchedule;
      for (const entry of clockEntries.filter(e => e.enabled)) {
        const target = nextOccurrence(entry, wall, 500);
        const key = `${entry.id}:${target}`;
        if (scheduled.current.has(key)) continue;
        const video=buffers.current.has(entry.id)&&!entry.videoId?null:videoEntry(entry,matchesRef.current[videoMatchKey(entry)]);
        const plan = video?videoPlaybackPlan(video,target,wall):playbackPlan(entry,target,wall);
        const buffer = buffers.current.get(entry.id);
        // Local clips are scheduled on the audio hardware clock, ahead of time.
        if (buffer && !video && plan.start - wall <= 8000 && plan.end > wall && context.current && gain.current) {
          if (context.current.state !== "running") {
            setNeedsAudioGesture(true);setMessage("Music is on. Tap the clock to allow audio in this browser."); continue;
          }
          scheduled.current.add(key);
          const source = context.current.createBufferSource();
          source.buffer = buffer;
          const clipGain = context.current.createGain();
          source.connect(clipGain); clipGain.connect(gain.current);
          const audio = context.current;
          const stamp = audio.getOutputTimestamp();
          // Map wall time to the sample reaching the output device, when supported.
          const outputNow = typeof stamp.performanceTime === "number" && typeof stamp.contextTime === "number" && stamp.performanceTime > 0
            ? stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000
            : audio.currentTime - (audio.baseLatency + (audio.outputLatency || 0));
          const desired = outputNow + plan.delaySeconds;
          const at = Math.max(audio.currentTime, desired);
          const offset = plan.offsetSeconds + Math.max(0, at - desired);
          const duration = Math.min(buffer.duration - offset, (plan.end - wall) / 1000 - plan.delaySeconds);
          if (duration <= 0) { source.disconnect(); clipGain.disconnect(); setMessage(`The audio file for ${entry.title} ends before the lyric cue.`); continue; }
          scheduleCueFade(clipGain.gain, at, entry, offset);
          source.start(at, offset, duration);
          source.onended = () => { source.disconnect(); clipGain.disconnect(); sources.current = sources.current.filter(s => s !== source); };
          sources.current.push(source);
          endAt.current = plan.end;
          setActive(entry.id);
        } else if (video && ready && plan.start <= wall && wall < target + 500) {
          scheduled.current.add(key); playing.current = true;
          clearYouTubeFade();videoSession.current=null;setVideoRevealed(false);setCountdown(null);
          setAutoplayBlocked(false);setVideoCue({entry:video,target});
          endAt.current = plan.end; setActive(entry.id);
          setMessage(nativeDesktop?"Playing video.":"Playing from YouTube. Streaming timing may vary; attach audio for precise cues.");
        }
      }
    };
    tick();
    const timer = setInterval(tick, 50);
    return () => clearInterval(timer);
  }, [armed, busy, panel, playbackSchedule, ready, preview, debugCue, videoMatches]);

  useEffect(() => {
    if (!file) { setAudioUrl(""); return; }
    const url = URL.createObjectURL(file); setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function toggleMusic() {
    if (armed) {
      previewGeneration.current++;
      stopPlayback(); setArmed(false);setNeedsAudioGesture(false); virtualOffset.current = 0; debugTarget.current = null; setPreview(false);
      await context.current?.suspend(); setMessage("Music is off. The clock keeps ticking."); return;
    }
    await prepareMusic(true);
  }

  async function prepareMusic(interactive:boolean) {
    setBusy(true);
    try {
      context.current ??= new AudioContext();
      // Automatic startup must not await a gesture-blocked resume promise.
      if(interactive)await context.current.resume();
      if (!gain.current) {
        gain.current = context.current.createGain();
        gain.current.connect(context.current.destination);
      }
      gain.current.gain.value = volume / 100;
      buffers.current.clear();
      // Unlock the streaming player from the button's user gesture.
      if (interactive && ready) player.current?.unMute();
      const decodedRecordings = new Map<string, AudioBuffer>();
      const toPrepare = preview && debugCue ? [...entries, debugCue] : entries;
      for (const entry of toPrepare.filter(e => e.enabled)) {
        const localFile = await readAudio(audioKey(entry)).catch(() => undefined);
        if (localFile) {
          const buffer = decodedRecordings.get(audioKey(entry)) ?? await context.current.decodeAudioData(await localFile.arrayBuffer());
          decodedRecordings.set(audioKey(entry), buffer);
          if (entry.lyricSeconds >= buffer.duration) throw new Error(`${entry.title}: the lyric offset is past the end of the audio file.`);
          if (entry.recording && Math.abs(buffer.duration * 1000 - entry.recording.durationMs) > 2000) throw new Error(`${entry.title}: this audio differs from the selected recording by more than 2 seconds. Choose the matching catalog version.`);
          buffers.current.set(entry.id, buffer);
        }
      }
      scheduled.current.clear(); setArmed(true);setNeedsAudioGesture(buffers.current.size>0&&context.current.state!=="running");
      setMessage("Music is on. Listening for the right time. Keep this tab open and your device awake.");
    } catch (error) { setMessage(`Could not enable music: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(false); }
  }

  useEffect(()=>{
    if(nativeDesktop||!loaded||startedAutomatically.current)return;
    startedAutomatically.current=true;
    void prepareMusic(false);
  },[loaded]);

  const allowSound=useCallback(()=>{
    const audio=context.current;
    if(audio?.state==='suspended')void audio.resume().then(()=>setNeedsAudioGesture(audio.state!=='running')).catch(()=>setNeedsAudioGesture(true));
    if(!videoSession.current)player.current?.unMute?.();
  },[]);
  useEffect(()=>{
    if(!armed)return;
    window.addEventListener('pointerdown',allowSound,{capture:true});
    window.addEventListener('keydown',allowSound,{capture:true});
    return()=>{window.removeEventListener('pointerdown',allowSound,{capture:true});window.removeEventListener('keydown',allowSound,{capture:true});};
  },[armed,allowSound]);

  async function persist(updated: Entry[]) {
    if (writeLock.current) throw new Error("Wait for the previous save to finish.");
    writeLock.current = true; setSaving(true);
    try { await saveEntries(updated); setEntries(updated); }
    finally { writeLock.current = false; setSaving(false); }
  }

  function markPosition(seconds: number) {
    if (!editing) return;
    const ms = Math.round(seconds * 1000);
    setTimestampDraft(String(ms/1000));
    setCorrectionDraft(String(ms-(editing.lineStartMs??0)));
    setEditing(editing.recording ? { ...editing, lyricSeconds: ms / 1000, correctionMs: ms - (editing.lineStartMs ?? 0), verified: false }
      : { ...editing, lyricSeconds: ms / 1000, verified: false });
  }

  function changeCorrection(value: string) {
    setCorrectionDraft(value);
    if (!editing || !/^-?\d+$/.test(value)) return;
    const correctionMs = Number(value);
    const lyricSeconds = ((editing.lineStartMs ?? 0) + correctionMs) / 1000;
    setTimestampDraft(String(lyricSeconds));
    setEditing({...editing,correctionMs,lyricSeconds,verified:false});
  }

  function changeTimestamp(value: string) {
    setTimestampDraft(value);
    if (!editing || !/^\d+(?:\.\d{0,3})?$/.test(value)) return;
    const ms = Math.round(Number(value)*1000);
    const correctionMs = ms - (editing.lineStartMs??0);
    setCorrectionDraft(String(correctionMs));
    setEditing({...editing,lyricSeconds:ms/1000,...(editing.recording?{correctionMs}:{}),verified:false});
  }

  const addCue = useCallback(async (candidate: Candidate, cue: Cue) => {
    try {
      await cacheCandidates([candidate]);
      setEditing(entryFromCue(candidate, cue)); setFile(null);
      setMessage("Cue loaded with its source timing. Attach the matching recording, review the time, and save.");
    } catch { setMessage("Could not save this recording to the local database."); }
  }, []);

  async function exportBackup() {
    try {
      const candidates = await readCatalog();
      const blob = new Blob([JSON.stringify({ version: 1, entries, candidates }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = "song-oclock-backup.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Catalog and cue settings exported. Audio files are not included.");
    } catch { setMessage("Could not export the local database."); }
  }

  async function importBackup(backup: File | undefined) {
    if (!backup) return;
    try {
      if (backup.size > 20 * 1024 * 1024) throw new Error("Choose a backup smaller than 20 MB.");
      const data = parseBackup(JSON.parse(await backup.text()));
      await cacheCandidates(data.candidates);
      // Merge by ID so restoring a backup never removes existing songs or audio.
      await persist([...new Map([...entries, ...data.entries].map(entry => [entry.id, entry])).values()]);
      setMessage("Backup merged into this device. Attach audio files separately.");
    } catch (error) { setMessage(`Could not import: ${error instanceof Error ? error.message : String(error)}`); }
  }

  async function saveEntry(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !validEntry(editing)) { setMessage("Check the time, video ID and lyric offset."); return; }
    setSaving(true);
    try {
      if (file) {
        const audio = context.current ?? new AudioContext();
        const buffer = await audio.decodeAudioData(await file.arrayBuffer());
        if (!context.current) await audio.close();
        if (editing.lyricSeconds >= buffer.duration) throw new Error("The lyric offset must be inside the attached audio file.");
        if (editing.recording && Math.abs(buffer.duration * 1000 - editing.recording.durationMs) > 2000) throw new Error("This audio does not match the selected recording’s duration. Choose another catalog version.");
        await storeAudio(audioKey(editing), file);
      }
      const updated = entries.some(e => e.id === editing.id) ? entries.map(e => e.id === editing.id ? editing : e) : [...entries, editing];
      await persist(updated); setEditing(null); setFile(null);
      setMessage("Song saved. Enable music when you’re ready.");
    } catch (error) { setMessage(`Could not save: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setSaving(false); }
  }

  async function editEntry(entry: Entry) {
    setEditing({ ...entry }); setFile(null);
    const saved = await readAudio(audioKey(entry)).catch(() => undefined);
    if (saved) setFile(saved);
    if (entry.source !== "local") calibrationPlayer.current?.cueVideoById({ videoId: entry.videoId, startSeconds: Math.max(0, (entry.youtubeLyricSeconds??entry.lyricSeconds) - 7) });
  }

  function returnToNow() {
    previewGeneration.current++;previewCountdown.current=false;
    stopPlayback(); virtualOffset.current = 0; debugTarget.current = null;
    scheduled.current.clear(); setPreview(false); setDebugCue(null); setNow(Date.now());
  }

  async function previewSong(videosOnly=false,selected?:Entry,options:PreviewOptions={}) {
    const generation = ++previewGeneration.current;
    const upcoming = selected?{entry:selected,at:nextOccurrence(selected,Date.now())}:nextDebugCue(videosOnly?debugSchedule.filter(e=>!!videoEntry(e,videoMatches[videoMatchKey(e)])):debugSchedule, Date.now() + virtualOffset.current, debugTarget.current);
    if (!upcoming) { setMessage("Add or enable a song first."); return; }
    stopPlayback(); scheduled.current.clear();previewCountdown.current=options.countdown===true;
    setBusy(true);
    try {
      if (armed && context.current && !buffers.current.has(upcoming.entry.id)) {
        const audioFile = await readAudio(audioKey(upcoming.entry));
        if (audioFile) {
          const buffer = await context.current.decodeAudioData(await audioFile.arrayBuffer());
          if (upcoming.entry.lyricSeconds >= buffer.duration || (upcoming.entry.recording && Math.abs(buffer.duration*1000-upcoming.entry.recording.durationMs)>2000)) throw new Error("Audio does not match this catalog recording.");
          buffers.current.set(upcoming.entry.id,buffer);
        }
      }
      if (generation !== previewGeneration.current) return;
      debugTarget.current = upcoming.at;
      const lead=previewLeadSeconds(options)*1000;
      virtualOffset.current = upcoming.at - Date.now() - lead;
      setNow(upcoming.at - lead); setDebugCue(upcoming.entry); setPreview(true);
      setMessage(`${nativeDesktop?"Demo":"Debug"}: ${previewLeadSeconds(options)} seconds before ${upcoming.entry.title}.`);
    } catch (error) { setMessage(`Could not preview: ${error instanceof Error?error.message:String(error)}`); }
    finally { setBusy(false); }
  }

  async function changeDebugMode(enabled: boolean) {
    try {
      await saveDebugMode(enabled); setDebugMode(enabled);
      if (!enabled) previewGeneration.current++;
      if (!enabled && preview) returnToNow();
    } catch { setMessage("Could not save debug mode."); }
  }

  useEffect(()=>{
    remoteAction.current=(action,entryId,options)=>{
      if(action==='return-now'){returnToNow();return;}
      if(action==='next-video'){void previewSong(true,undefined,options);return;}
      const selected=entries.find(e=>e.id===entryId);
      if(selected)void previewSong(true,nativeDesktop?{...selected,enabled:true}:selected,options);
    };
  });
  useEffect(()=>{
    if(!displayOnly||nativeDesktop||!loaded)return;
    let cancelled=false;let running=false;let cursor:number|null=null;
    const poll=async()=>{
      if(running)return;running=true;
      try{
        const response=await fetch(`/api/remote?display=1&since=${cursor??0}`,{cache:'no-store'});
        if(!response.ok)return;const data=await response.json();if(cancelled)return;
        if(cursor===null||data.sequence<cursor){cursor=data.sequence;return;}
        for(const command of data.commands??[])if(Number.isSafeInteger(command.id)&&command.id>cursor!){cursor=command.id;remoteAction.current(command.action,command.entryId,command);}
      }catch{/* Reconnect automatically after transient network failures. */}finally{running=false;}
    };
    void poll();const timer=setInterval(()=>void poll(),250);
    return()=>{cancelled=true;clearInterval(timer);};
  },[displayOnly,nativeDesktop,loaded]);

  useEffect(()=>{
    if(!nativeDesktop||!loaded)return;
    const settings=(event:Event)=>{
      const value=parseNativeSettings((event as CustomEvent).detail);if(!value)return;
      setVolume(value.volume);setNativeStyle(value.style);setNativeTicking(value.ticking);setEntries(value.entries);
      if(!value.musicEnabled){stopPlayback();setArmed(false);}
      else setArmed(true);
    };
    const command=(event:Event)=>{const value=parseRemoteAction((event as CustomEvent).detail);if(value)remoteAction.current(value.action,value.entryId,value);};
    window.addEventListener('music-clock-settings',settings);window.addEventListener('music-clock-command',command);
    const bridge=(window as Window&{webkit?:{messageHandlers?:{clock?:{postMessage(value:unknown):void}}}}).webkit?.messageHandlers?.clock;
    bridge?.postMessage({type:'ready',playerReady:ready});
    return()=>{window.removeEventListener('music-clock-settings',settings);window.removeEventListener('music-clock-command',command);};
  },[nativeDesktop,loaded,armed,ready]);

  useEffect(()=>{
    if(!nativeDesktop)return;
    (window as Window&{webkit?:{messageHandlers?:{clock?:{postMessage(value:unknown):void}}}}).webkit?.messageHandlers?.clock?.postMessage({type:'status',message});
  },[nativeDesktop,message]);

  function closeSettings() {
    if (saving) return;
    audioPreview.current?.pause();
    calibrationPlayer.current?.pauseVideo();
    setPanel(false);
  }

  useEffect(() => {
    const dialog = settingsDialog.current;
    if (panel && dialog && !dialog.open) dialog.showModal();
    else if (!panel && dialog?.open) dialog.close();
  }, [panel]);

  const date = now ? new Date(now) : null;
  const playableEntries = playbackSchedule.filter(e=>e.enabled&&(apiKey||videoEntry(e,videoMatches[videoMatchKey(e)])||localIds.includes(e.id)));
  const next = now ? playableEntries.map(entry => ({ entry, at: nextOccurrence(entry, now) })).sort((a, b) => a.at - b.at)[0] : undefined;
  const current = entries.find(e => e.id === active) ?? (debugCue?.id === active ? debugCue : undefined);
  const enabledCount = playableEntries.length;

  const nextDebug = now ? nextDebugCue(debugSchedule,now,debugTarget.current) : undefined;

  const skin=CLOCK_STYLES[nativeStyle];
  return <main data-native-style={nativeDesktop?nativeStyle:undefined} style={nativeDesktop?{
    "--native-rim-width":skin.rim,"--native-clock-width":`${50000/(482+skin.rim)}%`,
    "--clock-face-color":skin.face,"--clock-rim-color":skin.border,"--clock-ink-color":skin.ink,
    "--clock-hand-color":skin.hand,"--clock-outline-color":skin.outline,"--clock-tick-color":skin.tick,
    "--clock-minor-color":skin.minor,"--clock-font":skin.font,"--clock-font-weight":skin.weight,
    "--red":skin.second,"--paper":skin.face,
  } as CSSProperties:undefined} className={displayOnly?`clock-page tv-mode${desktopWidget?" desktop-widget":""}`:"clock-page"}>
    {!displayOnly&&<button className="settings-cog" aria-label="Settings" aria-haspopup="dialog" aria-expanded={panel} onClick={() => {if(videoCue)stopPlayback();setPanel(true);}}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M9.6 3.3 10.2 2h3.6l.6 1.3.5 1.7 1.7 1 1.8-.4 1.5.1 1.8 3.1-.8 1.2-1.3 1.3v2l1.3 1.3.8 1.2-1.8 3.1-1.5.1-1.8-.4-1.7 1-.5 1.7-.6 1.3h-3.6l-.6-1.3-.5-1.7-1.7-1-1.8.4-1.5-.1-1.8-3.1.8-1.2 1.3-1.3v-2L2.4 10 1.6 8.8l1.8-3.1 1.5-.1 1.8.4 1.7-1 .5-1.7Z" transform="translate(1 0) scale(.92)"/><circle cx="12" cy="12" r="3.3"/></svg>
    </button>}
    <section className="clock-stage" aria-label="Music clock">
      {!nativeDesktop&&countdown!==null&&<div className="preview-countdown" aria-hidden="true"><span key={countdown}>{countdown}</span></div>}
      <AnalogClock offset={virtualOffset} ticking={nativeTicking}>
        {!displayOnly&&armed&&needsAudioGesture&&<button className="clock-sound-unlock" onClick={allowSound}>Tap to allow sound</button>}
        <div className="clock-video" data-revealed={videoRevealed} hidden={!videoCue} aria-label={videoCue?`Playing ${videoCue.entry.title}`:"Song video"}>
          <div className="clock-video-viewport">
            <div ref={playerHost} className="clock-video-player" />
          </div>
          <div className="clock-video-cover" aria-hidden="true" />
          {!displayOnly&&autoplayBlocked&&<button className="video-allow" onClick={()=>{
            if(!videoCue)return;
            const wall=Date.now()+virtualOffset.current;const plan=videoPlaybackPlan(videoCue.entry,videoCue.target,wall);
            if(wall>=plan.end){stopPlayback();return;}
            clearYouTubeFade();setVideoRevealed(false);
            videoSession.current={entry:videoCue.entry,warmupSeconds:videoWarmupSeconds(videoCue.entry,plan.offsetSeconds),revealed:false,countdown:previewCountdown.current};
            player.current?.setVolume(0);player.current?.mute();
            player.current?.loadVideoById({videoId:videoCue.entry.videoId,startSeconds:plan.offsetSeconds});
          }}>Play video</button>}
        </div>
        {nativeDesktop&&countdown!==null&&<div className="native-countdown" aria-hidden="true"><span key={countdown}>{countdown}</span></div>}
      </AnalogClock>
      {!displayOnly&&debugMode && <section className="debug-controls" aria-label="Debug controls">
        <div className="debug-buttons"><button className="outline" disabled={!loaded || !debugCatalogReady || busy || !debugSchedule.length} onClick={()=>void previewSong()}>{busy ? "Preparing…" : "Next song →"}</button><button className="outline" disabled={!loaded||busy} onClick={()=>void previewSong(true)}>Next video →</button><button className="outline" disabled={!preview || busy} onClick={returnToNow}>Return to now</button></div>
        <p>{preview ? "Simulated time" : "Local time"} · {date?.toLocaleTimeString() ?? "—"}{!armed && " · Music is off"}</p>
        <p>{debugCue ? `${debugCue.title} — ${debugCue.artist} · ${debugCue.time}` : !debugCatalogReady ? "Loading the clock’s catalog…" : nextDebug ? `Next: ${nextDebug.entry.title} at ${nextDebug.entry.time}` : "Add a song in settings."}</p>
        {debugCue && armed && !videoEntry(debugCue,videoMatches[videoMatchKey(debugCue)]) && !buffers.current.has(debugCue.id) && <p>No video match or audio attached for this stop. Add a YouTube link or API key in settings.</p>}
      </section>}
    </section>
    {!displayOnly&&<dialog ref={settingsDialog} className="settings-dialog" aria-labelledby="settings-title" onCancel={event=>{event.preventDefault();closeSettings();}}>
      <div className="settings-heading"><h1 id="settings-title">Settings</h1><button className="close-settings" aria-label="Close settings" disabled={saving} onClick={closeSettings}>✕</button></div>
      <div className="settings-content">
        <section className="preferences" aria-label="Clock preferences"><label className="debug-setting"><span><strong>Debug mode</strong><small>Show time and next-song controls below the clock.</small></span><input type="checkbox" checked={debugMode} disabled={!loaded || saving} onChange={e=>void changeDebugMode(e.target.checked)} /></label></section>
    <section className="youtube-settings" aria-label="Automatic YouTube matching">
      {armed&&<p className="note">Turn music off below to edit video settings.</p>}
      <label>YouTube Data API key<input type="password" autoComplete="off" value={keyDraft} disabled={armed} onChange={e=>setKeyDraft(e.target.value)} /></label>
      <button className="outline" disabled={armed||saving} onClick={async()=>{try{await saveSetting("youtubeApiKey",keyDraft.trim());setApiKey(keyDraft.trim());matchRetryAt.current=0;
        matchesRef.current=Object.fromEntries(Object.entries(matchesRef.current).filter(([,value])=>value!==null));setVideoMatches(matchesRef.current);await saveSetting("youtubeMatches",matchesRef.current);setMessage("YouTube matching settings saved on this device.");}catch{setMessage("Could not save the API key.");}}}>Save YouTube settings</button>
      <p className="note">With a key, the clock automatically matches the next catalog song to an embeddable video of the same duration. Matches are cached; lyric timing still needs a listening check. Without a key, linked videos play automatically. Music starts enabled. Your browser may need a tap before allowing sound. <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">Enable YouTube Data API v3 ↗</a></p>
      <details><summary>Set up automatic YouTube matching</summary><ol className="note">
        <li>Open Google Cloud, create or select a project, and enable <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">YouTube Data API v3</a>.</li>
        <li>Open <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Credentials</a>, choose Create credentials → API key.</li>
        <li>Restrict the key to YouTube Data API v3. Under Websites, allow <code>{siteOrigin||"https://your-site.example"}/*</code>.</li>
        <li>Paste the key above, save, and enable music. No OAuth client or sign-in is needed.</li>
      </ol><p className="note">Only the next song is looked up. YouTube has daily search limits, so matching a whole catalog takes time. Existing linked videos and cached matches do not need another search.</p></details>
      <p className="note">Your key stays on this device and is excluded from backups. Restrict it to YouTube Data API v3 and this site's HTTPS origin. YouTube may show titles, branding or ads.</p>
    </section>
    <section className="queue" aria-label="Next song">
      <div className="record" aria-hidden="true"><span>♪</span></div>
      <div className="song-info"><span className="eyebrow">{current ? "ON THE TURNTABLE" : "NEXT LITTLE MOMENT"}</span><h2>{(current ?? next?.entry)?.title ?? "A little quiet for now"}<span> {(current ?? next?.entry)?.artist ? ` / ${(current ?? next?.entry)?.artist}` : ""}</span></h2><p>{(current ?? next?.entry)?.lyric ?? "Add a song to give your clock a soundtrack."}</p></div>
      <div className="cue-time">{next ? shortTime((current ?? next.entry).time) : "—"}<span>{next?.entry.twiceDaily ? "AM & PM" : next ? Number(next.entry.time.slice(0,2)) >= 12 ? "PM" : "AM" : ""}</span></div>
      <button className={armed ? "primary enabled" : "primary"} disabled={busy || !loaded || (!armed && enabledCount === 0)} onClick={toggleMusic}>{busy ? "Preparing…" : armed ? "Music is on Ⅱ" : "Enable music ↗"}</button>
    </section>
    <p className="settings-status" role="status">{message}</p>

    <section className="songs-panel" aria-label="Songs and settings">
      <div className="panel-heading"><div><span className="eyebrow">COLLECTION</span><h2>Songs</h2></div><button className="outline" disabled={armed || !loaded || saving} onClick={() => { setEditing(newEntry()); setFile(null); }}>+ Add a song</button></div>
      {armed && <p className="note">Turn music off to edit the collection.</p>}
      {entries.map(entry => <div className="song-row" key={entry.id}><span className="row-time">{shortTime(entry.time)}<small>{entry.twiceDaily ? "AM & PM" : entry.time}</small></span><div><h3>{entry.title} <span>— {entry.artist}</span></h3><p>{entry.lyric}</p><small>{localIds.includes(entry.id) ? "Local audio · precise scheduling" : entry.source === "local" ? "Attach matching audio to play" : "YouTube · tune the lyric timestamp"}{entry.recording && ` · ${entry.recording.album} · ${formatMs(Math.round(entry.lyricSeconds*1000))} · ${entry.verified ? "Verified" : "Needs listening check"}`}</small></div><label className="switch"><input aria-label={`Enable ${entry.title}`} type="checkbox" checked={entry.enabled} disabled={armed || !loaded || saving} onChange={async e => { try {await persist(entries.map(s => s.id === entry.id ? {...s,enabled:e.target.checked} : s));} catch {setMessage("Could not save settings.");} }} /><span /></label><button className="text-button" disabled={armed || !loaded || saving} onClick={() => void editEntry(entry)}>Tune ↗</button></div>)}
      <div className="settings-footer"><label>Volume <input type="range" min="0" max="100" value={volume} onChange={e => setVolume(Number(e.target.value))} /> {volume}%</label><p>Times follow your device. Keep this page open and your device awake.<br/>Local audio and cue settings stay in this device’s database.</p></div>
      <div className="backup-controls"><button className="outline" disabled={!loaded || armed || saving} onClick={() => void exportBackup()}>Export catalog & cues</button><label className="outline import-backup">Import backup<input type="file" accept="application/json,.json" disabled={!loaded || armed || saving} onChange={e=>{void importBackup(e.target.files?.[0]);e.target.value="";}} /></label><span>JSON backups include timings and recording links, without audio.</span></div>
      {panel && !armed && loaded && <Discovery onAdd={addCue} addedIds={addedIds} />}
    </section>

    <section className="player-panel" hidden={!editing?.videoId} aria-label="YouTube playback and calibration"><div><span className="eyebrow">THE LISTENING ROOM</span><h2>{editing ? "Find the exact lyric." : "Your soundtrack."}</h2><p>YouTube is a convenient preview. Ads, buffering and browser restrictions can shift the timing. For a precise cue, attach an audio file and mark the lyric.</p><button className="text-button" onClick={() => { calibrationPlayer.current?.playVideo(); }}>Play / allow YouTube ↗</button></div><div ref={calibrationHost} className="youtube-player" /></section>

    {editing && <section ref={editorHost} className="editor" aria-label="Song editor"><form onSubmit={saveEntry}><div className="panel-heading"><h2>Tune the moment.</h2><button type="button" disabled={saving} className="text-button" onClick={() => {calibrationPlayer.current?.pauseVideo();setEditing(null);setFile(null);}}>Close ✕</button></div>
      {editing.recording && <div className="recording-provenance"><strong>{editing.recording.album}</strong><p>Recording length {formatMs(editing.recording.durationMs)} · <a href={editing.recording.sourceUrl} target="_blank" rel="noreferrer">LRCLIB #{editing.recording.lrclibId} ↗</a> · Imported {new Date(editing.recording.fetchedAt).toLocaleDateString()}</p><p>Source line at <b>{formatMs(editing.lineStartMs ?? 0)}</b> + correction {editing.correctionMs ?? 0} ms = cue at <b>{formatMs(Math.round(editing.lyricSeconds*1000))}</b>.</p><a href={spotifyLink(editing.recording)} target="_blank" rel="noreferrer">Identify this recording on Spotify ↗</a></div>}
      <div className="form-grid">
      <label>Song title<input required readOnly={!!editing.recording} maxLength={200} value={editing.title} onChange={e => setEditing({...editing,title:e.target.value})} /></label>
      <label>Artist<input required readOnly={!!editing.recording} maxLength={200} value={editing.artist} onChange={e => setEditing({...editing,artist:e.target.value})} /></label>
      <label className="wide">The time lyric<input required maxLength={200} value={editing.lyric} onChange={e => setEditing({...editing,lyric:e.target.value})} /></label>
      <label>Clock time<input required type="time" value={editing.time} onChange={e => setEditing({...editing,time:e.target.value})} /></label>
      <label className="check-label"><input type="checkbox" checked={editing.twiceDaily} onChange={e => setEditing({...editing,twiceDaily:e.target.checked})} /> Play at both AM & PM</label>
      <label>YouTube video link or ID<input value={editing.videoId} onChange={e=>setEditing({...editing,videoId:parseYouTubeId(e.target.value)||e.target.value,source:e.target.value?editing.source:"local",verified:false})} /><small>Use a matching video. Its lyric timing can differ from the album.</small></label>
      <label>YouTube lyric at (seconds)<input type="number" min="0" max="21600" step="0.001" value={editing.youtubeLyricSeconds??editing.lyricSeconds} onChange={e=>setEditing({...editing,youtubeLyricSeconds:Number(e.target.value),verified:false})}/><small>Saved separately from the album lyric timestamp.</small></label>
      <label>Lyric cue at (seconds)<input required type="text" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,3})?" value={timestampDraft} onChange={e => changeTimestamp(e.target.value)} /></label>
      {editing.recording && <><label>Fine adjustment (milliseconds)<input required type="text" inputMode="text" pattern="-?[0-9]+" value={correctionDraft} onChange={e => changeCorrection(e.target.value)} /><small>Positive moves the marked point later in the recording.</small></label><label>Spotify recording link or track ID<input value={editing.recording.spotifyTrackId ?? ""} placeholder="Optional: exact recording ID" onChange={e => {const match=e.target.value.match(/(?:spotify:track:|open\.spotify\.com\/track\/)([a-zA-Z0-9]{22})/);setEditing({...editing,recording:{...editing.recording!,spotifyTrackId:match?.[1] ?? (e.target.value || undefined)}});}} pattern="[A-Za-z0-9]{22}" /><small>Saved for identification. Spotify playback is not connected.</small></label></>}
      <label className="check-label wide"><input type="checkbox" disabled={!file && !localIds.includes(editing.id)} checked={editing.verified ?? false} onChange={e => setEditing({...editing,verified:e.target.checked})} /> I listened and verified this cue against the attached recording</label>
      {editing.videoId&&<div className="wide calibration"><button type="button" className="outline" disabled={!calibrationReady||!/^[-\w]{11}$/.test(editing.videoId)} onClick={()=>{
        calibrationPlayer.current?.loadVideoById({videoId:editing.videoId,startSeconds:Math.max(0,(editing.youtubeLyricSeconds??editing.lyricSeconds)-7)});
      }}>Listen near the video cue</button><button type="button" className="outline" disabled={!calibrationReady} onClick={()=>setEditing({...editing,youtubeLyricSeconds:Math.round((calibrationPlayer.current?.getCurrentTime()??0)*1000)/1000,verified:false})}>Mark current YouTube position</button><p>Video offsets are saved separately. Listen and mark the lyric for this exact video version.</p></div>}
      <label className="wide">Audio file for precise timing<input type="file" accept="audio/*" onChange={e => {setFile(e.target.files?.[0] ?? null);setEditing({...editing,verified:false});}} /><small>{file ? file.name : localIds.includes(editing.id) ? "An audio file is saved on this device." : editing.source === "local" ? "Required for playback. Attach this album version; its duration must match within 2 seconds." : "Optional. Choose your own copy of the song; it stays in your browser."}</small></label>
      {audioUrl && <div className="wide calibration"><audio ref={audioPreview} src={audioUrl} controls preload="metadata"/><button type="button" className="outline" onClick={() => {if(audioPreview.current){audioPreview.current.currentTime=Math.max(0,editing.lyricSeconds-5);void audioPreview.current.play().catch(()=>setMessage("Press play in the audio player to listen."));}}}>Listen near the cue</button><button type="button" className="outline" onClick={() => markPosition(audioPreview.current?.currentTime ?? 0)}>Mark current audio position</button><button type="button" className="text-button" onClick={async () => {try{await storeAudio(audioKey(editing),null);setFile(null);setLocalIds(ids=>ids.filter(id=>!entries.some(e=>e.id===id&&audioKey(e)===audioKey(editing))));setEditing({...editing,verified:false});setMessage(editing.source === "local" ? "Audio removed. This cue needs matching local audio to play." : "Local audio removed. This song will use YouTube.");}catch{setMessage("Could not remove local audio.");}}}>Remove audio</button></div>}
      </div><div className="editor-actions"><button type="submit" disabled={saving} className="primary">{saving ? "Saving…" : "Save song ↗"}</button>{entries.some(e => e.id === editing.id) && <button type="button" disabled={saving} className="text-button" onClick={async () => {try{await persist(entries.filter(e=>e.id!==editing.id));if(!entries.some(e=>e.id!==editing.id&&audioKey(e)===audioKey(editing)))await storeAudio(audioKey(editing),null);setEditing(null);setFile(null);}catch{setMessage("Could not remove song.");}}}>Remove song</button>}</div></form></section>}
      </div>
    </dialog>}
  </main>;
}
