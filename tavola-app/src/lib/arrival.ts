// Which notification opened the app (sw.js adds ?n=<kind>), read once before the address is
// cleaned (Presence in _layout.tsx). takeArrival gives it to one screen only, so going back
// to the ideas later never asks for new dishes.
let kind: string | null = (() => {
  try { return new URL(location.href).searchParams.get("n"); } catch { return null; }
})();
export function takeArrival(): string | null {
  const k = kind;
  kind = null;
  return k;
}
