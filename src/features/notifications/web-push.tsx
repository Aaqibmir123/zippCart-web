"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/auth-provider";
import { apiRequest } from "../../lib/api/client";
import { assertCurrentSession, getSessionScope } from "../../lib/auth/session-scope";
import { withBrowserLock } from "../../lib/auth/browser-lock";
import { browserLifecycle } from "../../lib/browser-lifecycle";
import { isApiError } from "../../lib/api/api-error";

type Status = "unsupported" | "pending" | "unconfigured" | "prompt" | "denied" | "enabled" | "error";
const Context = createContext<{ status: Status; enable: () => Promise<void> }>({ status: "unsupported", enable: async () => {} });
const workerPath = "/notifications-sw.js";

export function browserPushSupported() {
  return typeof window !== "undefined" && window.isSecureContext && "Notification" in window
    && "serviceWorker" in navigator && "PushManager" in window;
}

export function pushApplicationKey(key: string) {
  const decoded = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

export function WebPushProvider({ children }: PropsWithChildren) {
  const { user, session } = useAuth();
  const eligible = !!user && !user.reviewer && user.authMethod === "password"
    && !!user.roles?.some(role => role === "admin" || role === "seller");
  const config = useQuery({ queryKey: ["browser-push-config", user?.id],
    queryFn: ({ signal }) => apiRequest<{ available: boolean; publicKey: string | null }>("/notifications/devices", { signal }),
    enabled: eligible && browserPushSupported(), staleTime: 300_000 });
  const [status, setStatus] = useState<Status>("unsupported");
  const action = useRef<(ask: boolean) => Promise<void>>(async () => {});
  const enable = useCallback(() => action.current(true), []);
  useEffect(() => {
    if (!eligible || !session || !browserPushSupported()) { setStatus("unsupported"); return; }
    if (config.isPending) { setStatus("pending"); return; }
    if (config.isError) { setStatus("error"); action.current = async () => { await config.refetch(); }; return; }
    const publicKey = config.data?.publicKey;
    if (!config.data?.available || !publicKey) { setStatus("unconfigured"); return; }
    let active = true, busy = false, lastRegisteredAt = -Infinity, retries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function register(ask: boolean) {
      if (!active || busy || session!.signal.aborted) return;
      busy = true;
      clearTimeout(timer);
      try {
        // Request permission only from the user's explicit button press.
        const permission = ask && Notification.permission === "default"
          ? await Notification.requestPermission() : Notification.permission;
        if (!active) return;
        if (permission !== "granted") { setStatus(permission === "denied" ? "denied" : "prompt"); return; }
        setStatus("pending");
        await withBrowserLock("push-subscription", async () => {
          assertCurrentSession(session);
          let registration = await navigator.serviceWorker.getRegistration("/");
          if (registration?.active && new URL(registration.active.scriptURL).pathname !== workerPath)
            throw new Error("An incompatible site worker is active.");
          registration ??= await navigator.serviceWorker.register(workerPath, { scope: "/", updateViaCache: "none" });
          let readyTimeout: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
              readyTimeout = setTimeout(() => reject(new Error("Worker activation timed out.")), 10_000);
            })]);
          } finally { clearTimeout(readyTimeout); }
          assertCurrentSession(session);
          const subscription = await registration.pushManager.getSubscription()
            ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushApplicationKey(publicKey!) });
          const record = subscription.toJSON();
          await apiRequest("/notifications/devices", { method: "POST", signal: session!.signal,
            body: { platform: "web", subscription: { endpoint: record.endpoint, keys: record.keys } } });
          assertCurrentSession(session);
          lastRegisteredAt = Date.now(); retries = 0;
        });
        if (active) setStatus("enabled");
      } catch (error) {
        if (active && !session!.signal.aborted) {
          setStatus("error");
          const delays = [5000, 15000, 60000];
          const status = isApiError(error) ? error.status : undefined;
          if ((!status || status === 429 || status >= 500) && retries < delays.length) {
            const retryAfter = isApiError(error) ? (error.retryAfterSeconds ?? 0) * 1000 : 0;
            timer = setTimeout(() => { void register(false); }, Math.max(delays[retries++], retryAfter));
          }
        }
      } finally { busy = false; }
    }
    action.current = register;
    void register(false);
    const foreground = browserLifecycle.addEventListener("change", state => {
      if (state === "active" && Date.now() - lastRegisteredAt >= 300_000) void register(false);
    });
    const sessionEnded = () => {
      active = false; clearTimeout(timer);
      // The server revokes the device session too. Do not unsubscribe a new
      // account's subscription if account switching raced this cleanup.
      void withBrowserLock("push-subscription", async () => {
        if (getSessionScope().userId) return;
        const registration = await navigator.serviceWorker.getRegistration("/");
        if (!registration?.active || new URL(registration.active.scriptURL).pathname !== workerPath) return;
        (await registration.getNotifications()).forEach(notification => notification.close());
        await (await registration.pushManager.getSubscription())?.unsubscribe();
      }).catch(() => {});
    };
    session.signal.addEventListener("abort", sessionEnded, { once: true });
    return () => {
      active = false; clearTimeout(timer); action.current = async () => {};
      session.signal.removeEventListener("abort", sessionEnded); foreground.remove();
    };
  }, [eligible, session, config.isPending, config.isError, config.data?.available, config.data?.publicKey, config.refetch]);
  return <Context.Provider value={{ status, enable }}>{children}</Context.Provider>;
}

export const useWebPush = () => useContext(Context);
