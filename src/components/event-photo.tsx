"use client";
import { useState } from "react";
import { categoryForType } from "@/lib/categories";
import { categoryImages, eventImageSource, unavailableEventImage } from "@/lib/event-images";
import type { Event } from "@/lib/data";
import thumbnails from "@/lib/event-thumbnails.json";
const variantsBySource: Record<string, { variants: { filename: string; density: number }[] } | undefined> = thumbnails;
// Keep an img as the direct child so the existing card/hero crop and dimensions stay intact.
export function EventPhoto({ event, decorative = false, thumbnail = false }: { event: Pick<Event, "image" | "type" | "title">; decorative?: boolean; thumbnail?: boolean }) {
  const fallback = categoryImages[categoryForType(event.type).type];
  const preferred = eventImageSource(event.image, event.type);
  const [failed, setFailed] = useState<string[]>([]);
  const [failedVariants, setFailedVariants] = useState<string[]>([]);
  const src = [preferred, fallback.src, unavailableEventImage].find(value => !failed.includes(value)) ?? unavailableEventImage;
  const variants = thumbnail && !failedVariants.includes(src) ? variantsBySource[src]?.variants : undefined;
  return <img src={variants?.[0]?.filename ?? src}
    srcSet={variants?.map(({ filename, density }) => `${filename} ${density}x`).join(", ")}
    width={1440} height={960} loading="lazy" decoding="async"
    alt={decorative ? "" : src === unavailableEventImage ? "Event photograph unavailable" : src === fallback.src ? fallback.alt : event.title}
    onError={() => {
      if (variants) setFailedVariants(previous => previous.includes(src) ? previous : [...previous, src]);
      else setFailed(previous => previous.includes(src) ? previous : [...previous, src]);
    }} />;
}
