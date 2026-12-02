// The site's service worker, for notifications alone: it shows what the notify worker pushes and
// opens its link when it is pressed. A call to action's words are its button where the browser
// shows one (Chrome, Edge, Firefox); a button or the notification itself opens the same link. It
// caches nothing and serves no page; the site works as it did without it
// (docs/Features/notifications.md).

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { title: "WikiSubmission", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "WikiSubmission", {
      body: message.body || "",
      // A later notification of the same delivery replaces this one rather than stacking.
      tag: message.key || undefined,
      // The app's icon, opaque: a transparent mark sits on a white tile in some notifications.
      icon: "/apple-touch-icon.png",
      actions: message.action && message.path ? [{ action: "open", title: message.action }] : [],
      data: { path: message.path || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.path || "/", self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      // A link on the site opens in a window of it; one elsewhere opens a window of its own.
      if (target.origin !== self.location.origin) return self.clients.openWindow(target.href);
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) return open.navigate(target.href).then((w) => (w ?? open).focus());
      return self.clients.openWindow(target.href);
    }),
  );
});
