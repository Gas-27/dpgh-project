import { useMemo } from "react";
import { Download, Megaphone } from "lucide-react";
import { getServiceAppTarget, NETFLIX_CHANNEL_URL } from "@/lib/serviceApps";

type Props = {
  serviceName: string;
  kind?: "private_shared" | "public_shared" | string;
  showChannel?: boolean;
};

export default function ServiceAppNotice({ serviceName, kind, showChannel = true }: Props) {
  const target = useMemo(() => getServiceAppTarget(serviceName), [serviceName]);
  const isNetflix = /netflix/i.test(serviceName);
  const storeName = target.platform === "ios" ? "App Store" : "Play Store";

  return (
    <div className="space-y-3 text-left">
      <div role="note" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm leading-relaxed text-red-950">
        <p className="font-semibold">Read before you pay</p>
        <p className="mt-1">
          Make sure the {target.label} app is installed on your phone before you make this purchase, so you can sign in
          to it directly with your login details.
        </p>
        {kind === "private_shared" && (
          <p className="mt-2">
            After payment, try the login in the app and pick the profile or option that you really want to use.
          </p>
        )}
        <a
          href={target.url}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Open {target.label} on {storeName}
        </a>
      </div>
      {isNetflix && showChannel && (
        <a
          href={NETFLIX_CHANNEL_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-100"
        >
          <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          Join the Netflix channel for more updates and info
        </a>
      )}
    </div>
  );
}
