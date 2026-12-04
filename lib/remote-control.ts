import {LEAD_SECONDS} from './clock.ts';
export type RemoteAction='next-video'|'play-video'|'return-now';
export type PreviewOptions={startMode?:'default'|'near-video';countdown?:boolean};
export type RemoteCommand=PreviewOptions&{id:number;action:RemoteAction;entryId?:string};
export function previewLeadSeconds(options:PreviewOptions={}){return options.startMode==='near-video'?LEAD_SECONDS+(options.countdown?3:2):15;}
export function countdownDigit(remaining:number):number|null{return remaining>0&&remaining<=3?Math.ceil(remaining):null;}
export type RemoteState={sequence:number;commands:RemoteCommand[];lastSeenAt:number};
export function createRemoteState():RemoteState{return {sequence:0,commands:[],lastSeenAt:0};}
export function parseRemoteAction(value:unknown):(PreviewOptions&{action:RemoteAction;entryId?:string})|null {
 if(!value||typeof value!=='object')return null;
 const v=value as {action?:unknown;entryId?:unknown;startMode?:unknown;countdown?:unknown};
 if(typeof v.action!=='string'||!['next-video','play-video','return-now'].includes(v.action))return null;
 if(v.action==='play-video'&&(typeof v.entryId!=='string'||!v.entryId||v.entryId.length>200))return null;
 if(v.startMode!==undefined&&v.startMode!=='default'&&v.startMode!=='near-video')return null;
 if(v.countdown!==undefined&&typeof v.countdown!=='boolean')return null;
 return {...(v.startMode!==undefined?{startMode:v.startMode as PreviewOptions['startMode']}:{}),...(v.countdown!==undefined?{countdown:v.countdown as boolean}:{}),action:v.action as RemoteAction,...(v.action==='play-video'?{entryId:v.entryId as string}:{})};
}
export function queueRemoteCommand(state:RemoteState,value:unknown):RemoteCommand|null {
 const action=parseRemoteAction(value);if(!action)return null;
 const command={...action,id:++state.sequence};state.commands.push(command);state.commands=state.commands.slice(-32);return command;
}
export function remoteSnapshot(state:RemoteState,since:number,display=false,now=Date.now()){
 if(display)state.lastSeenAt=now;
 return {sequence:state.sequence,commands:state.commands.filter(c=>c.id>since),displayConnected:now-state.lastSeenAt<5000&&state.lastSeenAt>0};
}
