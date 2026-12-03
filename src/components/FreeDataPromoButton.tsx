import { useEffect, useRef, useState } from "react";
import { usePollingRefresh } from "@/hooks/usePollingRefresh";
import ClaimFreeDataDialog from "@/components/ClaimFreeDataDialog";
import { DraggableFAB } from "@/components/DraggableFAB";
import PromoCodeFreeDataIcon from "@/components/PromoCodeFreeDataIcon";
import { supabase } from "@/integrations/supabase/client";

export default function FreeDataPromoButton() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let active = true;
    const loadSetting = async () => {
      const { data } = await supabase
        .from("promo_code_settings")
        .select("claim_visible")
        .eq("store_type", "admin")
        .order("updated_at", { ascending: false })
        .limit(1);
      if (active) setEnabled(data?.[0]?.claim_visible === true);
    };
    loadSetting();
    refreshRef.current = loadSetting;
    return () => { active = false; };
  }, []);
  usePollingRefresh(["free-data-visibility"], () => refreshRef.current(), { intervalMs: 30_000 });

  if (!enabled) return null;
  return (
    <>
      <DraggableFAB
        initialBottom={96}
        initialRight={0}
        storageKey="promo-code-free-data-admin"
        onClick={() => setOpen(true)}
        title="Claim Free Data"
        className="w-56 max-w-[calc(100vw-1rem)] overflow-hidden rounded-r-full rounded-l-[3rem]"
      >
        <PromoCodeFreeDataIcon />
      </DraggableFAB>
      <ClaimFreeDataDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
