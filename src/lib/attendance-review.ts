export function verifiedMinutes(raw: string, volunteer: boolean, maximum: number) {
  if (!volunteer) return 0;
  if (!raw.trim()) throw Error("Enter the volunteer minutes being verified.");
  const minutes = Number(raw);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > maximum)
    throw Error(`Enter a whole number of minutes between 0 and ${maximum}.`);
  return minutes;
}
