// When Claude's API turns a request down as badly formed (HTTP 400), the
// call is tried once more without the "effort" setting, so the API uses its
// own default. Since 19 Nov every quick call (the ones set to "low" effort:
// understanding a typed message, open replies, some meal ideas) failed this
// way, so Pronto answered "Sorry, I didn't quite get that" to everything
// typed (fix run 1 Dec, reports a5f11244 and ed3a0b3a).

// Only a badly formed request is worth retrying this way; a refused key,
// no credit or a server problem is not.
export function retryWithoutEffort(e: unknown, params: { output_config?: { effort?: string } }): boolean {
  const status = (e as { status?: number })?.status;
  return status === 400 && !!params.output_config?.effort;
}

// The same request, with "effort" left out (the answer format stays).
export function withoutEffort<P extends { output_config?: Record<string, unknown> }>(params: P): P {
  const { effort: _drop, ...rest } = params.output_config ?? {};
  return { ...params, output_config: rest };
}

// What the API said went wrong, for the function logs: its error type and
// message only, never the request (which may hold a person's words).
export function apiErrorLine(e: unknown): string {
  const err = e as { status?: number; error?: { error?: { type?: string; message?: string } } };
  const type = err?.error?.error?.type ?? "";
  const msg = (err?.error?.error?.message ?? "").slice(0, 200);
  return `${err?.status ?? "?"} ${type} ${msg}`.trim();
}
