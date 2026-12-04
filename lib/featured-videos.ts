import type { Entry } from './clock.ts';

// Official artist uploads found through search. Captions give line-level,
// rounded timings, not verified word boundaries; these remain adjustable.
export const FEATURED_VIDEO_ENTRIES:Entry[]=[
 {id:'gimme-gimme-gimme',title:'Gimme! Gimme! Gimme! (A Man After Midnight)',artist:'ABBA',
  lyric:'Half past twelve',time:'00:30',twiceDaily:false,videoId:'XEjLoHdbVeE',lyricSeconds:36,youtubeLyricSeconds:37.5,enabled:true,source:'youtube',verified:false},
 {id:'breathe-2am',title:'Breathe (2 AM)',artist:'Anna Nalick',
  lyric:"2 AM and I'm still awake",time:'02:00',twiceDaily:false,videoId:'FcvXr-9XtgA',lyricSeconds:156.92,youtubeLyricSeconds:160.92,enabled:true,source:'youtube',verified:false},
 {id:'3am-matchbox-twenty',title:'3AM',artist:'Matchbox Twenty',
  lyric:"It's 3 AM, I must be lonely",time:'03:00',twiceDaily:false,videoId:'C-Naa1HXeDQ',lyricSeconds:118,youtubeLyricSeconds:120,enabled:true,source:'youtube',verified:false},
 {id:'manic-monday',title:'Manic Monday',artist:'The Bangles',
  lyric:"Six o'clock already",time:'06:00',twiceDaily:false,videoId:'SsmVgoXDq2w',lyricSeconds:18,youtubeLyricSeconds:19,enabled:true,source:'youtube',verified:false},
 {id:'piano-man',title:'Piano Man',artist:'Billy Joel',
  lyric:"It's nine o'clock on a Saturday",time:'21:00',twiceDaily:false,videoId:'gxEPV4kolz0',lyricSeconds:30,youtubeLyricSeconds:32,enabled:true,source:'youtube',verified:false},
];
export const FEATURED_VIDEO_PACK_KEY='featured-videos.v1';

// Corrections from Ryder's TV/listening test. Replace only the old defaults.
const VIDEO_CUE_CORRECTIONS=[
 {id:'gimme-gimme-gimme',videoId:'XEjLoHdbVeE',from:[36,38],to:37.5},
 {id:'piano-man',videoId:'gxEPV4kolz0',from:[30],to:32},
 {id:'breathe-2am',videoId:'FcvXr-9XtgA',from:[156.92],to:160.92},
 {id:'3am-matchbox-twenty',videoId:'C-Naa1HXeDQ',from:[118],to:120},
 {id:'manic-monday',videoId:'SsmVgoXDq2w',from:[18],to:19},
];
export function calibrateFeaturedVideos(entries:Entry[]):Entry[]{
 return entries.map(entry=>{
  const fix=VIDEO_CUE_CORRECTIONS.find(c=>c.id===entry.id&&c.videoId===entry.videoId&&c.from.includes(entry.youtubeLyricSeconds??entry.lyricSeconds));
  return fix?{...entry,youtubeLyricSeconds:fix.to}:entry;
 });
}
