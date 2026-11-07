"use client";
import { useState } from "react";
import { categoryForType } from "@/lib/categories";
import { categoryImages, eventImageSource, unavailableEventImage } from "@/lib/event-images";
import type { Event } from "@/lib/data";
// Keep an img as the direct child so the existing card/hero crop and dimensions stay intact.
export function EventPhoto({ event, decorative = false }: { event: Pick<Event, "image" | "type" | "title">; decorative?: boolean }) {
  const fallback = categoryImages[categoryForType(event.type).type];
  const preferred = eventImageSource(event.image, event.type);
  const [failed, setFailed] = useState<string[]>([]);
  const src = [preferred, fallback.src, unavailableEventImage].find(value => !failed.includes(value)) ?? unavailableEventImage;
  return <img src={src} width={1440} height={960} loading="lazy" decoding="async"
    alt={decorative ? "" : src === unavailableEventImage ? "Event photograph unavailable" : src === fallback.src ? fallback.alt : event.title}
    onError={() => setFailed(previous => previous.includes(src) ? previous : [...previous, src])} />;
}
