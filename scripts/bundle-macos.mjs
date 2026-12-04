import fs from 'node:fs';import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {INITIAL_ENTRIES} from '../lib/clock.ts';
import {FEATURED_VIDEO_ENTRIES} from '../lib/featured-videos.ts';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=process.argv[2];if(!output)throw Error('Pass the app Resources directory.');
fs.mkdirSync(output,{recursive:true});
let html=fs.readFileSync(path.join(root,'.next/server/app/native.html'),'utf8');
const asset=url=>{if(!url.startsWith('/_next/static/'))throw Error(`Unexpected native asset ${url}`);return fs.readFileSync(path.join(root,'.next/static',url.slice('/_next/static/'.length)),'utf8');};
html=html.replace(/<link\b[^>]*\brel="preload"[^>]*>/g,'');
html=html.replace(/<script\b([^>]*?)\bsrc="([^"]+)"([^>]*)><\/script>/g,(_tag,before,url,after)=>{
 const code=asset(url).replace(/<\/script/gi,'<\\/script');
 return `<script${/noModule|nomodule/.test(before+after)?' nomodule':''}>${code}</script>`;
});
const styles=[...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)];
const bundledCSS=[];
for(const match of styles){
 const css=asset(match[1]).replace(/@import\s+url\([^)]*\)\s*;/g,'');
 bundledCSS.push(css);
 const data='data:text/css;base64,'+Buffer.from(css).toString('base64');
 html=html.replaceAll(match[1],data);
}
// Production page scripts and styles are inline/data resources. No server or
// custom URL interception is needed; the HTTPS base identifies this installed app.
if(/<script[^>]+src=/.test(html)||/<link[^>]+(?:href="\/_next)/.test(html))throw Error('An unbundled script or stylesheet remains.');
fs.writeFileSync(path.join(output,'clock.html'),html);
fs.writeFileSync(path.join(output,'clock.css'),bundledCSS.join('\n'));
fs.writeFileSync(path.join(output,'songs.json'),JSON.stringify([...FEATURED_VIDEO_ENTRIES,...INITIAL_ENTRIES],null,2));
console.log(`Bundled ${(Buffer.byteLength(html)/1024).toFixed(0)} KiB of clock resources.`);
