import { ExternalLink } from "lucide-react";

export const JUSTBUY_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb7ogJx9MF91sU2npr10";

export const WhatsAppGlyph = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M3 21l1.65-4.9A9 9 0 1 1 8 19.4L3 21z" />
    <path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1.2-1.4c.2-.3.1-.6-.2-.8l-1.6-.8c-.3-.1-.5 0-.7.2l-.5.6c-1.2-.5-2.2-1.5-2.7-2.7l.6-.5c.2-.2.3-.4.2-.7l-.8-1.6c-.2-.3-.5-.4-.8-.2L9 8.5z" />
  </svg>
);

/** Compact "Join Our WhatsApp Channel" card shown inside the buy dialogs of the user and agent dashboards. */
export default function WhatsAppChannelCard({ buttonLabel = "Join Channel" }: { buttonLabel?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-green-500/70 bg-green-500/10 p-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-500 text-white">
        <WhatsAppGlyph className="h-6 w-6" />
      </div>
      <div className="min-w-0 flex-1 border-l border-green-500/40 pl-3">
        <p className="text-sm font-bold leading-tight text-foreground">Join Our WhatsApp Channel</p>
        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">Get package updates, network notices, promos and more.</p>
      </div>
      <a
        href={JUSTBUY_CHANNEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-green-500 px-3 py-2 text-xs font-bold text-white hover:bg-green-600"
      >
        {buttonLabel}
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}
