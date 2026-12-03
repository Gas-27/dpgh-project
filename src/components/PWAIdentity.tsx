import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { resolvePWAIdentity } from "@/lib/pwaIdentity";

// Keeps the manifest, home-screen name and icon in sync with the page being viewed.
export function PWAIdentity() {
  const { pathname } = useLocation();

  useEffect(() => {
    const identity = resolvePWAIdentity(pathname, window.location.hostname);

    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifestLink && !manifestLink.href.endsWith(identity.manifest)) manifestLink.href = identity.manifest;

    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((link) => {
      link.removeAttribute("sizes");
      link.href = identity.icon;
    });

    const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.content = identity.name;
    const appName = document.querySelector<HTMLMetaElement>('meta[name="application-name"]');
    if (appName) appName.content = identity.name;
  }, [pathname]);

  return null;
}
