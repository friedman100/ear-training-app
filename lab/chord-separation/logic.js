import {createTracker} from '../../public/sing-back/pitch.js';
import {newRoot,RANGES} from '../harmonic-separation/logic.js';
export const QUALITIES={major:{label:'מז׳ור · Major',offsets:[0,4,7]},minor:{label:'מינור · Minor',offsets:[0,3,7]},diminished:{label:'מוקטן · Diminished',offsets:[0,3,6]},augmented:{label:'מוגדל · Augmented',offsets:[0,4,8]}};
export const SEVENTH_QUALITIES={maj7:{label:'Major 7',offsets:[0,4,7,11]},min7:{label:'Minor 7',offsets:[0,3,7,10]},dom7:{label:'Dominant 7',offsets:[0,4,7,10]},halfDim7:{label:'חצי מוקטן · m7♭5',offsets:[0,3,6,10]}};
// For sevenths the register bounds the root, not the complete chord span.
export function seventhRoots(range='middle'){const [low]=RANGES[range];return Array.from({length:12},(_,i)=>low+i);}
export function newSeventhChord(range='middle',quality='maj7',previous,random=Math.random){return newChord(range,quality,previous,random,SEVENTH_QUALITIES,seventhRoots(range));}
export function newChord(range='middle',quality='major-minor',previous,random=Math.random,qualities=QUALITIES,rootCandidates=null){
 const types=Object.keys(qualities);
 const pool=quality==='major-minor'?['major','minor']:types;
 const type=['mixed','major-minor'].includes(quality)?pool[Math.min(pool.length-1,Math.floor(random()*pool.length))]:quality;
 if(!qualities[type])throw new Error('Unknown chord');
 const options=rootCandidates?.filter(root=>root!==previous);
 const root=options?options[Math.min(options.length-1,Math.floor(random()*options.length))]:newRoot(range,qualities[type].offsets.at(-1),previous,random);return {type,notes:qualities[type].offsets.map(n=>root+n)};
}
export function createChordAttempt(noteCount=3){
 if(!Number.isInteger(noteCount)||noteCount<2)throw Error('Invalid note count');
 const tracker=createTracker({tolerance:40,holdMs:500});let index=0,matched=false;
 return {get index(){return index;},get matched(){return matched;},get complete(){return index===noteCount-1&&matched;},reset(){index=0;matched=false;tracker.reset();},clearReading(){tracker.reset();},
 update(detection,notes,time){if(matched)return null;const result=tracker.update(detection,notes[index],time);if(result.reliable&&result.accurate&&result.success)matched=true;return result;},
 advance(){if(!matched||index===noteCount-1)return false;index++;matched=false;tracker.reset();return true;}};
}
