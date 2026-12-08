import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const js = (await build({entryPoints:['app.tsx'],bundle:true,format:'iife',jsx:'automatic',minify:true,write:false,define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script');
const css = await readFile('styles.css','utf8');
await mkdir('dist',{recursive:true});
await writeFile('dist/Persian-CSV-Preflight.html',`<!doctype html>
<html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'"><meta name="referrer" content="no-referrer"><title>CSV سالم فارسی</title><style>${css}</style><body><div id="root"></div><noscript>برای پردازش محلی فایل، جاوااسکریپت مرورگر باید فعال باشد.</noscript><script>${js}</script></body></html>`);
