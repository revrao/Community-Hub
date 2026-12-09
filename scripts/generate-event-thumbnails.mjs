import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { imageRegistry, isDisplayApproved } from '../src/lib/image-registry.ts';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const destination = '/images/event-thumbs';
await mkdir('public'+destination,{recursive:true});
const generated = {};
for (const record of imageRegistry.filter(r => r.kind === 'photograph' && isDisplayApproved(r))) {
 const original = await readFile('public'+record.filename);
 if (sha(original) !== record.sha256) throw new Error('Approved source changed: '+record.filename);
 const {width,height} = await sharp(original).metadata();
 generated[record.filename]={sourceSha256:record.sha256,variants:[]};
 for (const density of [1,2,3]) {
  const edge = 88*density;
  const options = { [width < height ? 'width' : 'height']:edge, withoutEnlargement:true };
  const bytes = await sharp(original).resize(options).webp({quality:86,effort:6}).toBuffer();
  const hash=sha(bytes);
  const file=`${destination}/${basename(record.filename,'.webp')}-${density}x-${hash.slice(0,16)}.webp`;
  await writeFile('public'+file,bytes);
  generated[record.filename].variants.push({density,filename:file,sha256:hash});
 }
}
await writeFile('src/lib/event-thumbnails.json',JSON.stringify(generated,null,2)+'\n');
