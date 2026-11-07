import { categoryForType, type EventType } from "./categories.ts";
import { imageRegistry, isDisplayApproved } from "./image-registry.ts";
// Only reviewed registry entries may supply defaults. Unverified photos use geometric placeholders.
export const categoryImages = Object.fromEntries(
 ["volunteer", "event", "networking", "education", "sports", "arts", "wellness"].map(type => {
 const record = imageRegistry.find(r => r.usage === type && isDisplayApproved(r));
 if (!record) throw Error(`Missing approved category image: ${type}`);
 return [type, { src: record.filename, alt: record.kind === "graphic" ? `${categoryForType(type).label} category illustration; photograph pending provenance review` : `Representative photograph: ${categoryForType(type).label}` }];
 })
) as Record<EventType, { src: string; alt: string }>;
export const unavailableEventImage = "/images/categories/unavailable.svg";
export function eventImageSource(image: string | null | undefined, type: string) {
 const value = image?.trim();
 // Stock and event-specific assets need an exact approved registry entry; never trust a URL alone.
 if (value && imageRegistry.some(r => r.filename === value && isDisplayApproved(r))) return value;
 return categoryImages[categoryForType(type).type].src;
}
