import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../vite.config.js';

test('hosting base preserves Pages defaults and selects Vercel root with explicit overrides',()=>{
 const previous=process.env.VERCEL;
 try{
  delete process.env.VERCEL;
  assert.equal(config({mode:'production'}).base,'/ear-training-app/');
  assert.equal(config({mode:'vercel'}).base,'/');
  process.env.VERCEL='1';
  assert.equal(config({mode:'production'}).base,'/');
  assert.equal(config({mode:'github'}).base,'/ear-training-app/');
 }finally{
  if(previous===undefined)delete process.env.VERCEL;else process.env.VERCEL=previous;
 }
});
