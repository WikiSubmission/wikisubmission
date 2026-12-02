"use client";

import { useCallback, useEffect, useState } from "react";
import { NOT_TURNED_ON } from "../../content/errors";
import { registerBrowser, removeDevice } from "./actions";
import {
  browserDetails,
  existingSubscription,
  needsHomeScreen,
  pushMissing,
  pushSupported,
  type StoredDevice,
  storeDevice,
  storedDevice,
  subscribe,
} from "./browser";

/** The site's public Web Push key; without it no browser is offered notifications. */
const PUBLIC_KEY = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY ?? "";

export type BrowserState =
  /** Not known until the page is in the browser. */
  | "reading"
  /** The site has no Web Push key yet, so no browser is offered them. */
  | "unconfigured"
  /** This browser cannot take them here (no Push, or an iPhone's Safari tab). */
  | "unsupported"
  | "home-screen"
  /** The person said no to the browser's question; only its settings can undo that. */
  | "blocked"
  | "off"
  | "on";

/**
 * This browser as a device: whether it can take notifications, whether it does, and the way to
 * turn them on and off. A browser that already has a subscription reports itself again on each
 * visit, so its device is current (seen, its clock and language, a rotated subscription). An
 * account's browser that has since signed out drops its subscription rather than becoming a guest,
 * and one held for another account is dropped rather than reported as the new account's.
 */
export function useThisBrowser(signedIn: boolean) {
  const [state, setState] = useState<BrowserState>("reading");
  const [device, setDevice] = useState<StoredDevice | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  /** Why this browser cannot take them, when it cannot. */
  const [missing, setMissing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const report = useCallback(async (subscription: PushSubscription) => {
    const held = storedDevice();
    const json = subscription.toJSON();
    const answer = await registerBrowser({
      endpoint: json.endpoint,
      keys: json.keys,
      ...browserDetails(),
      id: held?.id,
      secret: held?.secret ?? undefined,
      account: held?.account ?? null,
    });
    if ("foreign" in answer) {
      // Another account's device, left when its removal at sign-out did not land: removed by
      // its secret where it still stands, and forgotten with its subscription, so the account
      // now signed in starts from off rather than taking it over.
      if (held) await removeDevice(held.id, held.secret ?? undefined);
      storeDevice(null);
      setDevice(null);
      await subscription.unsubscribe();
      return NOT_TURNED_ON;
    }
    if (!answer.data) return answer.error ?? NOT_TURNED_ON;
    const next = {
      id: answer.data.id,
      secret: answer.data.secret ?? held?.secret ?? null,
      account: answer.data.account,
    };
    storeDevice(next);
    setDevice(next);
    return null;
  }, []);

  useEffect(() => {
    if (!PUBLIC_KEY) return setState("unconfigured");
    if (!pushSupported()) {
      setMissing(pushMissing());
      return setState(needsHomeScreen() ? "home-screen" : "unsupported");
    }
    // The person took the permission back: the device it was is forgotten, not left to wait.
    if (Notification.permission === "denied") {
      const held = storedDevice();
      if (held) {
        void removeDevice(held.id, held.secret ?? undefined).then((failed) => {
          if (failed) return;
          storeDevice(null);
          setDevice(null);
        });
      }
      return setState("blocked");
    }
    void existingSubscription().then(async (subscription) => {
      const held = storedDevice();
      // An account's browser signed out: its device is forgotten at sign-out, and again here
      // when that did not land. A removal that fails leaves the handle, to be tried next visit.
      if (held?.account && !signedIn) {
        const failed = await removeDevice(held.id, held.secret ?? undefined);
        if (!failed) {
          storeDevice(null);
          await subscription?.unsubscribe();
        }
        return setState("off");
      }
      // The subscription is gone (cleared in the browser): so is the device that rested on it.
      if (!subscription && held) {
        if (!(await removeDevice(held.id, held.secret ?? undefined))) storeDevice(null);
        return setState("off");
      }
      if (!subscription || !held) return setState("off");
      setState((await report(subscription)) ? "off" : "on");
    });
  }, [report, signedIn]);

  const turnOn = async () => {
    setBusy(true);
    setWhy(null);
    try {
      const subscription = await subscribe(PUBLIC_KEY);
      if (subscription === "denied") {
        setState("blocked");
        return;
      }
      const failed = await report(subscription);
      if (failed) setWhy(failed);
      else setState("on");
    } catch {
      setWhy(NOT_TURNED_ON);
    } finally {
      setBusy(false);
    }
  };

  /** Forgets this browser's device and drops its subscription; says why when it could not. */
  const turnOff = async (): Promise<string | null> => {
    const held = device ?? storedDevice();
    setBusy(true);
    setWhy(null);
    try {
      if (held) {
        const failed = await removeDevice(held.id, held.secret ?? undefined);
        if (failed) {
          setWhy(failed);
          return failed;
        }
      }
      await (await existingSubscription())?.unsubscribe();
      storeDevice(null);
      setDevice(null);
      setState("off");
      return null;
    } finally {
      setBusy(false);
    }
  };

  return { state, device, why, missing, busy, turnOn, turnOff };
}
