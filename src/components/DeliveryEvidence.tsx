import { useMemo, useState } from "react";
import { ExternalLink, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const EVIDENCE_URL_PREFIX =
  "https://uloaiqmknsrknqikbmtb.supabase.co/storage/v1/object/public/complaint-evidence/";

export interface EvidenceItem {
  id?: string;
  type?: string;
  url: string;
  added_at?: string;
}

export function getValidEvidence(evidence: unknown): EvidenceItem[] {
  if (!Array.isArray(evidence)) return [];
  return evidence.filter(
    (item): item is EvidenceItem =>
      !!item &&
      typeof item === "object" &&
      typeof (item as EvidenceItem).url === "string" &&
      (item as EvidenceItem).url.startsWith(EVIDENCE_URL_PREFIX),
  );
}

interface DeliveryEvidenceProps {
  evidence?: unknown;
  className?: string;
  /** "icon" renders a compact icon button (used in table rows). */
  variant?: "default" | "icon";
}

export function DeliveryEvidence({ evidence, className, variant = "default" }: DeliveryEvidenceProps) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => getValidEvidence(evidence), [evidence]);

  if (items.length === 0) return null;

  const label = `View delivery evidence (${items.length})`;

  return (
    <div className={className}>
      {variant === "icon" ? (
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-8 w-8"
          aria-label={label}
          title={label}
          onClick={() => setOpen(true)}
        >
          <ImageIcon className="h-4 w-4" />
        </Button>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <ImageIcon className="mr-1.5 h-4 w-4" />
          {label}
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Delivery evidence</DialogTitle>
            <DialogDescription>Proof that the data was delivered to the number.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            {items.map((item, index) => (
              <div key={item.id ?? `${item.url}-${index}`} className="flex flex-col gap-2">
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="block">
                  <img
                    src={item.url}
                    alt={`Delivery evidence ${index + 1} of ${items.length}`}
                    loading="lazy"
                    className="w-full rounded-md border border-border"
                  />
                </a>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 self-start text-xs text-primary underline-offset-2 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open full image
                </a>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
