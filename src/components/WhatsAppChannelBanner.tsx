import { useState } from "react";
import { X } from "lucide-react";
import { JUSTBUY_CHANNEL_URL, WhatsAppGlyph } from "@/components/WhatsAppChannelCard";

const DISMISS_KEY = "jb_wa_channel_banner_dismissed";
const JOINED_KEY = "jb_whatsapp_channel_joined";

const read = (key: string) => {
  try { return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key); } catch { return null; }
};

/** Slim promo bar for the main JustBuy WhatsApp channel. Only mounted on the home, packages, user dashboard and agent dashboard pages. */
export default function WhatsAppChannelBanner({ className = "" }: { className?: string }) {
  const [hidden, setHidden] = useState(() => read(DISMISS_KEY) === "1" || read(JOINED_KEY) === "true");
  if (hidden) return null;

  const dismiss = () => {
    setHidden(true);
    try { window.sessionStorage.setItem(DISMISS_KEY, "1"); } catch { /* storage unavailable */ }
  };

  return (
    <div className={`relative z-30 bg-gradient-to-r from-green-700 to-green-500 px-3 py-2.5 text-white ${className}`}>
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <WhatsAppGlyph className="h-7 w-7 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight">Join the JustBuy WhatsApp Channel</p>
          <p className="text-xs leading-snug text-white/90">Package updates, network notices, promos and giveaways.</p>
        </div>
        <a
          href={JUSTBUY_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-bold text-green-700 hover:bg-white/90"
        >
          Join channel
        </a>
        <button type="button" onClick={dismiss} aria-label="Dismiss WhatsApp channel banner" className="-mr-1 shrink-0 rounded-full p-1.5 text-white/90 hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
