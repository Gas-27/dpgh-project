import { Copy, Phone } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { accessMode, telHref, useUssdCodes, type UssdPageKey } from "@/hooks/useUssdCodes";
import { SHOW_USSD } from "@/lib/ussdVisibility";

interface UssdCodesBlockProps {
  pageKey: UssdPageKey;
  accessCode?: string | number | null;
  className?: string;
  /** "inline" renders a single compact line per code (footer style). */
  variant?: "card" | "inline";
}

export function UssdCodesBlock({ pageKey, accessCode, className = "", variant = "card" }: UssdCodesBlockProps) {
  const { codes, dialString } = useUssdCodes(pageKey);
  const { toast } = useToast();

  if (!SHOW_USSD || codes.length === 0) return null;

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text);
    toast({ title: "Copied!", description: `${text} copied to clipboard` });
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {codes.map((c) => {
        const dial = dialString(c, accessCode);
        const accessText = accessCode === null || accessCode === undefined ? "" : String(accessCode).trim();
        const showSeparateAccess = accessMode(c) === "separate" && accessText !== "" && accessText !== "0";
        if (variant === "inline") {
          return (
            <p key={c.id} className="text-sm">
              {c.label ? <span className="text-muted-foreground">{c.label}: </span> : null}
              <a href={telHref(dial)} className="font-mono font-semibold text-primary hover:underline">{dial}</a>
              {showSeparateAccess && <span className="text-muted-foreground"> Access code: <span className="font-mono font-semibold text-foreground">{accessText}</span></span>}
            </p>
          );
        }
        return (
          <div key={c.id} className="rounded-lg border border-border bg-card p-4">
            {c.label && <p className="text-sm font-medium text-foreground">{c.label}</p>}
            <p className="mt-1 text-2xl font-bold font-mono text-primary">
              <a href={telHref(dial)} className="hover:underline">{dial}</a>
            </p>
            {showSeparateAccess && (
              <p className="mt-1 text-sm text-foreground">
                Access code: <span className="font-mono font-bold">{accessText}</span>
              </p>
            )}
            {c.how_it_works && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{c.how_it_works}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={telHref(dial)}
                className="inline-flex items-center rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              >
                <Phone className="mr-2 h-4 w-4" /> Dial {dial}
              </a>
              <button
                type="button"
                onClick={() => copy(dial)}
                className="inline-flex items-center rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground"
              >
                <Copy className="mr-2 h-4 w-4" /> Copy
              </button>
              {showSeparateAccess && (
                <button
                  type="button"
                  onClick={() => copy(accessText)}
                  className="inline-flex items-center rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground"
                >
                  <Copy className="mr-1 h-3 w-3" /> Copy code
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
