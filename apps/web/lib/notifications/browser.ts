"use client";

import { localStore } from "../storage";
import { DEVICE_STORE } from "./device";

export interface StoredDevice {
  id: string;
  secret: string | null;
  /**
   * The account the device was made for, by id; null for a guest's. Signed out, or signed in as
   * another account, this browser forgets it.
   */
  account: string | null;
}

/** Whether this browser can take notifications from a page: a service worker and Push. */
export const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

/** What this browser lacks for notifications here, in one sentence; null when it lacks nothing. */
export function pushMissing(): string | null {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext) return "Notifications need the site on a secure (https) address.";
  if (!("serviceWorker" in navigator))
    return "This window has no service workers, as a private window does, so it cannot take notifications.";
  if (!("PushManager" in window) || !("Notification" in window))
    return "This browser does not offer notifications to websites.";
  return null;
}

/** An iPhone or iPad in Safari's tab, where Push needs the site added to the Home Screen first. */
export const needsHomeScreen = () =>
  typeof window !== "undefined" &&
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  !window.matchMedia("(display-mode: standalone)").matches;

/** A coarse name for this browser: "Safari on Mac", "Chrome on Windows". No version, no more. */
function browserLabel(agent: string): string {
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\//.test(agent)
      ? "Firefox"
      : /Chrome\//.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : "Browser";
  const system = /iPhone/.test(agent)
    ? "iPhone"
    : /iPad/.test(agent)
      ? "iPad"
      : /Android/.test(agent)
        ? "Android"
        : /Mac OS X/.test(agent)
          ? "Mac"
          : /Windows/.test(agent)
            ? "Windows"
            : /Linux/.test(agent)
              ? "Linux"
              : null;
  return system ? `${browser} on ${system}` : browser;
}

export function storedDevice(): StoredDevice | null {
  return localStore.readJson(DEVICE_STORE, (data) => {
    const value = data as StoredDevice | null;
    return value && typeof value.id === "string" ? value : null;
  });
}

export function storeDevice(device: StoredDevice | null) {
  /* Without storage the device still works; a guest just cannot manage it from here later. */
  if (device) localStore.writeJson(DEVICE_STORE, device);
  else localStore.remove(DEVICE_STORE);
}

const applicationServerKey = (key: string) => {
  const plain = key.replaceAll("-", "+").replaceAll("_", "/");
  const padded = plain + "=".repeat((4 - (plain.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

/** This browser's subscription, made if there is none: asks for permission when it must. */
export async function subscribe(publicKey: string): Promise<PushSubscription | "denied"> {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const ready = await navigator.serviceWorker.ready;
  return (
    (await ready.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey(publicKey),
    }))
  );
}

/** The subscription this browser already holds, without asking for anything. */
export async function existingSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported() || Notification.permission !== "granted") return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** What a registration sends of this browser, beyond its subscription. */
export const browserDetails = () => ({
  label: browserLabel(navigator.userAgent),
  locale: navigator.language,
  hour12:
    new Intl.DateTimeFormat(navigator.language, { hour: "numeric" }).resolvedOptions().hour12 ??
    true,
});
