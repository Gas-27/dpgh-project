import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import {
  X,
  Share,
  MoreVertical,
  Menu,
  PlusSquare,
  Download,
  ExternalLink,
  CheckCircle2,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { detectInstallEnvironment, resolvePWAIdentity, type InstallEnvironment } from "@/lib/pwaIdentity";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallStep {
  icon: LucideIcon;
  title: ReactNode;
  hint?: string;
}

const SESSION_DISMISS_KEY = "pwa-banner-dismissed";

const isStandaloneMode = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: fullscreen)").matches ||
  window.matchMedia("(display-mode: minimal-ui)").matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

function getInstallGuide(env: InstallEnvironment, appName: string): { heading: string; steps: InstallStep[] } {
  const { platform, browser } = env;

  if (browser === "in-app") {
    return {
      heading: "Open in your browser first",
      steps: [
        {
          icon: MoreVertical,
          title: "Tap the menu (three dots or share icon) in the corner of this in-app browser",
        },
        {
          icon: ExternalLink,
          title: platform === "ios" ? "Choose \"Open in Safari\"" : "Choose \"Open in Chrome\" or \"Open in browser\"",
          hint: "Add to Home Screen only works from a full browser.",
        },
        { icon: Download, title: "Tap Install again once the page reopens" },
      ],
    };
  }

  if (platform === "ios") {
    if (browser === "safari") {
      return {
        heading: "Add to Home Screen on iPhone",
        steps: [
          { icon: Share, title: <>Tap the <strong>Share</strong> button at the bottom of Safari</>, hint: "The square with an arrow pointing up." },
          { icon: PlusSquare, title: <>Scroll down and tap <strong>Add to Home Screen</strong></> },
          { icon: CheckCircle2, title: <>Tap <strong>Add</strong> at the top right. {appName} now appears on your home screen</> },
        ],
      };
    }
    return {
      heading: "Add to Home Screen on iPhone",
      steps: [
        {
          icon: Share,
          title: <>Tap the <strong>Share</strong> icon next to the address bar (or the <strong>...</strong> menu, then Share)</>,
        },
        { icon: PlusSquare, title: <>Tap <strong>Add to Home Screen</strong></>, hint: "If you do not see it, open this page in Safari and try again." },
        { icon: CheckCircle2, title: <>Tap <strong>Add</strong>. {appName} now appears on your home screen</> },
      ],
    };
  }

  if (platform === "android") {
    if (browser === "samsung") {
      return {
        heading: "Add to Home Screen on Android",
        steps: [
          { icon: Menu, title: <>Tap the <strong>menu</strong> (three lines) at the bottom right</> },
          { icon: PlusSquare, title: <>Tap <strong>Add page to</strong>, then <strong>Home screen</strong></> },
          { icon: CheckCircle2, title: <>Tap <strong>Add</strong>. {appName} now appears on your home screen</> },
        ],
      };
    }
    if (browser === "firefox") {
      return {
        heading: "Add to Home Screen on Android",
        steps: [
          { icon: MoreVertical, title: <>Tap the <strong>menu</strong> (three dots)</> },
          { icon: PlusSquare, title: <>Tap <strong>Install</strong> (or Add to Home screen)</> },
          { icon: CheckCircle2, title: <>Tap <strong>Add</strong>. {appName} now appears on your home screen</> },
        ],
      };
    }
    return {
      heading: "Install on Android",
      steps: [
        { icon: MoreVertical, title: <>Tap the <strong>menu</strong> (three dots) at the top right of {browser === "edge" ? "Edge" : "your browser"}</> },
        { icon: PlusSquare, title: <>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong></> },
        { icon: CheckCircle2, title: <>Tap <strong>Install</strong>. {appName} now appears on your home screen</> },
      ],
    };
  }

  return {
    heading: "Install on your computer",
    steps: [
      { icon: Download, title: <>Click the <strong>install icon</strong> at the right end of the address bar</>, hint: "Or open the browser menu and choose Install." },
      { icon: PlusSquare, title: <>Click <strong>Install</strong> in the box that appears</> },
      { icon: CheckCircle2, title: <>{appName} opens in its own window and is pinned to your taskbar or dock</> },
    ],
  };
}

export function PWAInstallPrompt() {
  const { pathname } = useLocation();
  const identity = useMemo(
    () => resolvePWAIdentity(pathname, window.location.hostname),
    [pathname],
  );
  const env = useMemo(() => detectInstallEnvironment(), []);
  const guide = useMemo(() => getInstallGuide(env, identity.name), [env, identity.name]);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };
    const mq = window.matchMedia("(display-mode: standalone)");
    const onModeChange = () => setInstalled(isStandaloneMode());

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    mq.addEventListener?.("change", onModeChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      mq.removeEventListener?.("change", onModeChange);
    };
  }, []);

  const visible = !installed && !dismissed;

  // Fixed/sticky headers are shifted below the banner via the CSS in index.css.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!visible || !barRef.current) {
      root.classList.remove("has-pwa-banner");
      root.style.removeProperty("--pwa-banner-h");
      return;
    }
    const el = barRef.current;
    const update = () => root.style.setProperty("--pwa-banner-h", `${el.offsetHeight}px`);
    root.classList.add("has-pwa-banner");
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.classList.remove("has-pwa-banner");
      root.style.removeProperty("--pwa-banner-h");
    };
  }, [visible]);

  const runNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setInstalled(true);
      setShowGuide(false);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
    } catch {
      // storage unavailable; banner returns on next load
    }
  };

  if (!visible) return null;

  return (
    <>
      <div
        ref={barRef}
        data-pwa-banner
        className="sticky top-0 z-[60] border-b border-white/10 bg-[#0d0d10] px-3 py-2.5 text-white shadow-lg"
        style={{ paddingTop: "max(0.625rem, env(safe-area-inset-top))" }}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <img src={identity.icon} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">Download the App Version</p>
            <p className="truncate text-xs text-zinc-400">Faster access &amp; instant 1-tap orders</p>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="shrink-0 rounded-full border border-amber-500/50 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-400 transition-colors hover:bg-amber-500/20"
          >
            Install now
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="-mr-1 shrink-0 rounded-full p-2 text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <Dialog open={showGuide} onOpenChange={setShowGuide}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <div className="mb-2 flex items-center gap-3">
              <img src={identity.icon} alt="" className="h-14 w-14 rounded-2xl object-cover shadow" />
              <div className="text-left">
                <DialogTitle>{guide.heading}</DialogTitle>
                <DialogDescription className="flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Install {identity.name} in a few taps
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {deferredPrompt && (
            <Button onClick={runNativeInstall} className="w-full gap-2">
              <Download className="h-4 w-4" aria-hidden="true" />
              Install {identity.name}
            </Button>
          )}

          <ol className="space-y-3">
            {guide.steps.map((step, index) => {
              const StepIcon = step.icon;
              return (
                <li key={index} className="flex items-start gap-3 rounded-xl border bg-muted/40 p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <StepIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 text-sm leading-relaxed">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Step {index + 1}</p>
                    <p className="text-foreground">{step.title}</p>
                    {step.hint && <p className="mt-0.5 text-xs text-muted-foreground">{step.hint}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
