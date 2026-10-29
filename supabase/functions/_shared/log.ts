// Error logging that never prints secrets or message text: only where it
// happened, the kind of error, and for API errors the HTTP status and the
// provider's error type (for example "invalid_request_error").
export function logError(where: string, e: unknown) {
  const err = e as { constructor?: { name?: string }; status?: unknown; code?: unknown; error?: any };
  const kind = err?.constructor?.name ?? typeof e;
  const status = typeof err?.status === "number" ? ` ${err.status}` : "";
  const code = err?.code ? ` (${err.code})` : "";
  const apiType = typeof err?.error?.error?.type === "string" ? ` ${err.error.error.type}` : "";
  // Our own errors (for example "Telegram sendMessage: failed with status 400") are written to be safe to log.
  const own = e instanceof Error && /^(Telegram |ENCRYPTION_KEY|Unknown encryption|Could not create)/.test(e.message)
    ? `: ${e.message}`
    : "";
  console.error(`[${where}] ${kind}${status}${apiType}${code}${own}`);
}
