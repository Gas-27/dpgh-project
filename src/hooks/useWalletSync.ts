import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { WALLET_CHANGED_EVENT } from "@/lib/wallet";

const POLL_INTERVAL_MS = 30_000;

// One shared realtime channel per logged-in user, however many components use the hook.
const walletListeners = new Set<() => void>();
let walletChannel: RealtimeChannel | null = null;
let walletChannelUserId: string | null = null;
let authSubscription: { unsubscribe: () => void } | null = null;
let setupGeneration = 0;

function notifyWalletListeners() {
  walletListeners.forEach((listener) => listener());
}

function closeWalletChannel() {
  setupGeneration += 1;
  if (walletChannel) {
    void supabase.removeChannel(walletChannel);
    walletChannel = null;
  }
  walletChannelUserId = null;
}

async function openWalletChannel(userId: string) {
  if (walletChannelUserId === userId && walletChannel) return;
  closeWalletChannel();
  const generation = setupGeneration;
  walletChannelUserId = userId;

  await supabase.realtime.setAuth();
  // The user may have changed or every consumer may have unmounted while setAuth was pending.
  if (generation !== setupGeneration || walletListeners.size === 0) return;

  walletChannel = supabase
    .channel(`wallet:${userId}`, { config: { private: true } })
    .on("broadcast", { event: "wallet_updated" }, () => notifyWalletListeners())
    .subscribe();
}

function startWalletRealtime() {
  void supabase.auth.getSession().then(({ data }) => {
    const userId = data.session?.user?.id;
    if (userId && walletListeners.size > 0) void openWalletChannel(userId);
  });

  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    // Defer: calling Supabase from inside this callback can deadlock the auth lock.
    window.setTimeout(() => {
      if (walletListeners.size === 0) return;
      if (event === "TOKEN_REFRESHED") {
        void supabase.realtime.setAuth();
        return;
      }
      const userId = session?.user?.id ?? null;
      if (!userId) {
        closeWalletChannel();
      } else if (userId !== walletChannelUserId) {
        void openWalletChannel(userId);
      }
    }, 0);
  });
  authSubscription = data.subscription;
}

function stopWalletRealtime() {
  authSubscription?.unsubscribe();
  authSubscription = null;
  closeWalletChannel();
}

function subscribeToWalletBroadcasts(listener: () => void) {
  walletListeners.add(listener);
  if (walletListeners.size === 1) startWalletRealtime();
  return () => {
    walletListeners.delete(listener);
    if (walletListeners.size === 0) stopWalletRealtime();
  };
}

// Keeps a dashboard's wallet balance live. It re-reads the balance the moment the database
// broadcasts a wallet change, whenever a purchase signals a change, when the tab becomes visible
// again, and on a 30s timer as a safety net for purchases whose money is taken on the server
// (SMS, scheduled sends, social boost, and so on).
export function useWalletSync(refresh: () => void | Promise<void>, enabled: boolean) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return;

    let inFlight = false;
    let rerunQueued = false;
    const run = async () => {
      if (document.visibilityState !== "visible") return;
      if (inFlight) {
        // A change arrived mid-refresh; read again so the newer balance is not missed.
        rerunQueued = true;
        return;
      }
      inFlight = true;
      try {
        await refreshRef.current();
      } finally {
        inFlight = false;
        if (rerunQueued) {
          rerunQueued = false;
          void run();
        }
      }
    };

    const onChanged = () => {
      void run();
      // The server can finish writing the debit a moment after the call returns.
      window.setTimeout(() => void run(), 1500);
    };

    window.addEventListener(WALLET_CHANGED_EVENT, onChanged);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    const timer = window.setInterval(run, POLL_INTERVAL_MS);
    const unsubscribeBroadcast = subscribeToWalletBroadcasts(() => void run());

    return () => {
      window.removeEventListener(WALLET_CHANGED_EVENT, onChanged);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
      window.clearInterval(timer);
      unsubscribeBroadcast();
    };
  }, [enabled]);
}
