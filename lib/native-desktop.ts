import {validEntry,type Entry} from './clock.ts';
export const CLOCK_STYLES={
 classic:{rim:8,face:'#ffffff',border:'#3d3d3d',ink:'#242424',hand:'#262626',outline:'#ffffff',second:'#c64b3c',tick:'#555555',minor:'#b8b8b8',font:'Arial',weight:400},
 midnight:{rim:8,face:'#171c25',border:'#465267',ink:'#eff3fa',hand:'#e1e8f2',outline:'#10151d',second:'#ff7c70',tick:'#d0d8e5',minor:'#66748a',font:'Arial',weight:400},
 heritage:{rim:10,face:'#faf3e4',border:'#95713f',ink:'#493523',hand:'#493523',outline:'#fff8eb',second:'#a83e32',tick:'#6c5135',minor:'#c4b293',font:'Georgia',weight:400},
 minimal:{rim:3,face:'#ffffff',border:'#303030',ink:'#242424',hand:'#242424',outline:'#ffffff',second:'#c64b3c',tick:'#444444',minor:'#b8b8b8',font:'Arial',weight:400},
} as const;
export type ClockStyle=keyof typeof CLOCK_STYLES;
export type NativeSettings={musicEnabled:boolean;volume:number;style:ClockStyle;ticking:boolean;entries:Entry[]};
export function parseNativeSettings(value:unknown):NativeSettings|null {
 if(!value||typeof value!=='object')return null;
 const v=value as NativeSettings;const style=v.style??'classic';
 if(typeof v.musicEnabled!=='boolean'||typeof v.ticking!=='boolean'||!Number.isFinite(v.volume)||v.volume<0||v.volume>100||typeof style!=='string'||!Object.hasOwn(CLOCK_STYLES,style)||!Array.isArray(v.entries)||!v.entries.length||v.entries.length>1000||!v.entries.every(validEntry))return null;
 return {...v,style};
}
