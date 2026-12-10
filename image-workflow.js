import {spawnSync} from 'node:child_process';
const sync=spawnSync(process.execPath,['sync-images.js',...process.argv.slice(2)],{stdio:'inherit'});
const scan=spawnSync(process.execPath,['photo-library.js','--strict'],{stdio:'inherit'});
process.exitCode=scan.status??1;
