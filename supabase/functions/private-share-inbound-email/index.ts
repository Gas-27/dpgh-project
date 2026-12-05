import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_BODY_CHARS = 20000;

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function stripHtml(html: string) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

// ---------- addresses ----------
const EMAIL_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

// Bare addresses from a header value. Angle-bracket addresses win, so a display name such as
// "info@netflix.com <evil@x.com>" resolves to evil@x.com, not the fake name.
function addressesFrom(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.flatMap(addressesFrom);
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    return addressesFrom(v.address ?? v.email ?? v.value ?? "");
  }
  const s = String(value).slice(0, 2000);
  const out: string[] = [];
  for (const part of s.split(",")) {
    const angle = part.match(/<([^<>\s]+@[^<>\s]+)>/);
    if (angle) { out.push(angle[1].toLowerCase()); continue; }
    const plain = part.match(EMAIL_RE);
    if (plain) out.push(...plain.map((x) => x.toLowerCase()));
  }
  return out;
}

function domainOf(address: string) {
  const i = address.lastIndexOf("@");
  return i >= 0 ? address.slice(i + 1).toLowerCase() : "";
}

// ---------- headers ----------
function headerValues(payload: Record<string, unknown>, name: string): string[] {
  const want = name.toLowerCase();
  const h = payload.headers;
  const out: string[] = [];
  if (!h) return out;
  if (typeof h === "string") {
    // raw header block, unfold continuation lines
    const unfolded = h.replace(/\r?\n[ \t]+/g, " ");
    for (const line of unfolded.split(/\r?\n/)) {
      const idx = line.indexOf(":");
      if (idx > 0 && line.slice(0, idx).trim().toLowerCase() === want) out.push(line.slice(idx + 1).trim());
    }
  } else if (Array.isArray(h)) {
    for (const item of h) {
      if (Array.isArray(item) && String(item[0]).toLowerCase() === want) out.push(String(item[1] ?? ""));
      else if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        if (String(o.name ?? o.key ?? "").toLowerCase() === want) out.push(String(o.value ?? ""));
      }
    }
  } else if (typeof h === "object") {
    for (const [k, v] of Object.entries(h as Record<string, unknown>)) {
      if (k.toLowerCase() === want) out.push(...(Array.isArray(v) ? v.map(String) : [String(v)]));
    }
  }
  return out;
}

// ---------- sender verification (SPF/DKIM/DMARC) ----------
function aligned(a: string, b: string) {
  a = a.toLowerCase().replace(/^@/, "");
  b = b.toLowerCase().replace(/^@/, "");
  if (!a || !b || !a.includes(".") || !b.includes(".")) return false;
  return a === b || a.endsWith("." + b) || b.endsWith("." + a);
}

function isPass(v: unknown) {
  return typeof v === "string" ? /^\s*pass\b/i.test(v) : v === true;
}

function senderVerified(payload: Record<string, unknown>, senderDomain: string, trusted: string[]) {
  // a) structured results set by the (secret-authenticated) forwarder, e.g. Mailgun / a worker
  const dmarc = payload.dmarc ?? (payload.auth as Record<string, unknown> | undefined)?.dmarc;
  const dkim = payload.dkim ?? (payload.auth as Record<string, unknown> | undefined)?.dkim;
  const dkimDomain = String(payload.dkim_domain ?? (payload.auth as Record<string, unknown> | undefined)?.dkim_domain ?? "");
  if (isPass(dmarc)) return true;
  if (isPass(dkim) && (!dkimDomain || aligned(dkimDomain, senderDomain))) return true;

  // b) Authentication-Results headers, only those written by a trusted mail server
  //    (an attacker can put fake Authentication-Results lines in their own email).
  const results = [
    ...headerValues(payload, "authentication-results"),
    ...(payload.authentication_results ? [String(payload.authentication_results)] : []),
  ];
  for (const r of results) {
    const authserv = r.split(";")[0].trim().split(/\s+/)[0].toLowerCase();
    if (!trusted.some((t) => authserv === t || authserv.endsWith("." + t))) continue;
    const dm = r.match(/dmarc=pass[^;]*header\.from=([A-Za-z0-9.-]+)/i);
    if (dm && aligned(dm[1], senderDomain)) return true;
    for (const m of r.matchAll(/dkim=pass[^;]*?header\.(?:d|i)=@?([A-Za-z0-9.-]+)/gi)) {
      if (aligned(m[1], senderDomain)) return true;
    }
  }
  return false;
}

// ---------- email type + code ----------
// Emails that could let a buyer take over the account. Never pass these on.
const ACCOUNT_CHANGE = [
  /reset\s+(your\s+)?password/i,
  /password\s+reset/i,
  /forgot\s+(your\s+)?password/i,
  /change\s+(your\s+|the\s+)?(password|e-?mail|phone)/i,
  /update\s+(your\s+)?(e-?mail|password|phone)/i,
  /new\s+e-?mail\s+address/i,
  /(e-?mail|password|phone)(\s+address)?\s+(was|has\s+been)\s+(changed|updated)/i,
  /confirm\s+(your\s+)?new\s+(e-?mail|phone)/i,
  /account\s+recovery|recover\s+(your\s+)?account/i,
  /delete\s+(your\s+)?account|close\s+(your\s+)?account/i,
];

const SIGNIN_HINTS = /(sign[- ]?in|log[- ]?in|verification|verify|household|travel|temporary\s+access|one[- ]time|security\s+code|access\s+code|confirm\s+(it'?s|that\s+it'?s)\s+you|passcode|otp|login\s+code|your\s+code)/i;

function classify(subject: string, body: string) {
  const text = `${subject}\n${body}`;
  if (ACCOUNT_CHANGE.some((re) => re.test(text))) return "account_change";
  if (/household|travel|temporary\s+access/i.test(text)) return "household";
  if (SIGNIN_HINTS.test(text)) return "sign_in";
  return null;
}

const CODE_PATTERNS = [
  /(?:code|passcode|pin|otp)\b[^0-9]{0,40}?\b(\d{4,8})\b/gi,
  /\b(\d{4,8})\s+is\s+your\b/gi,
];

function candidates(text: string) {
  const found = new Set<string>();
  for (const re of CODE_PATTERNS) for (const m of text.matchAll(re)) found.add(m[1]);
  return [...found];
}

// Subject first; in the body exactly one distinct code must be found, otherwise reject as ambiguous.
function extractCode(subject: string, body: string): { code: string | null; reason?: string } {
  const inSubject = candidates(subject);
  if (inSubject.length === 1) return { code: inSubject[0] };
  const inBody = candidates(body.slice(0, MAX_BODY_CHARS));
  if (inBody.length === 1) return { code: inBody[0] };
  if (inBody.length > 1) return { code: null, reason: "ambiguous_code" };
  return { code: null, reason: "no_code_found" };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const provided = req.headers.get("x-inbound-secret") ?? "";
  const { data: settings, error: settingsError } = await supabase
    .from("private_share_inbound_settings")
    .select("secret, trusted_authserv_ids")
    .eq("id", true)
    .maybeSingle();
  if (settingsError || !settings?.secret || !provided || !safeEqual(provided, settings.secret)) {
    return json({ error: "Unauthorized" }, 401);
  }
  const trusted: string[] = (settings.trusted_authserv_ids ?? []).map((t: string) => String(t).toLowerCase());

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  // Original account address: explicit fields first, then forwarding headers.
  const mailboxes = [
    ...addressesFrom(payload.mailbox),
    ...addressesFrom(payload.original_to ?? payload.originalTo),
    ...addressesFrom(payload.x_forwarded_to ?? payload.forwarded_to),
    ...addressesFrom(payload.delivered_to),
    ...addressesFrom(payload.to),
    ...headerValues(payload, "to").flatMap(addressesFrom),
    ...headerValues(payload, "x-forwarded-to").flatMap(addressesFrom),
    ...headerValues(payload, "x-forwarded-for").flatMap(addressesFrom),
    ...headerValues(payload, "x-original-to").flatMap(addressesFrom),
    ...headerValues(payload, "delivered-to").flatMap(addressesFrom),
  ];
  const uniqueMailboxes = [...new Set(mailboxes)].slice(0, 20);

  const fromAddress = addressesFrom(payload.from ?? headerValues(payload, "from")[0] ?? "")[0] ?? "";
  const senderDomain = domainOf(fromAddress);
  const subject = String(payload.subject ?? headerValues(payload, "subject")[0] ?? "").slice(0, 500);
  const rawBody = payload.text ? String(payload.text) : stripHtml(String(payload.html ?? ""));
  const body = rawBody.slice(0, MAX_BODY_CHARS);
  const receivedAt = payload.received_at ? new Date(String(payload.received_at)) : new Date();

  if (!fromAddress) return json({ ok: true, stored: false, reason: "no_sender" });

  const kind = classify(subject, body);
  if (kind === "account_change") {
    console.warn("private-share-inbound-email: blocked account-change email", senderDomain);
    return json({ ok: true, stored: false, reason: "blocked_account_change" });
  }
  if (!kind) return json({ ok: true, stored: false, reason: "not_a_sign_in_email" });

  const { code, reason } = extractCode(subject, body);
  if (!code) return json({ ok: true, stored: false, reason });

  const verified = senderVerified(payload, senderDomain, trusted);

  const { data, error } = await supabase.rpc("private_share_ingest_code", {
    p_mailbox: uniqueMailboxes[0] ?? "",
    p_mailboxes: uniqueMailboxes,
    p_sender: fromAddress,
    p_code: code,
    p_received_at: Number.isNaN(receivedAt.getTime()) ? null : receivedAt.toISOString(),
    p_auth_verified: verified,
    p_kind: kind,
  });
  if (error) {
    console.error("private-share-inbound-email: ingest failed", error.message);
    return json({ error: "Could not store code" }, 500);
  }
  const result = (data ?? {}) as Record<string, unknown>;
  if (result.stored === false) console.warn("private-share-inbound-email: not stored", result.reason, senderDomain);
  return json({ ok: true, ...result });
});
