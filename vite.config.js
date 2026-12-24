import {defineConfig} from 'vite';

export default defineConfig(({mode})=>({
  // Keep project Pages as the default; explicit modes override host detection.
  base: mode==='vercel'||(mode!=='github'&&process.env.VERCEL==='1')
    ? '/' : '/ear-training-app/',
}));
