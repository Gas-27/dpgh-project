import { DOMAINS } from "@/config/domains";

export interface PWAIdentity {
  name: "Data" | "JustBuyGH";
  manifest: string;
  icon: string;
}

const DATA_IDENTITY: PWAIdentity = {
  name: "Data",
  manifest: "/manifest-data.json",
  icon: "/icons/icon-512x512.png",
};

const JUSTBUY_IDENTITY: PWAIdentity = {
  name: "JustBuyGH",
  manifest: "/manifest-justbuygh.json",
  icon: "/justbuygh-icon.png",
};

const MAIN_HOSTS = new Set([
  "dataplug.store",
  "www.dataplug.store",
  "justbuygh.com",
  "www.justbuygh.com",
  DOMAINS.AGENT_STORE,
  `www.${DOMAINS.AGENT_STORE}`,
  "localhost",
  "127.0.0.1",
]);

const isMainHost = (hostname: string) =>
  MAIN_HOSTS.has(hostname) ||
  hostname.endsWith(".vercel.app") ||
  hostname.endsWith(".vercel.sh") ||
  hostname.endsWith(".vercel.run") ||
  hostname.endsWith(".vusercontent.net");

const isAgentSubdomain = (hostname: string) =>
  hostname.endsWith(`.${DOMAINS.AGENT_STORE}`) && hostname !== `www.${DOMAINS.AGENT_STORE}`;

// Store hosts are agent subdomains, the subagent domain and any custom store domain.
const isStoreHost = (hostname: string) =>
  isAgentSubdomain(hostname) || !isMainHost(hostname);

const DATA_PATH_PREFIXES = ["/__custom/", "/subagent-dashboard", "/sub-subagent-dashboard", "/dashboard", "/agent-dashboard"];
const JUSTBUY_EXACT_PATHS = ["/agent", "/user-dashboard"];

/**
 * Name shown under the home-screen icon.
 * "Data": agent / subagent / sub-subagent storefronts, subagent and sub-subagent dashboards.
 * "JustBuyGH": homepage, packages, agent store dashboard and user dashboard.
 */
export function resolvePWAIdentity(pathname: string, hostname: string): PWAIdentity {
  const path = pathname.replace(/\/+$/, "") || "/";
  const host = hostname.toLowerCase();

  if (JUSTBUY_EXACT_PATHS.includes(path)) return JUSTBUY_IDENTITY;
  if (DATA_PATH_PREFIXES.some((prefix) => path === prefix.replace(/\/$/, "") || path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`))) {
    return DATA_IDENTITY;
  }
  return isStoreHost(host) ? DATA_IDENTITY : JUSTBUY_IDENTITY;
}

export type InstallPlatform = "ios" | "android" | "desktop";
export type InstallBrowser =
  | "safari"
  | "chrome"
  | "firefox"
  | "samsung"
  | "edge"
  | "opera"
  | "in-app"
  | "other";

export interface InstallEnvironment {
  platform: InstallPlatform;
  browser: InstallBrowser;
}

export function detectInstallEnvironment(): InstallEnvironment {
  const ua = navigator.userAgent;
  const isIPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const platform: InstallPlatform =
    /iPad|iPhone|iPod/.test(ua) || isIPadOS ? "ios" : /Android/i.test(ua) ? "android" : "desktop";

  let browser: InstallBrowser = "other";
  if (/FBAN|FBAV|Instagram|TikTok|musical_ly|Line\/|Snapchat|WhatsApp|Telegram/i.test(ua)) browser = "in-app";
  else if (/SamsungBrowser/i.test(ua)) browser = "samsung";
  else if (/EdgA|EdgiOS|Edg\//i.test(ua)) browser = "edge";
  else if (/OPR\/|OPiOS|Opera/i.test(ua)) browser = "opera";
  else if (/FxiOS|Firefox/i.test(ua)) browser = "firefox";
  else if (/CriOS|Chrome\//i.test(ua)) browser = "chrome";
  else if (/Safari/i.test(ua)) browser = "safari";

  return { platform, browser };
}
