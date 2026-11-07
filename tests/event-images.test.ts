import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { categories } from "../src/lib/categories.ts";
import { categoryImages, eventImageSource } from "../src/lib/event-images.ts";
import { imageRegistry, isDisplayApproved } from "../src/lib/image-registry.ts";
import { createDemoState } from "../src/lib/demo/model.ts";
import { eventFromRow } from "../src/lib/data.ts";
import { validateImages } from "../scripts/check-images.mjs";

test("category defaults use owner-approved photos or registered non-photographic placeholders", async () => {
 assert.equal(new Set(Object.values(categoryImages).map(p=>p.src)).size,7);
 assert.deepEqual(await validateImages(), []);
 for (const c of categories) {
  const record=imageRegistry.find(r=>r.filename===categoryImages[c.type].src)!;
  assert.equal(record.kind,"photograph"); assert.ok(isDisplayApproved(record));
 }
 assert.equal(imageRegistry.filter(r=>r.kind==="photograph").length,10);
 assert.equal(imageRegistry.filter(r=>r.kind==="photograph" && isDisplayApproved(r)).length,7);
});
test("unverified custom URLs and retired stock cannot bypass registry approval",()=>{
 const base=createDemoState().events[0];
 for(const c of categories){
  for(const value of [undefined,"","https://example.com/custom.webp","/uploads/event.webp","javascript:alert(1)"])
   assert.equal(eventImageSource(value,c.type),categoryImages[c.type].src);
  const row={...base,category:c.value,organizer_id:base.organizerId,location_name:base.place,starts_at:base.startsAt,ends_at:base.endsAt};
  assert.equal(eventFromRow(row).image,categoryImages[c.type].src);
  assert.equal(eventImageSource(eventFromRow({...row,image_url:"https://example.com/unverified.webp"}).image,c.type),categoryImages[c.type].src);
 }
 assert.equal(eventImageSource(categoryImages.arts.src,"volunteer"),categoryImages.arts.src);
});
test("photography requires human approval, capture evidence and verified non-generative history",()=>{
 const candidate={...imageRegistry.find(r=>r.kind==="photograph")!,active:true,status:"verified-human-captured",generativeHistory:"no-generative-editing-verified",humanApproval:"approved",reviewer:"Example human review — test only"};
 assert.ok(isDisplayApproved(candidate));
 for(const patch of [{humanApproval:"pending"},{status:"uncertain"},{generativeHistory:"Unverified"},{photographer:null},{active:false},{evidence:""}]) assert.equal(isDisplayApproved({...candidate,...patch}),false);
});
test("validator rejects unregistered rasters, modified registered assets and embedded raster SVGs",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"community-image-policy-"));
 try{
  await writeFile(join(dir,"unregistered.jpg"),Buffer.from([255,216,255,0]));
  await mkdir(join(dir,"images/categories"),{recursive:true});
  await writeFile(join(dir,"images/categories/arts.svg"),'<svg><image href="data:image/png;base64,AA"/></svg>');
  const errors=await validateImages(dir);
  assert.ok(errors.some(e=>e.includes("unregistered.jpg: unregistered")));
  assert.ok(errors.some(e=>e.includes("checksum mismatch")));
  assert.ok(errors.some(e=>e.includes("embedded/linked")));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test("demo uses the same provenance-gated category defaults",()=>{
 for(const event of createDemoState().events) assert.equal(event.image,categoryImages[event.type].src);
});

test("approved arts image retains visible-credit and share-alike license information",()=>{
 const arts=imageRegistry.find(r=>r.usage==="arts" && r.kind==="photograph" && isDisplayApproved(r))!;
 assert.equal(arts.license,"CC BY-SA 4.0");
 assert.equal(arts.licenseUrl,"https://creativecommons.org/licenses/by-sa/4.0/");
 assert.match(arts.creditNotice!,/MinnetristaMKT/);
 assert.match(arts.creditNotice!,/adapted image is available under CC BY-SA 4.0/);
});
