import {Window} from 'happy-dom';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import {BASS_KEY,bassChords} from '../src/bass.js';
import {BASS_GUIDED_KEY,BASS_MODE_KEY,newGuidedBass} from '../src/bass-course.js';
import {initialState} from '../src/logic.js';
const asset=(await readdir('dist/assets')).find(f=>f.endsWith('.js')),source=await readFile('dist/assets/'+asset,'utf8');
const flush=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
function setup(saved={},controlled=false,guided=false){
 const w=new Window({url:'http://localhost:5173'});w.document.body.innerHTML='<div id="app"></div>';w.structuredClone=structuredClone;w.notes=[];w.stops=0;w.audioTimers=[];
 if(!guided)w.localStorage.setItem(BASS_MODE_KEY,'free');
 for(const [key,value]of Object.entries(saved))w.localStorage.setItem(key,value);
 w.AudioContext=class{currentTime=0;destination={};resume(){return Promise.resolve();}decodeAudioData(){return Promise.resolve({});}createBufferSource(){const note={connect(){},start(t){this.t=t;},stop(){w.stops++;},playbackRate:{value:1}};w.notes.push(note);return note;}createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}};}};
 w.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});w.setTimeout=fn=>{if(controlled)w.audioTimers.push(fn);else queueMicrotask(fn);return 1;};w.eval(source);w.document.querySelector('[data-section="bass"]').click();return w;
}
const state=w=>JSON.parse(w.localStorage.getItem(BASS_KEY));
const click=(w,id)=>w.document.getElementById('bass-'+id).click();
const enter=async(w,notes)=>{for(let i=0;i<4;i++){w.document.querySelector(`[data-bass-slot="${i}"]`).click();w.document.querySelector(`[data-bass-key="${notes[i]}"]`).click();await flush();click(w,'insert');}};
test('bass exercise supports hidden solution, exact notes, fixes, replay, refresh, aid and next without changing other exercises',async()=>{
 const existing={'ear-training-v1':JSON.stringify({...initialState(),stage:3}),'ear-training-chords-v1':JSON.stringify({version:1,stage:2,history:[],complete:false,pending:null,mode:'guided',selected:[1,2]})};
 let w=setup(existing),d=w.document;
 assert.equal(d.querySelectorAll('[data-bass-slot]').length,4);assert.equal(d.querySelectorAll('[data-bass-key]').length,24);assert.equal(d.querySelector('.bass-solution'),null);assert.equal(d.querySelector('#bass-reveal'),null);assert.ok(d.querySelector('#bass-check').disabled);
 d.querySelector('.bass-keyboard-scroll').scrollLeft=140;d.querySelector('[data-bass-slot="1"]').click();assert.equal(d.querySelector('.bass-keyboard-scroll').scrollLeft,140);
 click(w,'full');await flush();const full=w.notes.slice(-16);assert.equal(full.length,16);assert.deepEqual(full.filter(n=>n.playbackRate.value===.5).map(n=>Number(n.t.toFixed(2))),[.03,1.63,3.23,4.83]);
 const answer=bassChords(state(w).current.q).map(c=>c.bass),wrong=[...answer];wrong[0]=36+(wrong[0]-36+1)%12;await enter(w,wrong);click(w,'answer');await flush();assert.equal(state(w).current.attempts,0);click(w,'check');assert.equal(state(w).current.result.count,3);assert.equal(d.querySelectorAll('.bass-slot.wrong').length,1);assert.equal(d.querySelectorAll('.bass-slot.correct').length,3);assert.equal(d.querySelector('.bass-solution'),null);
 const saved={...existing,[BASS_KEY]:w.localStorage.getItem(BASS_KEY)};await w.happyDOM.close();w=setup(saved);d=w.document;assert.equal(state(w).current.attempts,1);assert.equal(d.querySelectorAll('.bass-slot.correct').length,3);
 click(w,'only');await flush();assert.equal(state(w).current.usedBassOnly,true);assert.equal(w.notes.length,4);assert.deepEqual(w.notes.map(n=>Number(n.t.toFixed(2))),[.03,1.63,3.23,4.83]);
 await enter(w,answer.map(n=>n+12));click(w,'check');assert.equal(state(w).current.result.count,4);assert.equal(state(w).current.firstSuccess,false);click(w,'reveal');assert.equal(d.querySelectorAll('.bass-solution li').length,4);click(w,'next');assert.equal(state(w).stats.completed,1);assert.equal(state(w).stats.assisted,1);assert.equal(state(w).stats.first,0);assert.deepEqual(state(w).current.answer,[null,null,null,null]);assert.equal(d.querySelector('.bass-solution'),null);
 for(const [key,value]of Object.entries(existing))assert.equal(w.localStorage.getItem(key),value);
 d.querySelector('[data-section="chords"]').click();assert.ok(d.querySelector('#chord-listen'));d.querySelector('[data-section="bass"]').click();assert.equal(state(w).stats.completed,1);d.querySelector('[data-section="intervals"]').click();assert.ok(d.querySelector('#listen'));await w.happyDOM.close();
});
test('navigation cancels bass audio and cannot start late audio after departure',async()=>{
 const w=setup(),d=w.document;click(w,'full');d.querySelector('[data-section="chords"]').click();await flush();assert.equal(w.notes.length,0);assert.ok(d.querySelector('#chord-listen'));await w.happyDOM.close();
});

test('auditioning piano keys leaves answers, active slot, results and attempts unchanged until explicit insertion',async()=>{
 const w=setup(),d=w.document,before=w.localStorage.getItem(BASS_KEY);
 assert.ok(d.querySelector('#bass-insert').disabled);
 for(const note of [36,37,43,48]){d.querySelector('[data-bass-key="'+note+'"]').click();await flush();assert.equal(w.localStorage.getItem(BASS_KEY),before);assert.equal(d.querySelector('[data-bass-slot="0"]').getAttribute('aria-pressed'),'true');}
 assert.equal(w.notes.length,4);assert.equal(d.querySelector('[data-bass-key="48"]').getAttribute('aria-pressed'),'true');
 click(w,'insert');assert.deepEqual(state(w).current.answer,[48,null,null,null]);assert.equal(state(w).current.active,1);assert.equal(state(w).current.attempts,0);assert.ok(d.querySelector('#bass-insert').disabled);
 click(w,'full');await flush();await enter(w,bassChords(state(w).current.q).map(c=>c.bass));click(w,'check');const checked=w.localStorage.getItem(BASS_KEY);d.querySelector('[data-bass-key="38"]').click();await flush();assert.equal(w.localStorage.getItem(BASS_KEY),checked);assert.equal(d.querySelectorAll('.bass-slot.correct').length,4);await w.happyDOM.close();
});

test('stop button stays beside playback controls and stops every scheduled note without changing answers',async()=>{
 const w=setup({},true),d=w.document,before=w.localStorage.getItem(BASS_KEY);
 assert.ok(d.querySelector('#bass-stop').disabled);assert.equal(d.querySelector('#bass-stop').parentElement,d.querySelector('#bass-full').parentElement);
 click(w,'full');await flush();assert.equal(w.notes.length,16);assert.equal(d.querySelector('#bass-stop').disabled,false);
 const stops=w.stops;click(w,'stop');assert.equal(w.stops,stops+16);assert.ok(d.querySelector('#bass-stop').disabled);assert.equal(w.localStorage.getItem(BASS_KEY),before);
 w.audioTimers.forEach(fn=>fn());await flush();assert.ok(d.querySelector('#bass-stop').disabled);assert.equal(d.querySelectorAll('.bass-beats .active').length,0);await w.happyDOM.close();
});

const course=w=>JSON.parse(w.localStorage.getItem(BASS_GUIDED_KEY));
test('guided bass requires ten solved progressions, allows help and retries, survives reload and stays separate from free practice',async()=>{
 const legacy={version:1,current:null,stats:{completed:3,first:1,assisted:2,last:null}},savedFree=JSON.stringify(legacy);
 let w=setup({[BASS_KEY]:savedFree},false,true),d=w.document;
 assert.equal(d.querySelector('#bass-guided').className,'selected');assert.equal(d.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'),'0');
 for(let i=0;i<10;i++){
 assert.equal(course(w).index,i);assert.equal(course(w).completed,i);
 click(w,i===0?'full':'only');await flush();const answer=bassChords(course(w).practice.current.q).map(c=>c.bass);
 if(i===0){const wrong=[...answer];wrong[0]=36+(wrong[0]-36+1)%12;await enter(w,wrong);click(w,'check');assert.equal(course(w).completed,0);assert.ok(d.querySelector('#bass-next').disabled);}
 await enter(w,answer);click(w,'check');assert.equal(course(w).completed,i+1);assert.equal(course(w).practice.stats.completed,i+1);assert.equal(d.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'),String(i+1));assert.ok(d.querySelector('#bass-check').disabled);
 if(i===0){assert.equal(course(w).practice.stats.assisted,0);click(w,'only');await flush();assert.equal(course(w).practice.stats.assisted,1);click(w,'only');await flush();assert.equal(course(w).practice.stats.assisted,1);}
 if(i===4){
 const saved={[BASS_KEY]:w.localStorage.getItem(BASS_KEY),[BASS_GUIDED_KEY]:w.localStorage.getItem(BASS_GUIDED_KEY),[BASS_MODE_KEY]:'guided'};await w.happyDOM.close();w=setup(saved,false,true);d=w.document;assert.equal(course(w).completed,5);assert.equal(d.querySelectorAll('.bass-slot.correct').length,4);
 click(w,'free');assert.equal(d.querySelector('[role="progressbar"]'),null);assert.equal(JSON.parse(w.localStorage.getItem(BASS_KEY)).stats.completed,3);const before=JSON.stringify(course(w));click(w,'full');await flush();await enter(w,bassChords(state(w).current.q).map(c=>c.bass));click(w,'check');click(w,'next');assert.equal(state(w).stats.completed,4);assert.equal(JSON.stringify(course(w)),before);click(w,'guided');assert.equal(course(w).completed,5);
 }
 if(i<9)click(w,'next');
 }
 assert.ok(d.querySelector('.bass-course-success'));assert.equal(d.querySelector('#bass-next'),null);assert.equal(course(w).practice.stats.first,9);assert.equal(course(w).practice.stats.assisted,10);assert.equal(state(w).stats.completed,4);
 click(w,'continue-free');assert.equal(d.querySelector('#bass-free').className,'selected');click(w,'guided');assert.ok(d.querySelector('.bass-course-success'));await w.happyDOM.close();
});

test('numbered chord buttons audition one harmony, highlight its original position and preserve answers and stats in both modes',async()=>{
 for(const guided of [false,true]){
 const w=setup({},true,guided),d=w.document,snapshot=()=>JSON.stringify(Object.fromEntries([BASS_KEY,BASS_GUIDED_KEY,BASS_MODE_KEY].map(k=>[k,w.localStorage.getItem(k)]))),before=snapshot();
 assert.equal(d.querySelectorAll('button[data-bass-chord]').length,4);
 for(let i=0;i<4;i++){
 const n=w.notes.length;d.querySelector(`[data-bass-chord="${i}"]`).click();await flush();assert.equal(w.notes.length,n+4);assert.ok(w.notes.slice(-4).every(n=>n.t===.03));assert.equal(w.notes.slice(-4).filter(n=>n.playbackRate.value===.5).length,1);
 const timers=w.audioTimers.splice(0);timers[0]();timers[1]();assert.equal(d.querySelector('.bass-beats .active').dataset.bassChord,String(i));assert.equal(d.querySelector(`[data-bass-chord="${i}"]`).getAttribute('aria-pressed'),'true');assert.equal(d.querySelector('#bass-stop').disabled,false);
 assert.equal(snapshot(),before);assert.equal(d.querySelectorAll('.bass-solution').length,0);assert.equal(d.querySelector('[data-bass-slot="0"]').getAttribute('aria-pressed'),'true');
 timers.slice(2).forEach(fn=>fn());await flush();assert.equal(d.querySelectorAll('.bass-beats .active').length,0);
 }
 // Interrupt the whole progression with the fourth chord; stale beats cannot change its highlight.
 click(w,'full');await flush();const stale=w.audioTimers.splice(0),stops=w.stops;d.querySelector('[data-bass-chord="3"]').click();await flush();assert.equal(w.stops,stops+20);
 const current=w.audioTimers.splice(0);current[0]();current[1]();stale.forEach(fn=>fn());await flush();assert.equal(d.querySelector('.bass-beats .active').dataset.bassChord,'3');assert.equal(snapshot(),before);
 click(w,'stop');current.slice(2).forEach(fn=>fn());await flush();assert.equal(d.querySelectorAll('.bass-beats .active').length,0);
 // Original full-progression beat animation still walks through all four numbered buttons.
 click(w,'full');await flush();const full=w.audioTimers.splice(0);for(let i=0;i<4;i++){full[i]();assert.equal(d.querySelector('.bass-beats .active').dataset.bassChord,String(i));}
 click(w,'stop');full.slice(4).forEach(fn=>fn());await flush();await w.happyDOM.close();
 }
});

test('answer slots replay their entered note and octave, stay selected for editing, and leave scoring unchanged',async()=>{
 for(const guided of [false,true]){
 const w=setup({},false,guided),d=w.document,practice=()=>guided?course(w).practice:state(w);
 d.querySelector('[data-bass-slot="2"]').click();await flush();assert.equal(w.notes.length,0);assert.equal(practice().current.active,2);
 await enter(w,[36,48,43,55]);const snapshot=structuredClone(practice());
 for(let i=0;i<4;i++){
 const count=w.notes.length;d.querySelector(`[data-bass-slot="${i}"]`).click();await flush();assert.equal(w.notes.length,count+1);assert.equal(w.notes.at(-1).playbackRate.value,[36,48,43,55][i]<48?.5:1);
 assert.equal(d.querySelector(`[data-bass-slot="${i}"]`).getAttribute('aria-pressed'),'true');assert.deepEqual(practice().current.answer,snapshot.current.answer);assert.equal(practice().current.active,i);assert.equal(practice().current.attempts,0);assert.equal(practice().current.usedBassOnly,false);assert.deepEqual(practice().stats,snapshot.stats);assert.ok(d.querySelector('#bass-insert').disabled);
 }
 // A new key remains an audition until inserted into the selected earlier slot.
 d.querySelector('[data-bass-slot="1"]').click();await flush();d.querySelector('[data-bass-key="50"]').click();await flush();assert.equal(practice().current.answer[1],48);click(w,'insert');assert.equal(practice().current.answer[1],50);assert.equal(practice().current.active,2);
 click(w,'full');await flush();await enter(w,bassChords(practice().current.q).map(c=>c.bass));click(w,'check');const checked=structuredClone(practice());d.querySelector('[data-bass-slot="0"]').click();await flush();assert.deepEqual(practice().current.result,checked.current.result);assert.deepEqual(practice().stats,checked.stats);assert.equal(practice().current.attempts,checked.current.attempts);await w.happyDOM.close();
 }
});

test('rapid keyboard auditions keep existing keys, focus and scroll without changing the answer',async()=>{
 const w=setup(),d=w.document,key=d.querySelector('[data-bass-key="48"]'),keyboard=d.querySelector('.bass-keyboard-scroll'),slot=d.querySelector('[data-bass-slot="0"]'),before=w.localStorage.getItem(BASS_KEY);
 keyboard.scrollLeft=125;key.focus();key.click();d.querySelector('[data-bass-key="50"]').click();await flush();assert.equal(d.querySelector('[data-bass-key="48"]'),key);assert.equal(d.querySelector('.bass-keyboard-scroll'),keyboard);assert.equal(d.querySelector('[data-bass-slot="0"]'),slot);assert.equal(d.activeElement,key);assert.equal(keyboard.scrollLeft,125);assert.equal(w.localStorage.getItem(BASS_KEY),before);assert.equal(d.querySelector('[data-bass-key="50"]').getAttribute('aria-pressed'),'true');assert.equal(d.querySelector('#bass-insert').disabled,false);await w.happyDOM.close();
});
