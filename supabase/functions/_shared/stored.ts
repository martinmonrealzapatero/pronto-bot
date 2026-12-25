// JSON as the code expects it. Until 25 December some answers were saved as text inside the
// JSON ("{\"cuisines\":…}"), so both shapes are read.
export function stored(v: any): any {
  if (typeof v !== "string") return v ?? null;
  try { return JSON.parse(v); } catch { return null; }
}
