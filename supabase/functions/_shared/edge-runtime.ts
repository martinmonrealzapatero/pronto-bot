// Supabase's type file declares EdgeRuntime but not waitUntil, which keeps
// background work running after the response is sent. This adds it for the
// type check only; it changes nothing at runtime.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare global {
  namespace EdgeRuntime {
    function waitUntil(promise: Promise<unknown>): void;
  }
}

export {};
