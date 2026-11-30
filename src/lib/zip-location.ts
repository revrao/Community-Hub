import records from "../data/us-zip-locations.json" with { type: "json" };

export function lookupZipLocation(zip: string) {
  if (!/^[0-9]{5}$/.test(zip)) return { error: "Enter a five-digit US ZIP code." };
  const match = (records as Record<string, (string | number)[] | undefined>)[zip];
  if (!match) return { error: "That ZIP code is not in our location data. Check the code or select a pin manually." };
  const [city, state, latitude, longitude] = match;
  if (typeof city !== "string" || typeof state !== "string" || typeof latitude !== "number" || typeof longitude !== "number") {
    return { error: "Coordinates are unavailable for this ZIP code. Select a pin manually." };
  }
  const area = [city, state].filter(Boolean).join(", ");
  return {
    location: { zip, address: area ? `${area} · ZIP ${zip}` : `ZIP ${zip}`, latitude, longitude },
  };
}
