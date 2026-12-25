import test from 'node:test';
import assert from 'node:assert/strict';
import {playBassSequence,playChord,play,CHORD_DURATION,NOTE_DURATION,NOTE_GAP,RELEASE_TAIL,PLAYBACK_DURATION_MS} from '../src/audio.js';
test('sampled piano is softened on initial and repeated playback with a gentle overlapping release',async()=>{
 const original={AudioContext:globalThis.AudioContext,window:globalThis.window,fetch:globalThis.fetch,setTimeout:globalThis.setTimeout};
 const notes=[],envelopes=[],delays=[];
 globalThis.window={PIANO_SAMPLES:Object.fromEntries(Array.from({length:49},(_,i)=>[48+i,'sample']))};
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
 globalThis.setTimeout=(fn,ms)=>{delays.push(ms);queueMicrotask(fn);return 1;};
 globalThis.AudioContext=class{
 currentTime=10;destination={};resume(){return Promise.resolve();}decodeAudioData(){return Promise.resolve({});}
 createBufferSource(){const note={playbackRate:{value:1},connect(){},start(t){this.startTime=t;},stop(t){if(t!==undefined)this.stopTime=t;}};notes.push(note);return note;}
 createGain(){const events=[];envelopes.push(events);return {connect(){},gain:{setValueAtTime(v,t){events.push({type:'set',v,t});},linearRampToValueAtTime(v,t){events.push({type:'ramp',v,t});},exponentialRampToValueAtTime(v,t){events.push({type:'exponential',v,t});}}};}
 };
 try{
 for(const pair of [[60,67],[60,67],[72,76]]){
 await play(...pair);
 const [first,second]=notes.slice(-2);
 assert.ok(Math.abs(first.stopTime-first.startTime-NOTE_DURATION-RELEASE_TAIL)<1e-9);
 assert.ok(Math.abs(second.startTime-first.startTime-(NOTE_DURATION+NOTE_GAP))<1e-9);
 assert.ok(Math.abs(first.stopTime-second.startTime-(RELEASE_TAIL-NOTE_GAP))<1e-9);
 assert.ok(first.stopTime>second.startTime);
 for(const envelope of envelopes.slice(-2)){
 assert.equal(envelope[0].v,0);
 assert.ok(envelope[1].t>envelope[0].t&&envelope[1].t-envelope[0].t<.03);
 assert.equal(envelope[1].v,1); // Samples carry the audition's calibrated level.
 assert.equal(envelope.at(-1).v,0);
 assert.equal(envelope.at(-2).type,'exponential');
 assert.equal(envelope.at(-2).v,.0001);
 assert.ok(Math.abs(envelope.at(-1).t-envelope.at(-2).t-.02)<1e-9);
 assert.ok(envelope.at(-2).t-envelope[2].t>1.5);
 }
 assert.ok(10+PLAYBACK_DURATION_MS/1000>=second.stopTime);
 }
 assert.equal(notes.length,6);assert.ok(delays.includes(PLAYBACK_DURATION_MS));
 for(const type of ['descending','upDown','harmonic']){
 const count=type==='upDown'?4:2;const before=notes.length;let ready=false;
 await play(60,67,()=>{},()=>{ready=true;},type);
 assert.ok(ready);assert.equal(notes.length-before,count);
 const played=notes.slice(-count),levels=envelopes.slice(-count);
 const offsets=played.map(note=>Number((note.startTime-played[0].startTime).toFixed(2)));
 assert.deepEqual(offsets,type==='harmonic'?[0,0]:Array.from({length:count},(_,i)=>i*.85));
 assert.ok(delays.at(-1)/1000+10>=played.at(-1).stopTime);
 assert.equal(levels[0][1].v,type==='harmonic'?.7:1);
 }
 for(const tones of [[60,67,72],[60,67,72,76]])for(const broken of [false,true]){
 const before=notes.length;await playChord(tones,broken);const played=notes.slice(before);assert.equal(played.length,tones.length);
 played.forEach((note,i)=>assert.ok(Math.abs(note.startTime-played[0].startTime-(broken?i*.85:0))<1e-9));
 assert.equal(envelopes.at(-1)[1].v,broken?1:1/Math.sqrt(tones.length));
 played.forEach(note=>assert.ok(Math.abs(note.stopTime-note.startTime-(broken?NOTE_DURATION:CHORD_DURATION)-RELEASE_TAIL)<1e-9));
 }
 const {bassPlan}=await import('../src/bass.js');
 for(const bassOnly of [false,true]){
 const plan=bassPlan({patternIndex:0,key:0},bassOnly),before=notes.length,beats=[];
 await playBassSequence(plan,()=>{},i=>beats.push(i));const played=notes.slice(before);
 assert.equal(played.length,bassOnly?4:16);assert.deepEqual(beats,[0,1,2,3]);
 played.forEach((note,i)=>{assert.equal(note.playbackRate.value,plan[i].midi<48?.5:1);assert.ok(Math.abs(note.startTime-10.03-plan[i].offset)<1e-9);assert.ok(Math.abs(note.stopTime-note.startTime-1.65)<1e-9);});
 }
 }finally{Object.assign(globalThis,original);}
});

test('bass keyboard preview has short lookahead and fades an interrupted sounding note',async()=>{
 const original={AudioContext:globalThis.AudioContext,window:globalThis.window,fetch:globalThis.fetch,setTimeout:globalThis.setTimeout};let ctx;const notes=[],events=[],delays=[];
 globalThis.window={PIANO_SAMPLES:{48:'sample',50:'sample'}};globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});globalThis.setTimeout=(fn,ms)=>{delays.push(ms);queueMicrotask(fn);return 1;};
 globalThis.AudioContext=class{currentTime=10;destination={};constructor(){ctx=this;}resume(){return Promise.resolve();}decodeAudioData(){return Promise.resolve({});}createBufferSource(){const n={connect(){},playbackRate:{value:1},start(t){this.startAt=t;},stop(t){this.stopAt=t;}};notes.push(n);return n;}createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(v,t){events.push(['ramp',v,t]);},exponentialRampToValueAtTime(){},cancelAndHoldAtTime(t){events.push(['hold',t]);}}};}};
 try{const audio=await import('../src/audio.js?interactive-bass-test');await audio.playBassPreview(36);assert.equal(notes[0].startAt,10.005);assert.equal(notes[0].playbackRate.value,.5);assert.equal(delays[0],5);ctx.currentTime=10.2;audio.stop({fadeMs:20});assert.deepEqual(events.at(-2),['hold',10.2]);assert.equal(events.at(-1)[0],'ramp');assert.equal(events.at(-1)[1],0);assert.ok(Math.abs(events.at(-1)[2]-10.22)<1e-8);assert.ok(Math.abs(notes[0].stopAt-10.22)<1e-8);await audio.playBassPreview(50);assert.ok(Math.abs(notes[1].startAt-10.205)<1e-8);}finally{Object.assign(globalThis,original);}
});

test('preparing piano shares in-flight decoding, stays silent, retries failures and removes loading from warmed keys',async()=>{
 const original={AudioContext:globalThis.AudioContext,window:globalThis.window,fetch:globalThis.fetch,setTimeout:globalThis.setTimeout};
 let resumeCount=0,decodeCount=0,fetchCount=0,fail=true,releaseFetch;const notes=[],options=[];
 globalThis.window={PIANO_SAMPLES:{48:'C',49:'Db'}};
 globalThis.fetch=async url=>{fetchCount++;if(url.endsWith('Db')&&fail)return {ok:false};if(url.endsWith('C'))await new Promise(resolve=>{releaseFetch=resolve;});return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};};
 globalThis.setTimeout=fn=>{queueMicrotask(fn);return 1;};
 globalThis.AudioContext=class{state='running';currentTime=10;destination={};constructor(value){options.push(value);}resume(){resumeCount++;return Promise.resolve();}decodeAudioData(){decodeCount++;return Promise.resolve({});}createBufferSource(){const n={connect(){},playbackRate:{value:1},start(t){this.time=t;},stop(){}};notes.push(n);return n;}createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}};}};
 try{
 const audio=await import('../src/audio.js?preload-test');
 const first=audio.preparePiano([36,48]),second=audio.preparePiano([48]);assert.equal(fetchCount,1);releaseFetch();await Promise.all([first,second]);
 assert.equal(decodeCount,1);assert.equal(resumeCount,0);assert.equal(notes.length,0);assert.equal(options[0].latencyHint,'interactive');
 await assert.rejects(audio.preparePiano([49]),/Audio unavailable/);fail=false;await audio.preparePiano([49]);assert.equal(fetchCount,3);
 await audio.playBassPreview(36);assert.equal(fetchCount,3);assert.equal(notes.length,1);assert.equal(notes[0].time,10.005);assert.equal(notes[0].playbackRate.value,.5);assert.equal(resumeCount,0);
 }finally{Object.assign(globalThis,original);}
});
