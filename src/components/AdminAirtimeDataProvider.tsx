import { useState } from "react";
import { TopupProviderSwitchCard } from "@/components/admin-topup/TopupProviderSwitchCard";
import { AllnettStatusCard } from "@/components/admin-topup/AllnettStatusCard";
import { AllnettBundlesCard } from "@/components/admin-topup/AllnettBundlesCard";
import { AllnettRecentOrdersCard } from "@/components/admin-topup/AllnettRecentOrdersCard";

export function AdminAirtimeDataProvider() {
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-foreground">Airtime &amp; Instant Data Provider</h2>
      <TopupProviderSwitchCard refreshKey={refreshKey} onChanged={bump} />
      <AllnettStatusCard refreshKey={refreshKey} />
      <AllnettBundlesCard refreshKey={refreshKey} onSynced={bump} />
      <AllnettRecentOrdersCard refreshKey={refreshKey} />
    </div>
  );
}
