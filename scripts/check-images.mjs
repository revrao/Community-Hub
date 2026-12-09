import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { imageRegistry, isDisplayApproved } from '../src/lib/image-registry.ts';
import thumbnails from '../src/lib/event-thumbnails.json' with { type: 'json' };
export async function validateImages(publicDir = resolve('public')) {
  const errors = [];
  const approved = imageRegistry.filter(isDisplayApproved);
  const approvedByPath = new Map(approved.map(record => [record.filename, record]));
  for (const [source, entry] of Object.entries(thumbnails)) {
    const original = approvedByPath.get(source);
    if (original?.kind !== 'photograph' || original.sha256 !== entry.sourceSha256) {
      errors.push(`${source}: thumbnail source must match the approved photograph checksum`);
      continue;
    }
    for (const variant of entry.variants) {
      if (approvedByPath.has(variant.filename) ||
          !/^\/images\/event-thumbs\/[a-z0-9-]+-[123]x-[a-f0-9]{16}\.webp$/.test(variant.filename) ||
          !variant.filename.endsWith(`-${variant.density}x-${variant.sha256.slice(0, 16)}.webp`)) {
        errors.push(`${variant.filename}: invalid or duplicate thumbnail fingerprint`);
        continue;
      }
      approvedByPath.set(variant.filename, { ...original, ...variant });
    }
  }
  const files = await readdir(publicDir, { recursive: true, withFileTypes: true });
  const seen = new Set();
  for (const file of files) {
    if (!file.isFile()) continue;
    const full = resolve(file.parentPath, file.name);
    const bytes = await readFile(full);
    // Detect raster magic as well as extensions; renamed photo payloads must not bypass review.
    const raster = /\.(?:jpe?g|png|webp|gif|avif|heic|tiff?|bmp|ico)$/i.test(file.name) || bytes.subarray(0,3).equals(Buffer.from([255,216,255])) || bytes.subarray(1,4).toString() === 'PNG' || (bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') || /GIF8|ftypavif/.test(bytes.toString('ascii',0,32));
    const svg = /\.svg$/i.test(file.name) || bytes.toString('utf8',0,300).includes('<svg');
    if (!raster && !svg) continue;
    const path = '/' + relative(publicDir,full).split(sep).join('/');
    seen.add(path);
    const record = approvedByPath.get(path);
    if (!record) { errors.push(`${path}: unregistered or unapproved image`); continue; }
    if (raster && record.kind !== 'photograph') errors.push(`${path}: raster assets require photographic provenance review`);
    if (svg && /<image\b|<foreignObject\b|data:image|href\s*=\s*["\'](?!#)|url\s*\(\s*[^#\s]/i.test(bytes.toString())) errors.push(`${path}: embedded/linked image content is not allowed in graphics`);
    if (createHash('sha256').update(bytes).digest('hex') !== record.sha256) errors.push(`${path}: checksum mismatch; re-review the changed asset`);
  }
  for (const record of approvedByPath.values()) {
    if (!seen.has(record.filename)) errors.push(`${record.filename}: approved asset missing`);
  }
  return errors;
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
 const errors = await validateImages();
 if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
 else console.log('Image provenance validation passed: all served local images registered, approved and checksum-matched. User/Google avatars are outside this stock-image check.');
}
