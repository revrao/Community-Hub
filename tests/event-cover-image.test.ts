import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { normalizeEventCover, resizeLegacyCoverThumbnail } from "../src/lib/event-cover-image.ts";
import { coverBase, coverThumbnailSizes, isCoverBase, maxCoverBytes, parseCoverProvenance, readCoverReviewNote } from "../src/lib/event-covers.ts";

test("event covers strip metadata and produce responsive WebP variants", async () => {
  const original = await sharp({
    create: { width: 2200, height: 1400, channels: 3, background: "#135ca8" },
  }).withMetadata({ orientation: 6 }).withExif({ IFD0: { Artist: "Metadata must be removed" } }).jpeg().toBuffer();
  assert.ok((await sharp(original).metadata()).exif);
  const variants = await normalizeEventCover(original, "image/jpeg");
  for (const [name, bytes] of Object.entries(variants)) {
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.icc, undefined);
    if (name === "detail") {
      assert.equal(metadata.height, 960);
      assert.ok(metadata.width! < metadata.height!);
    } else {
      const size = 88 * Number(name.at(-1));
      assert.equal(metadata.width, Math.round(size * 1400 / 2200));
      assert.equal(metadata.height, size);
    }
  }
});

test("event covers reject unsafe, spoofed, empty and oversized files", async () => {
  const png = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "blue" },
  }).png().toBuffer();
  await assert.rejects(normalizeEventCover(png, "image/jpeg"));
  await assert.rejects(normalizeEventCover(Buffer.from("<svg/>"), "image/svg+xml"));
  await assert.rejects(normalizeEventCover(Buffer.from("<svg/>"), "image/png"));
  await assert.rejects(normalizeEventCover(png.subarray(0, 20), "image/png"));
  await assert.rejects(normalizeEventCover(new Uint8Array(), "image/png"));
  await assert.rejects(normalizeEventCover(new Uint8Array(maxCoverBytes + 1), "image/png"));
});

test("cover image URLs are constrained to the versioned application route", () => {
  const uuid = "90000000-0000-4000-8000-000000000001";
  assert.ok(isCoverBase(coverBase(uuid, uuid)!));
  assert.equal(coverBase(uuid, "../private"), null);
  assert.equal(isCoverBase("https://example.test" + coverBase(uuid, uuid)), false);
  assert.equal(isCoverBase(coverBase(uuid, uuid) + "?review=1"), false);
});

test("landscape, portrait, square, logo and flyer thumbnails keep their full aspect ratio", async () => {
  const fixtures = [
    ["landscape", 600, 300], ["portrait", 300, 600], ["square", 400, 400],
    ["logo", 800, 160], ["flyer", 280, 700],
  ] as const;
  for (const [name, width, height] of fixtures) {
    const input = await sharp({ create: { width, height, channels: 4, background: "#c53d5e80" } }).png().toBuffer();
    const images = await normalizeEventCover(input, "image/png");
    for (const [key, size] of Object.entries(coverThumbnailSizes)) {
      const image = await sharp(images[key]).metadata();
      const scale = Math.min(size / Math.max(width, height), 1);
      assert.equal(image.width, Math.round(width * scale), `${name} width`);
      assert.equal(image.height, Math.round(height * scale), `${name} height`);
      assert.equal(image.hasAlpha, true, `${name} transparency`);
    }
  }
});

test("older covers can derive an uncropped preview from their stored detail image", async () => {
  const detail = await sharp({ create: { width: 300, height: 600, channels: 3, background: "blue" } }).webp().toBuffer();
  const result = await resizeLegacyCoverThumbnail(new Blob([new Uint8Array(detail)]), 88);
  const {width, height} = await sharp(result).metadata();
  assert.deepEqual([width,height], [44,88]);
});

test("cover source validation requires evidence appropriate to the selected source", () => {
  assert.equal(parseCoverProvenance({kind:"organizer", source:"Organizer", credit:"", permission:" "}), null);
  assert.equal(parseCoverProvenance({kind:"authorized", source:"Original listing", credit:"", permission:"License"}), null);
  const original = parseCoverProvenance({kind:"original",source:"Discard",credit:" Creator ",permission:"Discard"});
  assert.deepEqual(original, {kind:"original",source:"",credit:"Creator",permission:""});
  const organizer = parseCoverProvenance({kind:"organizer",source:"Organizer",credit:"",permission:"Written permission"});
  assert.ok(organizer);
  const note = JSON.stringify({format:1, ...organizer, submitter:"Test organizer",attested:true});
  assert.deepEqual(readCoverReviewNote(note), {provenance:organizer,submitter:"Test organizer",attested:true});
  assert.equal(readCoverReviewNote("Older unstructured note"), null);
});
