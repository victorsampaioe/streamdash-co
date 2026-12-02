import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const SCRIPT_ID = "cf-turnstile-script";
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");
    const timer = window.setTimeout(() => fail(), 15000);
    function cleanup() {
      window.clearTimeout(timer);
      script.removeEventListener("load", loaded);
      script.removeEventListener("error", fail);
    }
    function fail() {
      cleanup();
      script.remove();
      reject(new Error("turnstile load error"));
    }
    function loaded() {
      cleanup();
      if (window.turnstile) resolve();
      else fail();
    }
    script.addEventListener("load", loaded, {once:true});
    script.addEventListener("error", fail, {once:true});
    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch(error => { scriptPromise = null; throw error; });
  return scriptPromise;
}

interface Props {
  siteKey: string;
  onToken: (token: string | null) => void;
}

export function TurnstileWidget({ siteKey, onToken }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const cb = useRef(onToken);
  cb.current = onToken;

  useEffect(() => {
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          theme: "dark",
          appearance: "always",
          "refresh-expired": "auto",
          retry: "auto",
          callback: (token: string) => { if (!cancelled) cb.current(token); },
          "expired-callback": () => { if (!cancelled) cb.current(null); },
          "error-callback": () => { if (!cancelled) cb.current(null); },
        });
      })
      .catch(() => { if (!cancelled) cb.current(null); });

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch { /* ignore */ }
        widgetId.current = null;
      }
    };
  }, [siteKey]);

  return <div ref={ref} className="flex justify-center empty:hidden" aria-live="polite" />;
}

export function resetTurnstile() {
  try {
    window.turnstile?.reset();
  } catch { /* ignore */ }
}
