// Create a local catalog of real, authorized product images. Never generates or recolors a device.
import fs from 'node:fs/promises';
const root=new URL('./public/assets/',import.meta.url);
const refs=JSON.parse(await fs.readFile(new URL('./IMAGE_SOURCES.json',import.meta.url),'utf8'));
const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
await fs.mkdir(root,{recursive:true});
await fs.writeFile(new URL('image-sources.json',root),JSON.stringify(refs,null,2)+'\n');
const names=await fs.readdir(root);const library={};
function valid(b){return b.length>1000&&(b[0]===255&&b[1]===216&&b[2]===255||b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')}
for(const [name,r] of Object.entries(refs)){
 const pictures=[];for(const file of names){const base=file.replace(/\.(jpg|jpeg|png|webp)$/i,'');if(base===file||!(base===r.key||base.startsWith(r.key+'__')))continue;
 const b=await fs.readFile(new URL(file,root));if(!valid(b)){console.warn('Tệp ảnh không hợp lệ:',file);continue}
 const [,color=slug(r.color),angle='main']=base.split('__');if(!/^[a-z0-9-]+$/.test(color)||!['main','front','back','side','detail'].includes(angle))continue;
 pictures.push({color,angle,url:'/assets/'+encodeURIComponent(file)});
 }
 pictures.sort((a,b)=>Number(b.angle==='main')-Number(a.angle==='main')||a.angle.localeCompare(b.angle));library[r.key]=pictures;
 console.log(`${pictures.length?'OK':'THIẾU'} ${name}: ${pictures.length} tệp ảnh`);
}
await fs.writeFile(new URL('photo-library.json',root),JSON.stringify(library,null,2)+'\n');const count=Object.values(library).filter(x=>x.length).length;
console.log(`${count}/${Object.keys(refs).length} model có ảnh cục bộ. Kiểm tra hình ảnh thực tế và quyền sử dụng bằng mắt; kiểm tra định dạng không chứng minh đúng model/màu.`);
if(process.argv.includes('--strict')&&count!==Object.keys(refs).length)process.exitCode=1;
