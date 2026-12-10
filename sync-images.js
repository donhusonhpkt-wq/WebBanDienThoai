// Run on a machine with internet access. Only download images you are authorized to use.
import {readFile,writeFile,mkdir,rename,stat} from 'node:fs/promises';
import path from 'node:path';
const dir=new URL('./public/assets/',import.meta.url);
const refs=JSON.parse(await readFile(new URL('./IMAGE_SOURCES.json',import.meta.url),'utf8'));
await mkdir(dir,{recursive:true});
const manifest=new URL('photo-cache.json',dir);
let cache={};try{cache=JSON.parse(await readFile(manifest,'utf8'))}catch{}
const type=b=>b[0]===255&&b[1]===216&&b[2]===255?'jpg':b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'webp':null;
async function sync([name,r]){
 try{
  const old=cache[r.key];if(old&&!process.argv.includes('--refresh')){try{const f=await readFile(new URL(path.basename(old),dir));if(type(f)){console.log('Có sẵn:',name);return true}}catch{}}
  if(!process.argv.includes('--refresh'))for(const ext of ['jpg','jpeg','png','webp']){const nameOnDisk=r.key+'.'+ext;try{const b=await readFile(new URL(nameOnDisk,dir));if(type(b)){cache[r.key]='/assets/'+nameOnDisk;console.log('Ảnh cục bộ:',name);return true}}catch{}}
  const res=await fetch(r.image_url,{signal:AbortSignal.timeout(18000),headers:{Accept:'image/webp,image/png,image/jpeg','User-Agent':'Mozilla/5.0 (PhoneHub student project; image cache)'}});
  if(!res.ok)throw Error('HTTP '+res.status);
  if(Number(res.headers.get('content-length'))>12000000)throw Error('Tệp quá lớn');
  const b=Buffer.from(await res.arrayBuffer());const ext=type(b);if(!ext||b.length<1500||b.length>12000000)throw Error('Không phải ảnh JPEG/PNG/WebP hợp lệ');
  const filename=r.key+'.'+ext;await writeFile(new URL(filename+'.tmp',dir),b);await rename(new URL(filename+'.tmp',dir),new URL(filename,dir));cache[r.key]='/assets/'+filename;console.log('OK:',name,'—',r.color);return true;
 }catch(e){console.error('CHƯA TẢI:',name,'—',e.message);return false}
}
const entries=Object.entries(refs);let ok=0;
for(let i=0;i<entries.length;i+=5){const batch=await Promise.all(entries.slice(i,i+5).map(sync));ok+=batch.filter(Boolean).length;await writeFile(manifest,JSON.stringify(cache,null,2)+'\n');}
console.log(`Kết quả: ${ok}/${entries.length} model có ảnh lưu cục bộ.`);if(ok!==entries.length)process.exitCode=1;
