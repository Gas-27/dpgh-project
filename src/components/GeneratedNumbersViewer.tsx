import { useEffect, useState } from "react";
import { EyeOff, Send } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  numbers: string[];
  label: string;
  onUse?: (numbers: string[]) => void;
};

/**
 * Shows generated numbers so they can be looked at and used in a campaign, but not copied.
 * Each number is drawn by CSS from a data attribute, so there is no text to select or copy,
 * and the list blurs whenever the window loses focus. This discourages copying and screenshots;
 * a browser cannot fully block a phone camera or OS-level screen capture.
 */
export default function GeneratedNumbersViewer({ numbers, label, onUse }: Props) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const hide = () => setHidden(true);
    const show = () => setHidden(document.hidden);
    const onVisibility = () => setHidden(document.hidden);
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const block = (event: { preventDefault: () => void }) => event.preventDefault();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{label}</p>
        {onUse && (
          <Button type="button" size="sm" onClick={() => onUse(numbers)}>
            <Send className="mr-2 h-4 w-4" aria-hidden="true" />
            Use these {numbers.length} numbers in my SMS
          </Button>
        )}
      </div>
      <div
        className="relative max-h-48 select-none overflow-y-auto rounded-md border bg-background p-2 print:hidden"
        onCopy={block}
        onCut={block}
        onContextMenu={block}
        onDragStart={block}
        role="list"
        aria-label={`${numbers.length} generated numbers. Copying is disabled; use the button to add them to your SMS.`}
      >
        <div className={`grid grid-cols-2 gap-1 text-xs tabular-nums transition-[filter] sm:grid-cols-3 ${hidden ? "blur-md" : ""}`}>
          {numbers.map((number) => (
            <span
              key={number}
              role="listitem"
              data-n={number}
              className="pointer-events-none rounded bg-muted px-2 py-1 before:content-[attr(data-n)]"
            />
          ))}
        </div>
        {hidden && (
          <p className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-medium text-foreground">
            <EyeOff className="h-4 w-4" aria-hidden="true" />
            Hidden while this window is not in focus
          </p>
        )}
      </div>
    </div>
  );
}
