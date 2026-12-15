import sharp, { type Sharp } from "sharp";
import { coverThumbnailSizes, coverTypes, maxCoverBytes } from "./event-covers.ts";

function thumbnail(image: Sharp, size: number) {
  return image.rotate().resize(size, size, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 }).toBuffer();
}

export function resizeLegacyCoverThumbnail(detail: Blob, size: number) {
  return detail.arrayBuffer().then(bytes => thumbnail(sharp(Buffer.from(bytes)), size));
}

export async function normalizeEventCover(input: Uint8Array, mime: string): Promise<Record<string, Buffer>> {
  if (!input.length || input.length > maxCoverBytes || !coverTypes.includes(mime)) {
    throw new Error("Choose a JPG, PNG, or WebP image up to 4 MB.");
  }
  try {
    const image = sharp(input, { failOn: "warning", limitInputPixels: 16_777_216 });
    const metadata = await image.metadata();
    const actualMime = metadata.format === "jpeg" ? "image/jpeg" : `image/${metadata.format}`;
    if (actualMime !== mime || (metadata.pages ?? 1) !== 1) throw new Error();
    const detail = await image.clone().rotate().resize({
      width: 1440, height: 960, fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 82 }).toBuffer();
    const thumbnails = await Promise.all(Object.entries(coverThumbnailSizes).map(async ([variant, size]) =>
      [variant, await thumbnail(image.clone(), size)] as const,
    ));
    return { detail, ...Object.fromEntries(thumbnails) };
  } catch {
    throw new Error("Choose a valid, static JPG, PNG, or WebP image up to 16 megapixels.");
  }
}
