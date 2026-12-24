import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access,readdir} from 'node:fs/promises';

const base=process.env.EXPECTED_BASE||'/ear-training-app/';

test('Hosting serves JS, CSS and all piano samples under the repository path',async()=>{
 const html=await readFile('dist/index.html','utf8');
 const assets=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m=>m[1]);
 assert.equal(assets.length,2);
 for(const url of assets){
 assert.ok(url.startsWith(base+'assets/'));
 await access('dist/'+url.replace(base,''));
 }
 const bundle=await readFile('dist/assets/'+(await readdir('dist/assets')).find(f=>f.endsWith('.js')),'utf8');
 assert.ok(bundle.includes(base+'audio/'));
 for(let note=48;note<=96;note++){
 const served=await readFile(`dist/audio/${note}.mp3`);
 const original=await readFile(`public/audio/${note}.mp3`);
 assert.deepEqual(served,original);
 }
});

test('published singing page resolves shared controllers, styles and piano samples from its project path',async()=>{
 const html=await readFile('dist/singing/index.html','utf8');
 assert.ok(html.includes('data-singing-production'));assert.ok(!html.includes('ניסוי אישי'));assert.ok(html.includes('timed-retry'));
 const page=new URL(base+'singing/','https://example.test');
 for(const match of html.matchAll(/(?:src|href)="([^"#]+\.(?:js|css)(?:\?[^" ]*)?)"/g)){const url=new URL(match[1],page);assert.ok(url.pathname.startsWith(base));await access('dist/'+url.pathname.replace(base,''));}
 for(const path of ['singing/experience.js','singing/progression.js','singing/pair-progression.js','singing/warmup-patterns.js','singing/warmup-progression.js','sing-back/app.js','sing-back/timed-pair.js','sing-back/timeline.js']){
 const js=await readFile('dist/'+path,'utf8');for(const match of js.matchAll(/from ['"]([^'"]+)['"]/g)){const url=new URL(match[1],new URL(path,'https://example.test'+base));await access('dist/'+url.pathname.replace(base,''));}
 }
});

test('published demo song is the committed MP3 under the project-site path',async()=>{
 const {SONGS,songSource}=await import('../src/songs.js');
 for(const song of SONGS){const source=songSource(song);if(source.type!=='audio')continue;assert.deepEqual(await readFile('dist/'+source.src),await readFile('public/'+source.src));const url=new URL(source.src,'https://example.test'+base);assert.ok(url.pathname.startsWith(base+'songs/'));}
});

test('nested melody library resolves its bundled assets and piano samples',async()=>{
 const page=new URL(base+'melody-lab/','https://example.test');
 const html=await readFile('dist/melody-lab/index.html','utf8');
 for(const match of html.matchAll(/(?:src|href)="([^"#]+\.(?:js|css)(?:\?[^" ]*)?)"/g)){
  const url=new URL(match[1],page);
  assert.ok(url.pathname.startsWith(base+'melody-lab/'));
  await access('dist/'+url.pathname.slice(base.length));
 }
 for(let note=48;note<=96;note++)await access(`dist/melody-lab/audio/${note}.mp3`);
});
