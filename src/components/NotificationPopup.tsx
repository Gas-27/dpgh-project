import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import AnnouncementTicker from "@/components/AnnouncementTicker";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
} from "lucide-react";

interface Notification {
  id: string;
  title: string;
  message: string;
  created_at: string;
  display_limit?: number;
  target_surfaces?: string[];
}

const surfaceMatches = (targets: string[] | undefined, surface: string) =>
  !targets?.length || targets.includes("all") || targets.includes(surface);

const getMeta = (text: string) => {
  const t = text.toLowerCase();

  if (t.includes("success") || t.includes("confirmed")) {
    return {
      icon: CheckCircle2,
      border: "border-green-500",
      glow: "shadow-green-500/20",
      tag: "Success",
    };
  }

  if (t.includes("error") || t.includes("failed")) {
    return {
      icon: XCircle,
      border: "border-red-500",
      glow: "shadow-red-500/20",
      tag: "Error",
    };
  }

  if (t.includes("warning") || t.includes("attention")) {
    return {
      icon: AlertTriangle,
      border: "border-yellow-500",
      glow: "shadow-yellow-500/20",
      tag: "Warning",
    };
  }

  return {
    icon: Info,
    border: "border-indigo-500",
    glow: "shadow-indigo-500/20",
    tag: "Info",
  };
};

const guestViewKey = (id: string) => `notification_views_${id}`;

const readGuestViews = (id: string) => {
  try {
    return Number(window.localStorage.getItem(guestViewKey(id))) || 0;
  } catch {
    return 0;
  }
};

const writeGuestViews = (id: string, count: number) => {
  try {
    window.localStorage.setItem(guestViewKey(id), String(count));
  } catch {
    // Storage can be unavailable (private mode); the session counter still applies.
  }
};

const NotificationPopup = ({ surface = "all" }: { surface?: string }) => {
  const { user, roles } = useAuth();
  const sessionViews = useRef(new Map<string, number>());
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [tickerItems, setTickerItems] = useState<Notification[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const isActive = (n: { expires_at?: string | null }) =>
      !n.expires_at || new Date(n.expires_at).getTime() > Date.now();

    const fetchNotifications = async (refreshPopupQueue: boolean) => {
      const userRole = roles.includes("admin")
        ? "admin"
        : roles.includes("sub_subagent") || roles.includes("subsubagent")
        ? "subsubagent"
        : roles.includes("subagent")
        ? "subagent"
        : roles.includes("agent")
        ? "agent"
        : roles.includes("customer")
        ? "customer"
        : "user";

      const dismissedCounts = new Map<string, number>();
      if (user) {
        const { data: dismissed } = await supabase
          .from("notification_dismissals")
          .select("notification_id, view_count")
          .eq("user_id", user.id);
        (dismissed ?? []).forEach((d: any) => dismissedCounts.set(d.notification_id, d.view_count ?? 1));
      }

      // Sub-subagent notifications are stored as either "subsubagent" (admin form) or "sub_subagent" (agent dashboards).
      const roleTargets = !user
        ? ["user", "customer"]
        : userRole === "customer" || userRole === "user"
        ? ["customer", "user"]
        : userRole === "subsubagent"
        ? ["subsubagent", "sub_subagent"]
        : [userRole];
      const roleFilter = ["all", ...roleTargets].map((role) => `target_role.eq.${role}`).join(",");
      const { data: notifs } = await supabase
        .from("notifications")
        .select("*")
        .or(roleFilter)
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
        .order("created_at", { ascending: false });

      if (cancelled) return;

      // The rolling ticker shows every live notification until it expires or is deleted.
      const live = (notifs ?? []).filter(
        (n: any) => surfaceMatches(n.target_surfaces, surface) && isActive(n)
      );
      setTickerItems(live);

      const viewCount = (id: string) =>
        Math.max(dismissedCounts.get(id) ?? 0, sessionViews.current.get(id) ?? 0, user ? 0 : readGuestViews(id));

      // The popup only shows notifications this user has not dismissed yet.
      if (refreshPopupQueue) {
        const unseen = live.filter(
          (n: any) => n.display_limit === 0 || viewCount(n.id) < (n.display_limit ?? 1)
        );
        setNotifications(unseen);
        setCurrentIndex(0);
      } else {
        // Drop queued popups that expired while the page was open.
        setNotifications((items) => items.filter((item) => live.some((n: any) => n.id === item.id)));
      }
    };

    fetchNotifications(true);
    // Re-check so expired or deleted notifications leave the ticker without a page refresh.
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchNotifications(false);
    }, 60000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [user, roles, surface]);

  const dismiss = () => {
    if (notifications.length === 0) return;
    const notif = notifications[currentIndex];

    // Remove it from the screen right away; saving the dismissal happens in the background.
    setNotifications((items) => items.filter((item) => item.id !== notif.id));
    setCurrentIndex((index) => Math.min(index, Math.max(0, notifications.length - 2)));

    sessionViews.current.set(notif.id, (sessionViews.current.get(notif.id) ?? 0) + 1);

    if (!user) {
      writeGuestViews(notif.id, readGuestViews(notif.id) + 1);
      return;
    }

    void (async () => {
      try {
        const { data: existing } = await supabase
          .from("notification_dismissals")
          .select("view_count")
          .eq("notification_id", notif.id)
          .eq("user_id", user.id)
          .maybeSingle();
        await supabase.from("notification_dismissals").upsert({
          notification_id: notif.id,
          user_id: user.id,
          view_count: (existing?.view_count ?? 0) + 1,
        }, { onConflict: "notification_id,user_id" });
      } catch (error) {
        console.warn("Failed to save notification dismissal:", error);
      }
    })();
  };

  if (notifications.length === 0 && tickerItems.length === 0) return null;

  const tickerMessage = tickerItems
    .map((notification) => `${notification.title}: ${notification.message}`)
    .join("  •  ");
  const notif = notifications[currentIndex];
  const meta = notif ? getMeta(notif.message) : null;
  const Icon = meta?.icon;

  return (
    <>
      {tickerItems.length > 0 && (
        <div className="fixed inset-x-0 top-16 z-[45] px-3 pt-3">
          <AnnouncementTicker message={tickerMessage} />
        </div>
      )}
      {notif && meta && Icon && (
      <Dialog open={true} onOpenChange={(open) => { if (!open) dismiss(); }}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden rounded-3xl border-0 shadow-2xl">

        {/* HEADER */}
        <div className="relative p-5 bg-gradient-to-r from-zinc-900 via-indigo-900 to-purple-900 text-white">

          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-full bg-white/10 ${meta.glow}`}>
              <Bell className="h-5 w-5" />
            </div>

            <div>
              <h2 className="text-base font-semibold">
                {notif.title}
              </h2>

              <p className="text-xs text-white/70">
                {new Date(notif.created_at).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* BODY */}
        <div className="p-5 space-y-4 bg-white dark:bg-zinc-900">

          {/* TAG */}
          <div className="flex items-center gap-2">
            <span
              className={`text-xs px-2 py-1 rounded-full border ${meta.border} text-gray-700 dark:text-gray-300`}
            >
              {meta.tag}
            </span>
          </div>

          {/* MESSAGE CARD */}
          <div className={`border-l-4 ${meta.border} pl-3`}>
            <div className="flex gap-2 items-start">
              <Icon className="h-5 w-5 mt-0.5 text-indigo-500" />

              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
                {notif.message}
              </p>
            </div>
          </div>

          {/* COUNTER */}
          <div className="text-xs text-gray-400">
            Notification {currentIndex + 1} of {notifications.length}
          </div>
        </div>

        {/* FOOTER */}
        <div className="flex justify-between items-center px-5 py-4 bg-gray-50 dark:bg-zinc-800 border-t">

          <Button
            onClick={dismiss}
            className={`bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-5 py-2 rounded-xl text-sm hover:scale-[1.02] transition`}
          >
            {currentIndex < notifications.length - 1 ? "Next →" : "Got it ✓"}
          </Button>
        </div>
      </DialogContent>
      </Dialog>
      )}
    </>
  );
};

export default NotificationPopup;
