import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ORDER_SENSITIVE_COLUMNS } from "@/lib/orderColumns";

const SRC = join(process.cwd(), "src");
const EXCLUDED = ["pages/api", "integrations", "test"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const files = walk(SRC)
  .map((full) => ({ rel: relative(SRC, full).split("\\").join("/"), full }))
  .filter(({ rel }) => !EXCLUDED.some((e) => rel === e || rel.startsWith(`${e}/`)));

const isAdminFile = (rel: string) =>
  rel === "pages/AdminDashboard.tsx" ||
  /^components\/Admin/.test(rel) ||
  rel === "components/DeliveryProgressAdmin.tsx" ||
  rel === "components/NetworkProviderRoutingAdmin.tsx";

// Returns the argument text of each `.select(...)` call, string-aware.
function selectCalls(text: string, from: number, to: number): { args: string; index: number }[] {
  const calls: { args: string; index: number }[] = [];
  const re = /\.select\(/g;
  re.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && m.index < to) {
    let depth = 0;
    let quote: string | null = null;
    let j = m.index + m[0].length - 1;
    for (; j < text.length; j++) {
      const c = text[j];
      if (quote) {
        if (c === "\\") j++;
        else if (c === quote) quote = null;
      } else if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "(") depth++;
      else if (c === ")" && --depth === 0) break;
    }
    calls.push({ args: text.slice(m.index + m[0].length, j), index: m.index });
  }
  return calls;
}

const hasSensitive = (s: string) => ORDER_SENSITIVE_COLUMNS.some((c) => s.includes(c));

describe("orders column guard", () => {
  it("(a) from('orders') chains never select *, nothing, or a sensitive column", () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      const text = readFileSync(full, "utf8");
      for (const m of text.matchAll(/from\(\s*['"]orders['"]\s*\)/g)) {
        const start = m.index! + m[0].length;
        const next = text.indexOf(".from(", start);
        const end = Math.min(next === -1 ? text.length : next, start + 1500);
        const first = selectCalls(text, start, end)[0];
        if (!first) continue;
        const a = first.args.trim();
        if (a === "" || /^[`'"]\s*\*\s*[`'"]/.test(a) || /^[`'"]\*/.test(a) || a.includes("*") && /^[`'"]/.test(a) || hasSensitive(a)) {
          offenders.push(`${rel}: .select(${a.slice(0, 60)})`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("(b) no embedded orders(*) selects", () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      const text = readFileSync(full, "utf8");
      if (/orders(![A-Za-z0-9_]+)?\(\s*\*/.test(text)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });

  it("(c) non-admin files never name a sensitive column in a select string", () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      if (isAdminFile(rel)) continue;
      const text = readFileSync(full, "utf8");
      for (const call of selectCalls(text, 0, text.length)) {
        if (hasSensitive(call.args)) offenders.push(`${rel}: ${call.args.slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("(d) helper calls with 'orders' as first argument never pass * or sensitive columns", () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      const text = readFileSync(full, "utf8");
      for (const m of text.matchAll(/\w+\s*(?:<[^>()]*>)?\(\s*(['"])orders\1\s*[,)]/g)) {
        if (/^from\s*\(/.test(m[0])) continue;
        const open = m.index! + m[0].indexOf("(");
        let depth = 0;
        let quote: string | null = null;
        let j = open;
        for (; j < text.length; j++) {
          const c = text[j];
          if (quote) {
            if (c === "\\") j++;
            else if (c === quote) quote = null;
          } else if (c === '"' || c === "'" || c === "`") quote = c;
          else if (c === "(") depth++;
          else if (c === ")" && --depth === 0) break;
        }
        const afterFirst = text.slice(open, j).replace(/^\(\s*(['"])orders\1/, "");
        const strings = [...afterFirst.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((s) => s[2]);
        if (strings.some((s) => s.includes("*") || hasSensitive(s))) {
          offenders.push(`${rel}: ${m[0].trim()}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
