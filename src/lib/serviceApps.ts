export const NETFLIX_CHANNEL_URL = "https://whatsapp.com/channel/0029VbEmmyCCxoAr9CMEMY3j";

type KnownApp = { match: RegExp; label: string; android: string; ios?: string };

const KNOWN_APPS: KnownApp[] = [
  { match: /netflix/i, label: "Netflix", android: "com.netflix.mediaclient", ios: "363590051" },
  { match: /spotify/i, label: "Spotify", android: "com.spotify.music", ios: "324684580" },
  { match: /youtube/i, label: "YouTube", android: "com.google.android.youtube", ios: "544007664" },
  { match: /disney/i, label: "Disney+", android: "com.disney.disneyplus", ios: "1446075923" },
  { match: /prime|amazon/i, label: "Prime Video", android: "com.amazon.avod.thirdpartyclient", ios: "545519333" },
  { match: /showmax/i, label: "Showmax", android: "com.showmax.app", ios: "1070282431" },
  { match: /apple\s*music/i, label: "Apple Music", android: "com.apple.android.music", ios: "1108187390" },
  { match: /canva/i, label: "Canva", android: "com.canva.editor", ios: "897446215" },
  { match: /chatgpt|openai/i, label: "ChatGPT", android: "com.openai.chatgpt", ios: "6448311069" },
  { match: /capcut/i, label: "CapCut", android: "com.lemon.lvoverseas", ios: "1500855883" },
  { match: /linkedin/i, label: "LinkedIn", android: "com.linkedin.android", ios: "288429040" },
  { match: /duolingo/i, label: "Duolingo", android: "com.duolingo", ios: "570060128" },
  { match: /hbo|max\b/i, label: "Max", android: "com.wbd.stream", ios: "1666653815" },
  { match: /crunchyroll/i, label: "Crunchyroll", android: "com.crunchyroll.crunchyroid", ios: "329913454" },
  { match: /vpn/i, label: "VPN", android: "", ios: "" },
];

export type ServiceAppTarget = { label: string; platform: "android" | "ios" | "other"; url: string };

const detectPlatform = (): "android" | "ios" | "other" => {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  return "other";
};

export function getServiceAppTarget(serviceName: string): ServiceAppTarget {
  const platform = detectPlatform();
  const known = KNOWN_APPS.find((app) => app.match.test(serviceName) && (app.android || app.ios));
  const label = known?.label || serviceName;
  const query = encodeURIComponent(label);
  if (platform === "ios") {
    return {
      label,
      platform,
      url: known?.ios ? `https://apps.apple.com/app/id${known.ios}` : `https://apps.apple.com/search?term=${query}`,
    };
  }
  return {
    label,
    platform,
    url: known?.android
      ? `https://play.google.com/store/apps/details?id=${known.android}`
      : `https://play.google.com/store/search?q=${query}&c=apps`,
  };
}
