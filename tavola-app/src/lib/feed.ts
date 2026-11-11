// Pronto's messages, shared by Today and Ask: one list, kept in memory while the app is open.
import { useCallback, useEffect, useState } from "react";
import { Button, call, FeedItem } from "./api";

let shared: FeedItem[] = [];
let status = "";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function merge(items: FeedItem[]) {
  const byId = new Map(shared.map((m) => [m.id, m]));
  for (const m of items) byId.set(m.id, m);
  shared = [...byId.values()].sort((a, b) => a.id - b.id);
  emit();
}

export function useFeed() {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  const run = useCallback(async (label: string, fn: () => Promise<{ feed?: FeedItem[] }>) => {
    setBusy(label);
    setError("");
    try {
      const out = await fn();
      if (out.feed) merge(out.feed);
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong. Try again.");
      throw e;
    } finally {
      setBusy("");
    }
  }, []);

  return {
    items: shared,
    status,
    busy,
    error,
    refresh: () => run("Checking for news…", async () => {
      const out = await call<{ status: string; feed: FeedItem[]; push_key: string | null }>("me");
      status = out.status;
      pushKey = out.push_key;
      return out;
    }),
    say: (text: string) => run("Pronto is thinking…", () => call("say", { text })),
    tap: (item: FeedItem, b: Button) => run("Pronto is thinking…", () => call("tap", { id: item.id, data: b.data })),
    upload: (media_type: string, base64: string) => run("Reading your receipt… this takes about a minute.", () => call("upload", { media_type, base64 })),
  };
}

export let pushKey: string | null = null;
