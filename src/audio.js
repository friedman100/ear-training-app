import {playbackPlan} from './playback-plan.js';
export const NOTE_DURATION=.8;
export const NOTE_GAP=.05;
export const CHORD_DURATION=1.4;
export const RELEASE_TAIL=1.4;
export const PLAYBACK_DURATION_MS=Math.round((2*NOTE_DURATION+NOTE_GAP+RELEASE_TAIL+.05)*1000);
let context;
const buffers=new Map();
const pendingBuffers=new Map();
const sampleMidi=midi=>midi<48?midi+12:midi;
function pianoContext(){return context??=new AudioContext({latencyHint:'interactive'});}
function loadSample(midi){
 if(buffers.has(midi))return Promise.resolve();
 if(pendingBuffers.has(midi))return pendingBuffers.get(midi);
 const loading=(async()=>{
 const url=window.PIANO_SAMPLES?.[midi] ? `data:audio/mpeg;base64,${window.PIANO_SAMPLES[midi]}` : `${import.meta.env.BASE_URL}audio/${midi}.mp3`;
 const response=await fetch(url);
 if(!response.ok)throw new Error('Audio unavailable');
 buffers.set(midi,await pianoContext().decodeAudioData(await response.arrayBuffer()));
 })().finally(()=>pendingBuffers.delete(midi));
 pendingBuffers.set(midi,loading);return loading;
}
// Prepare without starting playback or resuming a suspended audio context.
export async function preparePiano(notes){
 pianoContext();
 await Promise.all([...new Set(notes.map(sampleMidi))].map(loadSample));
}
let sources=[];
let generation=0;
export function stop({fadeMs=0}={}){
 generation++;const now=context?.currentTime??0;
 sources.forEach(({source,gain,startAt,endAt})=>{try{
 if(fadeMs>0&&startAt<=now&&endAt>now){const end=Math.min(endAt,now+fadeMs/1000);
 if(gain.gain.cancelAndHoldAtTime)gain.gain.cancelAndHoldAtTime(now);
 else{const value=gain.gain.value;gain.gain.cancelScheduledValues?.(now);gain.gain.setValueAtTime(value??0,now);}
 gain.gain.linearRampToValueAtTime(0,end);source.stop(end);
 }else source.stop();
 }catch{}});sources=[];
}
export async function play(start,end,onPlaybackChange=()=>{},onSecondNote=()=>{},type='ascending'){
 return playPlan(playbackPlan(start,end,type,NOTE_DURATION+NOTE_GAP),onPlaybackChange,onSecondNote,type==='harmonic'?.7:1);
}
export function chordPlan(notes,broken=false){return notes.map((midi,i)=>({midi,offset:broken?i*(NOTE_DURATION+NOTE_GAP):0}));}
export function playChord(notes,broken=false,onPlaybackChange=()=>{},onReady=()=>{}){
 return playPlan(chordPlan(notes,broken),onPlaybackChange,onReady,broken?1:1/Math.sqrt(notes.length),{duration:broken?NOTE_DURATION:CHORD_DURATION});
}
export function playBassSequence(plan,onPlaybackChange=()=>{},onBeat=()=>{}){
 return playPlan(plan,onPlaybackChange,()=>{},1,{duration:1.3,release:.35,onBeat});
}
// Short lookahead for interactive keys; the progression scheduler keeps its timing.
export function playBassPreview(midi,onPlaybackChange=()=>{}){
 return playPlan([{midi,offset:0,level:.75}],onPlaybackChange,()=>{},1,{duration:1.3,release:.35,leadTime:.005});
}
export function playSongSequence(plan,spacing,onPlaybackChange=()=>{}){
 return playPlan(plan,onPlaybackChange,()=>{},1,{duration:Math.max(.4,spacing-.3),release:.35});
}
export function playReferenceSequence(plan,onPlaybackChange=()=>{}){
 if(!plan.length)throw Error('Empty reference');
 return playPlan(plan,onPlaybackChange,()=>{},.8);
}
async function playPlan(plan,onPlaybackChange,onReady,level,{duration=NOTE_DURATION,release=RELEASE_TAIL,onBeat,leadTime=.03}={}){
 stop();const request=generation;
 pianoContext();
 if(context.state!=='running')await context.resume();
 await preparePiano(plan.map(note=>note.midi));
 if(request!==generation)return;
 const time=context.currentTime+leadTime;
 const endOffset=Math.max(...plan.map(n=>n.offset+(n.duration??duration)+(n.release??release)));
 const lastEnding=plan.findLastIndex(n=>n.offset+(n.duration??duration)+(n.release??release)===endOffset);
 plan.forEach(({midi,offset},i)=>{
 const source=context.createBufferSource(),gain=context.createGain(),t=time+offset;
 source.buffer=buffers.get(sampleMidi(midi));
 if(midi<48)source.playbackRate.value=.5;
 const noteLevel=plan[i].level??level,noteDuration=plan[i].duration??duration,noteRelease=plan[i].release??release;
 source.connect(gain);gain.connect(context.destination);
 // Preserve the recorded piano's natural decay; soften its attack and release.
 gain.gain.setValueAtTime(0,t);
 gain.gain.linearRampToValueAtTime(noteLevel,t+.015);
 gain.gain.setValueAtTime(noteLevel,t+Math.max(.02,noteDuration-.3));
 // Exponential release falls to -80 dB before the final silent stop.
 gain.gain.exponentialRampToValueAtTime(.35*noteLevel,t+noteDuration);
 gain.gain.exponentialRampToValueAtTime(.0001*noteLevel,t+noteDuration+noteRelease-.02);
 gain.gain.linearRampToValueAtTime(0,t+noteDuration+noteRelease);
 if(i===lastEnding)source.onended=()=>{if(request===generation)onPlaybackChange(false);};
 source.start(t);source.stop(t+noteDuration+noteRelease);sources.push({source,gain,startAt:t,endAt:t+noteDuration+noteRelease});
 });
 if(onBeat)[...new Set(plan.map(note=>note.offset))].forEach((offset,i)=>setTimeout(()=>{if(request===generation)onBeat(i);},Math.round((leadTime+offset)*1000)));
 setTimeout(()=>{if(request===generation)onPlaybackChange(true);},Math.round(leadTime*1000));
 setTimeout(()=>{if(request===generation)onReady();},Math.round((leadTime+(plan[1]?.offset??0))*1000));
 await new Promise(resolve=>setTimeout(resolve,Math.round((endOffset+.05)*1000)));
}
