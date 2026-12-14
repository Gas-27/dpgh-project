import type { ReactNode } from "react";
import ApiDocNav, { type ApiDocNavItem } from "@/components/ApiDocNav";
import { BookOpen, Copy, Lightbulb, ShieldCheck, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/lib/friendlySonner";

const BASE_URL = "https://api.dataplug.store/functions/v1";

const COMPLAINTS_NAV: ApiDocNavItem[] = [
  { id: "cp-rules", label: "When can a customer complain?" },
  { id: "cp-submit-order", label: "1. Submit data order complaint" },
  { id: "cp-submit-afa", label: "2. Submit AFA complaint" },
  { id: "cp-check", label: "3. Check a complaint" },
  { id: "cp-respond", label: "4. Answer support" },
  { id: "cp-list", label: "5. List complaints" },
  { id: "cp-webhooks", label: "6. Webhook events" },
  { id: "cp-errors", label: "7. Errors" },
  { id: "cp-limits", label: "8. Rate limits" },
];

const orderFields: Array<{ name: string; type: string; required: string; notes: ReactNode }> = [
  { name: "type", type: "string", required: "yes", notes: <Mono>"order"</Mono> },
  { name: "order_id", type: "string", required: "yes", notes: <>The <Mono>order_id</Mono> returned by <Mono>purchase</Mono></> },
  { name: "details", type: "string", required: "yes", notes: "10–1000 characters: what the customer is experiencing" },
  {
    name: "issue",
    type: "string",
    required: "no",
    notes: (
      <>
        <Mono>not_received</Mono> (default), <Mono>partial</Mono> (received less than paid for), <Mono>other</Mono>
      </>
    ),
  },
  { name: "screenshot_url", type: "string", required: "no", notes: <>Public <Mono>https://</Mono> link to a data-balance screenshot (max 500)</> },
  { name: "owing_airtime", type: "boolean", required: "no", notes: "Customer owes airtime on the SIM" },
  { name: "owing_bundle", type: "boolean", required: "no", notes: "Customer owes a bundle" },
  { name: "owing_momo", type: "boolean", required: "no", notes: "Customer owes MoMo" },
  {
    name: "external_reference",
    type: "string",
    required: "no",
    notes: (
      <>
        Your own ticket id (1–64: letters, numbers, <Mono>. _ : -</Mono>), unique per API key. You can look complaints up by it.
      </>
    ),
  },
];

const afaFields: Array<{ name: string; type: string; required: string; notes: ReactNode }> = [
  { name: "type", type: "string", required: "yes", notes: <Mono>"afa"</Mono> },
  { name: "registration_id", type: "string", required: "yes", notes: <>The <Mono>registration_id</Mono> returned by <Mono>afa-api-registration</Mono></> },
  { name: "details", type: "string", required: "yes", notes: "10–1000 characters" },
  { name: "dialed_1848", type: "boolean", required: "no (recommended)", notes: <>Customer dialled *1848# and it did not work</> },
  { name: "screenshot_url", type: "string", required: "no", notes: <>Public <Mono>https://</Mono> link to a screenshot</> },
  { name: "external_reference", type: "string", required: "no", notes: "Your own ticket id" },
];

const statusValues: Array<{ value: string; meaning: string }> = [
  { value: "pending", meaning: "received" },
  { value: "in_progress", meaning: "support is working on it" },
  { value: "resolved", meaning: "closed — read the latest reply" },
];

const errorRows: Array<{ http: string; error: string; when: string }> = [
  {
    http: "400",
    error: "INVALID_TYPE / INVALID_ORDER_ID / INVALID_REGISTRATION_ID / INVALID_DETAILS / INVALID_ISSUE / INVALID_SCREENSHOT_URL / INVALID_EXTERNAL_REFERENCE / INVALID_CHECKLIST / INVALID_DIALED_1848 / INVALID_JSON",
    when: "Bad request field",
  },
  { http: "401", error: "UNAUTHORIZED", when: "Missing or wrong API key" },
  { http: "403", error: "FORBIDDEN", when: "API key inactive" },
  { http: "404", error: "ORDER_NOT_FOUND / REGISTRATION_NOT_FOUND / COMPLAINT_NOT_FOUND", when: "Not found for your API key" },
  { http: "409", error: "ORDER_NOT_DELIVERED", when: "Order not delivered yet (order_status returned)" },
  { http: "409", error: "ORDER_REFUNDED", when: "Order was refunded" },
  { http: "409", error: "REGISTRATION_NOT_COMPLETED", when: "AFA registration not completed yet (registration_status returned)" },
  { http: "409", error: "ALREADY_REPORTED", when: "The order was already reported another way (e.g. by our support)" },
  { http: "409", error: "REFERENCE_IN_USE", when: "external_reference already used on another complaint" },
  { http: "409", error: "NO_QUESTION_PENDING / COMPLAINT_RESOLVED", when: "Respond not possible" },
  { http: "413", error: "BODY_TOO_LARGE", when: "Body over 10 KB" },
  { http: "429", error: "RATE_LIMITED", when: "Over the limits below" },
];

const orderCurl = `curl -X POST "${BASE_URL}/api-complaints" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "order",
    "order_id": "c14c04c5-cc36-4190-ba02-786e641cd49f",
    "issue": "not_received",
    "details": "Customer says the 2GB never arrived. Balance checked at 10:30.",
    "owing_airtime": false,
    "owing_bundle": false,
    "owing_momo": false,
    "screenshot_url": "https://yoursite.com/uploads/balance-123.jpg",
    "external_reference": "TICKET-1001"
  }'`;

const orderJs = `const res = await fetch("${BASE_URL}/api-complaints", {
  method: "POST",
  headers: { "Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json" },
  body: JSON.stringify({
    type: "order",
    order_id: orderId,
    issue: "not_received",
    details: customerMessage,
    external_reference: ticketId,
  }),
});
const json = await res.json();
if (json.success) saveComplaint(json.data.complaint_id, json.data.status);
else showError(json.message); // e.g. ORDER_NOT_DELIVERED`;

const orderPhp = `$ch = curl_init("${BASE_URL}/api-complaints");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => ["Authorization: Bearer YOUR_API_KEY", "Content-Type: application/json"],
  CURLOPT_POSTFIELDS => json_encode([
    "type" => "order",
    "order_id" => $orderId,
    "issue" => "not_received",
    "details" => $customerMessage,
    "external_reference" => $ticketId,
  ]),
]);
$result = json_decode(curl_exec($ch), true);
curl_close($ch);`;

const orderPython = `import requests
r = requests.post(
    "${BASE_URL}/api-complaints",
    headers={"Authorization": "Bearer YOUR_API_KEY"},
    json={"type": "order", "order_id": order_id, "issue": "not_received",
          "details": customer_message, "external_reference": ticket_id},
    timeout=30,
)
data = r.json()`;

const orderResponse = `{
  "success": true,
  "message": "Complaint submitted",
  "data": {
    "complaint_id": "6f1d2c1e-8a4b-4c55-9d1e-2b7f0a9c3e11",
    "type": "order",
    "order_id": "c14c04c5-cc36-4190-ba02-786e641cd49f",
    "external_reference": "TICKET-1001",
    "status": "pending",
    "issue": "not_received",
    "details": "Customer says the 2GB never arrived. Balance checked at 10:30.",
    "screenshot_url": "https://yoursite.com/uploads/balance-123.jpg",
    "order": { "phone": "0241234567", "network": "mtn", "size_gb": 2, "size_gb_text": null, "status": "delivered", "created_at": "2026-12-07T10:00:12Z" },
    "replies": [],
    "evidence": [ { "type": "image", "url": "https://uloaiqmknsrknqikbmtb.supabase.co/storage/v1/object/public/complaint-evidence/complaint/6f1d.../a1b2c3.png", "added_at": "2026-12-13T14:43:13Z" } ],
    "created_at": "2026-12-07T10:41:03Z",
    "updated_at": "2026-12-07T10:41:03Z"
  }
}`;

const afaCurl = `curl -X POST "${BASE_URL}/api-complaints" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "afa",
    "registration_id": "26b3f985-5696-43c4-b3f3-83b6156d0afa",
    "dialed_1848": true,
    "details": "Customer dialled *1848# and it says the number is not registered.",
    "external_reference": "AFA-TICKET-77"
  }'`;

const checkCurl = `curl "${BASE_URL}/api-complaints?complaint_id=6f1d2c1e-8a4b-4c55-9d1e-2b7f0a9c3e11" \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

const checkResponse = `{
  "success": true,
  "data": {
    "complaint_id": "6f1d2c1e-8a4b-4c55-9d1e-2b7f0a9c3e11",
    "type": "order",
    "status": "in_progress",
    "replies": [
      { "reply_id": "a1...", "message": "We are checking this with the network.", "needs_your_response": false, "your_response": null, "responded_at": null, "created_at": "2026-12-07T11:02:00Z" },
      { "reply_id": "b2...", "message": "Please send the customer's data balance screenshot.", "needs_your_response": true, "your_response": null, "responded_at": null, "created_at": "2026-12-07T11:05:00Z" }
    ],
    "evidence": [ { "type": "image", "url": "https://uloaiqmknsrknqikbmtb.supabase.co/storage/v1/object/public/complaint-evidence/complaint/6f1d.../a1b2c3.png", "added_at": "2026-12-13T14:43:13Z" } ]
  }
}`;

const respondBody = `{ "action": "respond", "complaint_id": "6f1d2c1e-8a4b-4c55-9d1e-2b7f0a9c3e11", "message": "Screenshot: https://yoursite.com/uploads/bal-2.jpg" }`;

const respondCurl = `curl -X POST "${BASE_URL}/api-complaints" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${respondBody}'`;

const listCurl = `curl "${BASE_URL}/api-complaints?type=all&status=pending&limit=20" \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

const webhookPayload = `{
  "id": "evt_5b1c...",
  "event": "complaint.updated",
  "created_at": "2026-12-07T11:05:00Z",
  "data": {
    "complaint_id": "6f1d2c1e-8a4b-4c55-9d1e-2b7f0a9c3e11",
    "type": "order",
    "order_id": "c14c04c5-cc36-4190-ba02-786e641cd49f",
    "external_reference": "TICKET-1001",
    "status": "in_progress",
    "change": "reply",
    "evidence_count": 0,
    "updated_at": "2026-12-07T11:05:00Z"
  }
}`;

const errorShape = `{ "success": false, "error": "CODE", "message": "..." }`;

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code);
    toast.success("Copied");
  } catch {
    toast.error("Could not copy. Select the text and copy it manually.");
  }
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-foreground">{children}</span>;
}

function Code({ children }: { children: string }) {
  return (
    <div className="relative">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="absolute right-2 top-2 h-7 px-2"
        onClick={() => void copyCode(children)}
        aria-label="Copy code"
      >
        <Copy className="h-3.5 w-3.5" />
      </Button>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted p-3 pr-12 font-mono text-xs">
        {children}
      </pre>
    </div>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      {children}
    </div>
  );
}

function FieldTable({ rows }: { rows: Array<{ name: string; type: string; required: string; notes: ReactNode }> }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Field</th>
            <th className="px-3 py-2">Type</th>
            <th className="px-3 py-2">Required</th>
            <th className="px-3 py-2">Notes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-t border-border">
              <td className="px-3 py-2 font-mono text-xs">{row.name}</td>
              <td className="px-3 py-2 text-xs">{row.type}</td>
              <td className="px-3 py-2 text-xs">{row.required}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{row.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Endpoint({ method, path }: { method: "GET" | "POST"; path: string }) {
  const color = method === "GET" ? "bg-green-500/20 text-green-400" : "bg-blue-500/20 text-blue-400";
  return (
    <span className="flex items-center gap-2">
      <span className={`rounded px-2 py-1 font-mono text-xs ${color}`}>{method}</span>
      <span className="font-mono">{path}</span>
    </span>
  );
}

export default function ComplaintsApiDocs() {
  return (
    <div className="space-y-6">
      <ApiDocNav items={COMPLAINTS_NAV} />

      <Card className="border-purple-500/30 bg-gradient-to-r from-purple-500/10 to-violet-500/10">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <BookOpen className="h-8 w-8 flex-shrink-0 text-purple-400" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold">Complaints API Documentation</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Let your customers report problems from your own website or app. Complaints you submit here go straight to our support
                team (they appear in our Complaints dashboard) and you can follow their status and replies by API or webhook.
              </p>
              <div className="mt-4 space-y-2 rounded-lg border border-purple-500/30 bg-purple-500/10 p-3">
                <p className="break-all font-mono text-sm text-foreground">Base URL: {BASE_URL}</p>
                <p className="break-all font-mono text-sm text-foreground">Endpoint: {BASE_URL}/api-complaints</p>
                <p className="break-all font-mono text-sm text-foreground">Authorization: Bearer YOUR_API_KEY</p>
                <p className="text-xs text-muted-foreground">Same key as purchase / AFA.</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card id="cp-rules" className="scroll-mt-32 border-amber-500/40 bg-amber-500/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-amber-500" />
            When can a customer complain?
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>
              <strong>Data orders:</strong> only after the order is marked <strong>delivered</strong>. Orders that are still processing,
              waiting, or were refunded cannot be reported — the API returns <Mono>409 ORDER_NOT_DELIVERED</Mono> /{" "}
              <Mono>409 ORDER_REFUNDED</Mono>.
            </li>
            <li>
              <strong>AFA registrations:</strong> only after the registration is marked <strong>completed</strong>. Otherwise the API
              returns <Mono>409 REGISTRATION_NOT_COMPLETED</Mono>.
            </li>
            <li>
              Only orders / registrations made <strong>with your own API key</strong> can be reported.
            </li>
            <li>
              <strong>One complaint per order.</strong> One open report per AFA registration (a new one is allowed after the previous
              one is resolved).
            </li>
            <li>
              Sending the same complaint again is safe: you get the existing complaint back with <Mono>&quot;duplicate&quot;: true</Mono>{" "}
              (HTTP 200), never a second complaint.
            </li>
          </ul>
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-4 text-sm">
        <Lightbulb className="mt-0.5 h-4 w-4 flex-shrink-0 text-cyan-400" />
        <p>
          <strong>Integration tip:</strong> Show a &quot;Report a problem&quot; button on your customer&apos;s order page{" "}
          <strong>only when</strong> the order status from <Mono>track-order</Mono> / <Mono>get-orders</Mono> / the{" "}
          <Mono>order.status_changed</Mono> webhook is <Mono>delivered</Mono> (for AFA: when the registration status from{" "}
          <Mono>afa-api-status</Mono> is <Mono>completed</Mono>). Save the <Mono>complaint_id</Mono> you get back and show its{" "}
          <Mono>status</Mono> and <Mono>replies</Mono> to your customer.
        </p>
      </div>

      <Card id="cp-submit-order" className="scroll-mt-32">
        <CardHeader>
          <CardTitle className="text-lg">1. Submit a data order complaint</CardTitle>
          <div className="pt-1"><Endpoint method="POST" path="/api-complaints" /></div>
        </CardHeader>
        <CardContent className="space-y-5">
          <Labelled label="Body (JSON)">
            <FieldTable rows={orderFields} />
          </Labelled>
          <Labelled label="cURL"><Code>{orderCurl}</Code></Labelled>
          <Labelled label="JavaScript"><Code>{orderJs}</Code></Labelled>
          <Labelled label="PHP"><Code>{orderPhp}</Code></Labelled>
          <Labelled label="Python"><Code>{orderPython}</Code></Labelled>
          <Labelled label="Response 201 Created"><Code>{orderResponse}</Code></Labelled>
          <p className="text-sm text-muted-foreground">
            Sent again → <Mono>200</Mono> with <Mono>&quot;duplicate&quot;: true</Mono> and the same complaint.
          </p>
        </CardContent>
      </Card>

      <Card id="cp-submit-afa" className="scroll-mt-32">
        <CardHeader>
          <CardTitle className="text-lg">2. Submit an AFA registration complaint</CardTitle>
          <div className="pt-1"><Endpoint method="POST" path="/api-complaints" /></div>
        </CardHeader>
        <CardContent className="space-y-5">
          <FieldTable rows={afaFields} />
          <Labelled label="cURL"><Code>{afaCurl}</Code></Labelled>
          <p className="text-sm text-muted-foreground">
            Response <Mono>201</Mono>: same shape, with <Mono>&quot;type&quot;: &quot;afa&quot;</Mono>, <Mono>&quot;registration_id&quot;</Mono>,{" "}
            <Mono>&quot;dialed_1848&quot;</Mono> instead of the order fields.
          </p>
        </CardContent>
      </Card>

      <Card id="cp-check" className="scroll-mt-32">
        <CardHeader>
          <CardTitle className="text-lg">3. Check a complaint (status + replies)</CardTitle>
          <div className="pt-1"><Endpoint method="GET" path="/api-complaints?complaint_id=..." /></div>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Also: <Mono>?order_id=...</Mono> (the complaint for an order), <Mono>?registration_id=...</Mono> (latest report for an AFA
            registration), <Mono>?external_reference=...</Mono> (your ticket id).
          </p>
          <Labelled label="cURL"><Code>{checkCurl}</Code></Labelled>
          <Labelled label="Response 200"><Code>{checkResponse}</Code></Labelled>
          <div>
            <p className="mb-2 text-sm font-semibold">Status values</p>
            <div className="space-y-2">
              {statusValues.map((status) => (
                <div key={status.value} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
                  <span className="rounded bg-muted px-2 py-1 font-mono text-xs">{status.value}</span>
                  <span className="text-sm text-muted-foreground">({status.meaning})</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Delivery evidence</p>
            <p className="text-sm text-muted-foreground">
              When support confirms delivery, proof images are added to <Mono>evidence</Mono> (oldest first). <Mono>evidence</Mono> is{" "}
              <Mono>[]</Mono> when there is none. Show them to your customer, e.g. a &quot;View delivery evidence&quot; button. The
              links are permanent public image links.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card id="cp-respond" className="scroll-mt-32">
        <CardHeader>
          <CardTitle className="text-lg">4. Answer a question from support</CardTitle>
          <div className="pt-1"><Endpoint method="POST" path="/api-complaints" /></div>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            When a reply has <Mono>&quot;needs_your_response&quot;: true</Mono>, send the customer&apos;s answer (data order complaints):
          </p>
          <Labelled label="Body (JSON)"><Code>{respondBody}</Code></Labelled>
          <Labelled label="cURL"><Code>{respondCurl}</Code></Labelled>
          <p className="text-sm text-muted-foreground">
            Response <Mono>200</Mono> with the updated complaint. <Mono>409 NO_QUESTION_PENDING</Mono> if nothing is waiting for an answer.
          </p>
        </CardContent>
      </Card>

      <Card id="cp-list" className="scroll-mt-32">
        <CardHeader>
          <CardTitle className="text-lg">5. List your complaints</CardTitle>
          <div className="pt-1 break-all"><Endpoint method="GET" path="/api-complaints?type=all|order|afa&status=pending|in_progress|resolved&limit=20&before=CURSOR" /></div>
        </CardHeader>
        <CardContent className="space-y-5">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Newest first, <Mono>limit</Mono> 1–50 (default 20).</li>
            <li>
              Response includes <Mono>next_cursor</Mono>; pass it as <Mono>before</Mono> to get the next page (<Mono>null</Mono> = no more
              pages).
            </li>
          </ul>
          <Labelled label="cURL"><Code>{listCurl}</Code></Labelled>
        </CardContent>
      </Card>

      <Card id="cp-webhooks" className="scroll-mt-32">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Webhook className="h-5 w-5 text-purple-400" />
            6. Webhook events
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            If you have a webhook set up, you also receive (same signing as order events — <Mono>X-Webhook-Signature</Mono>):
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li><Mono>complaint.updated</Mono> — a data order complaint changed status or got a new reply</li>
            <li><Mono>afa_report.updated</Mono> — an AFA complaint changed status or got a reply</li>
          </ul>
          <Code>{webhookPayload}</Code>
          <p className="text-sm text-muted-foreground">
            <Mono>change</Mono> is <Mono>status</Mono>, <Mono>reply</Mono> or <Mono>evidence</Mono> (new proof added); the payload
            also has <Mono>evidence_count</Mono>. Webhooks do not include the reply text — call{" "}
            <Mono>GET /api-complaints?complaint_id=...</Mono> to read it.
          </p>
        </CardContent>
      </Card>

      <Card id="cp-errors" className="scroll-mt-32">
        <CardHeader><CardTitle className="text-lg">7. Errors</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">All errors:</p>
          <Code>{errorShape}</Code>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr><th className="px-3 py-2">HTTP</th><th className="px-3 py-2">error</th><th className="px-3 py-2">When</th></tr>
              </thead>
              <tbody>
                {errorRows.map((row) => (
                  <tr key={`${row.http}-${row.error}`} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-mono text-xs">{row.http}</td>
                    <td className="break-words px-3 py-2 font-mono text-xs">{row.error}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{row.when}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card id="cp-limits" className="scroll-mt-32">
        <CardHeader><CardTitle className="text-lg">8. Rate limits</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>20 complaint submissions per minute and 1,000 per day per API key</li>
            <li>60 complaint lookups per minute per API key</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Use webhooks instead of polling. If you poll, check open complaints at most every 5 minutes.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
