// Tavola's notification worker. A notification says what's waiting (Martin,
// 17 Dec); tapping it opens the screen it's about. A newer notification of
// the same kind replaces the older one (tag), and opening the app clears them
// all (the app posts "clear").
self.addEventListener("push", (event) => {
  let data = { title: "Pronto", body: "Something new from Pronto is waiting in the app.", url: "/", tag: "tavola" };
  try { data = { ...data, ...event.data.json() }; } catch (_) { /* keep the default */ }
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: self.registration.scope + "icons/icon-192.png",
    tag: data.tag,
    renotify: true,
    data: { url: data.url, style: data.style, kind: String(data.tag || "").replace(/^tavola-/, "") },
  }));
});

// The screen to open: only a path inside the app.
const target = (url, kind, style) => {
  const path = typeof url === "string" && /^\/[a-z]*$/.test(url) ? url.slice(1) : "";
  // Which kind of notification brought the person back (pilot measurement; the app
  // records it only for people who said yes, then removes it from the address).
  const k = typeof kind === "string" && /^[a-z]{1,10}$/.test(kind) ? `?n=${kind}${typeof style === "string" && /^[a-z0-9]{1,20}$/.test(style) ? `&s=${style}` : ""}` : "";
  return self.registration.scope + path + k;
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const url = target(d.url, d.kind, d.style);
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && "focus" in c) {
          return c.focus().then((w) => (w && "navigate" in w ? w.navigate(url) : w)).catch(() => clients.openWindow(url));
        }
      }
      return clients.openWindow(url);
    }),
  );
});

// The app is open: nothing should stay on the lock screen.
self.addEventListener("message", (event) => {
  if (event.data === "clear") {
    event.waitUntil(self.registration.getNotifications().then((ns) => ns.forEach((n) => n.close())));
  }
});
