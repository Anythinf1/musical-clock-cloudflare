import {createRemoteState,queueRemoteCommand,remoteSnapshot,type RemoteState} from '../../../lib/remote-control.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const shared=globalThis as typeof globalThis&{musicClockRemote?:RemoteState};
const state=()=>shared.musicClockRemote??=createRemoteState();
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){
 const url=new URL(request.url);const since=Number(url.searchParams.get('since')??0);
 return Response.json(remoteSnapshot(state(),Number.isSafeInteger(since)?since:0,url.searchParams.get('display')==='1'),{headers});
}
export async function POST(request:Request){
 let origin:URL;try{origin=new URL(request.headers.get('origin')??'');}catch{return new Response('Origin required',{status:403});}
 const hosts=[new URL(request.url).host,request.headers.get('host'),request.headers.get('x-forwarded-host')];
 if(!['http:','https:'].includes(origin.protocol)||!hosts.includes(origin.host))return new Response('Origin rejected',{status:403});
 const text=await request.text();if(text.length>2048)return new Response('Command too large',{status:413});
 let value:unknown;try{value=JSON.parse(text);}catch{return new Response('Invalid JSON',{status:400});}
 const command=queueRemoteCommand(state(),value);
 return command?Response.json(command,{headers}):new Response('Invalid command',{status:400});
}
