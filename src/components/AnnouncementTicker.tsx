import { Megaphone, ChevronDown, ChevronUp } from "lucide-react";

interface Props {
  message: string;
  expanded?: boolean;
  onClick?: () => void;
}

// Roughly 35px per second so the text stays readable; scales with message length.
const APPROX_CHAR_WIDTH_PX = 8;
const ITEM_PADDING_PX = 48;
const SCROLL_SPEED_PX_PER_SECOND = 35;
const MIN_DURATION_SECONDS = 30;

export default function AnnouncementTicker({ message, expanded, onClick }: Props) {
  const item = (
    <span className="flex shrink-0 items-center gap-3 px-6 text-sm font-semibold text-foreground">
      <Megaphone className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
      {message}
    </span>
  );

  const duration = Math.max(
    MIN_DURATION_SECONDS,
    ((message.length * APPROX_CHAR_WIDTH_PX + ITEM_PADDING_PX) * 2) / SCROLL_SPEED_PX_PER_SECOND,
  );

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-label={`Announcement: ${message}`}
      className="flex w-full items-center overflow-hidden rounded-lg border border-cyan-500/30 bg-background py-3 text-left shadow-lg transition-colors hover:bg-cyan-500/10"
    >
      <div className="min-w-0 flex-1 overflow-hidden" aria-hidden="true">
        <div className="ticker-track" style={{ animationDuration: `${duration}s` }}>
          {item}
          {item}
          {item}
          {item}
        </div>
      </div>
      {onClick && (
        <span className="shrink-0 px-3 text-muted-foreground">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      )}
    </button>
  );
}
