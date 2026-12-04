import test from 'node:test';import assert from 'node:assert/strict';
import {createRemoteState,parseRemoteAction,queueRemoteCommand,remoteSnapshot} from '../lib/remote-control.ts';
test('remote commands preserve order and only reach displays after their cursor',()=>{
 const state=createRemoteState();queueRemoteCommand(state,{action:'next-video'});queueRemoteCommand(state,{action:'play-video',entryId:'piano-man'});
 assert.deepEqual(remoteSnapshot(state,1,false,100).commands,[{id:2,action:'play-video',entryId:'piano-man'}]);
 assert.equal(remoteSnapshot(state,0,false,100).displayConnected,false);
 assert.equal(remoteSnapshot(state,0,true,100).displayConnected,true);
 assert.equal(remoteSnapshot(state,2,false,5200).displayConnected,false);
 for(let i=0;i<40;i++)queueRemoteCommand(state,{action:'return-now'});assert.equal(state.commands.length,32);
});
test('invalid remote requests cannot queue arbitrary operations',()=>{
 const state=createRemoteState();for(const value of [null,{}, {action:'shell'}, {action:'play-video'}, {action:'play-video',entryId:'x'.repeat(201)}]){assert.equal(parseRemoteAction(value),null);assert.equal(queueRemoteCommand(state,value),null);}
 assert.equal(state.sequence,0);
});

test('HTTP remote rejects cross-origin commands and accepts the private same-origin controller',async()=>{
 const {GET,POST}=await import('../app/api/remote/route.ts');
 const make=(origin,body)=>new Request('https://clock.example/api/remote',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await POST(make('https://other.example',{action:'next-video'}))).status,403);
 assert.equal((await POST(make('https://clock.example',{action:'shell'}))).status,400);
 assert.equal((await POST(make('https://clock.example',{action:'play-video',entryId:'piano-man'}))).status,200);
 const status=await(await GET(new Request('https://clock.example/api/remote?display=1'))).json();
 assert.equal(status.displayConnected,true);assert.equal(status.commands.at(-1).entryId,'piano-man');
});

test('preview options survive commands and reject invalid values',()=>{
 const state=createRemoteState();
 const command=queueRemoteCommand(state,{action:'play-video',entryId:'piano-man',startMode:'near-video',countdown:true});
 assert.deepEqual(remoteSnapshot(state,0).commands,[command]);assert.equal(command.startMode,'near-video');assert.equal(command.countdown,true);
 for(const value of [{action:'next-video',startMode:'instant'}, {action:'next-video',countdown:'true'}])assert.equal(parseRemoteAction(value),null);
});
test('short previews preserve the fade and lyric lead, with room for a full countdown',async()=>{
 const {previewLeadSeconds,countdownDigit}=await import('../lib/remote-control.ts');
 const {videoPlaybackPlan,videoWarmupSeconds}=await import('../lib/video-reveal.ts');
 const entry={lyricSeconds:69};const target=100000;
 assert.equal(previewLeadSeconds(),15);
 for(const countdown of [false,true]){
  const lead=previewLeadSeconds({startMode:'near-video',countdown});
  const now=target-lead*1000;const plan=videoPlaybackPlan(entry,target,now);
  assert.equal(videoWarmupSeconds(entry,plan.offsetSeconds),countdown?3:2);
  assert.equal(now+(entry.lyricSeconds-plan.offsetSeconds)*1000,target);
 }
 assert.deepEqual([3.1,3,2.01,2,1.01,1,.01,0,-1].map(countdownDigit),[null,3,3,2,2,1,1,null,null]);
});
