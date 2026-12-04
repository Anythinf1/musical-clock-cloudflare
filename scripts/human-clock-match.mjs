import {candidateFromRecord,parseLrc} from '../lib/lyrics.ts';
export const normalizeName = text => text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
 .replace(/&/g,' and ').replace(/\b(?:the|a)\b/g,' ').replace(/[^a-z0-9]/g,'');
const baseTitle = title => normalizeName(title.replace(/\s*[-–(\[].*?(?:remaster|live|version|edit|mix|bonus).*$/i,''));
export function sameSong(record,song) {
 return typeof record.trackName==='string' && typeof record.artistName==='string'
  && normalizeName(record.artistName)===normalizeName(song.artist)
  && baseTitle(record.trackName)===baseTitle(song.title);
}
export function matchesTime(cue,song) {
 if (!song.clockTime) return false;
 if (cue.clockTime===song.clockTime) return true;
 return (cue.twiceDaily||song.twiceDaily) && cue.clockTime.slice(3)===song.clockTime.slice(3)
  && Number(cue.clockTime.slice(0,2))%12===Number(song.clockTime.slice(0,2))%12;
}
export function matchHumanRecord(record,songs) {
 const candidate=candidateFromRecord(record);
 if(!candidate) return null;
 const matched=new Set();
 const cues=candidate.cues.flatMap(cue=>{
  const references=songs.filter(song=>matchesTime(cue,song));
  if(!references.length)return [cue];
  return references.map(song=>{
   matched.add(song.id);
   return {...cue,id:`${candidate.recording.id}-${cue.lineStartMs}-${song.clockTime.replace(':','')}`,
    clockTime:song.clockTime,twiceDaily:song.twiceDaily};
  });
 });
 // Some curated phrases (“two fifty-five”, for example) exceed the generic
 // clock grammar. Accept an exact quoted LRC line with the expected hour token;
 // never use a fuzzy match or estimate a recording position.
 for(const song of songs){
  if(matched.has(song.id)||!song.clockTime||!song.quote)continue;
  const quote=lyricWords(song.quote);
  for(const line of parseLrc(record.syncedLyrics)){
   if(candidate.cues.some(cue=>cue.lineStartMs===line.ms))continue; // Never override a conflicting explicit time.
   const words=lyricWords(line.text);
   if(line.ms>=candidate.recording.durationMs||words.split(' ').length<4||words.length<18)continue;
   const hour=Number(song.clockTime.slice(0,2))%12;
   const expected=[hour||12,(hour+1)%12||12];
   const tokens=new Set(words.split(' '));
   const names=['twelve','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
   const mentionsHour=expected.some(h=>tokens.has(String(h))||tokens.has(names[h]))
    ||tokens.has(song.clockTime.slice(0,2))||tokens.has(String(Number(song.clockTime.slice(0,2))))
    ||hour===0&&(tokens.has('midnight')||tokens.has('noon'));
   const minute=Number(song.clockTime.slice(3));
   const units=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
   const tens=['','','twenty','thirty','forty','fifty'];
   const minuteWords=minute<20?units[minute]:`${tens[Math.floor(minute/10)]}${minute%10?' '+units[minute%10]:''}`;
   const mentionsMinute=minute===0?/\b(clock|oclock|am|pm|mornin|morning|afternoon|evening|night|midnight|noon|to|past)\b/.test(words)
    :tokens.has(String(minute))||tokens.has(String(minute).padStart(2,'0'))||(` ${words} `).includes(` ${minuteWords} `);
   if(!mentionsHour||!mentionsMinute||!(` ${quote} `).includes(` ${words} `))continue;
   matched.add(song.id);
   cues.push({id:`${candidate.recording.id}-${line.ms}-${song.clockTime.replace(':','')}`,
    recordingId:candidate.recording.id,clockTime:song.clockTime,twiceDaily:song.twiceDaily,
    lineStartMs:line.ms,correctionMs:0,verified:false,excerpt:line.text.slice(0,200)});
  }
 }
 candidate.cues=[...new Map(cues.map(c=>[c.id,c])).values()];
 return {candidate,matched};
}

function lyricWords(text){return text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘']/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
