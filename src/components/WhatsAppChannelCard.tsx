import { ExternalLink } from "lucide-react";

export const JUSTBUY_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb7ogJx9MF91sU2npr10";

export const WhatsAppGlyph = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M3 21l1.65-4.9A9 9 0 1 1 8 19.4L3 21z" />
    <path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1.2-1.4c.2-.3.1-.6-.2-.8l-1.6-.8c-.3-.1-.5 0-.7.2l-.5.6c-1.2-.5-2.2-1.5-2.7-2.7l.6-.5c.2-.2.3-.4.2-.7l-.8-1.6c-.2-.3-.5-.4-.8-.2L9 8.5z" />
  </svg>
);

/** Compact "Join Our WhatsApp Channel" card shown inside the buy dialogs of the user and agent dashboards. */
export default function WhatsAppChannelCard({ buttonLabel = "Join Now" }: { buttonLabel?: string }) {
  return (
    <div className="flex w-full items-center gap-2 rounded-xl border-2 border-green-500/80 bg-green-500/10 px-2.5 py-2.5">
      <WhatsAppGlyph className="h-9 w-9 shrink-0 text-green-500" />
      <div className="min-w-0 flex-1 self-stretch border-l border-green-500/40 pl-2">
        <p className="text-[13px] font-bold leading-tight text-foreground">Join Our WhatsApp Channel</p>
        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">Get package updates, network notices, new promos and more.</p>
      </div>
      <a
        href={JUSTBUY_CHANNEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-green-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-green-600"
      >
        {buttonLabel}
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </a>
    </div>
  );
}
