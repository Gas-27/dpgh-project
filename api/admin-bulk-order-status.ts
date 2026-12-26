import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hardenResponse, requireAdmin } from './_lib/auth.js';

// "failed" and "refunded" are deliberately not bulk targets: a manual move to failed triggers
// storefront refunds, which this endpoint does not perform. Use the delivery status tool for those.
const ALLOWED_STATUSES = ['pending', 'processing', 'waiting', 'in-queue', 'processed', 'completed', 'delivered'];
const FINAL_STATUSES = ['completed', 'delivered', 'failed', 'refunded', 'processed'];
const MAX_NUMBERS = 20000;
const CHUNK = 200;
const LOOKUP_CHUNK = 100;

export const config = { maxDuration: 60 };
const ORDER_COLUMNS = 'id,customer_number,network,order_status,fulfillment_status,status,refunded_amount,created_at';
// Money-sensitive states are never rewritten by a bulk run, whatever the filter says.
const PROTECTED_STATUSES = ['failed', 'refunded'];

const NETWORK_ALIASES: Record<string, string[]> = {
  mtn: ['mtn', 'mtn_4g', 'mtn_data'],
  mtn_express: ['mtn_express', 'mtn-express', 'mtnexpress'],
  telecel: ['telecel', 'vodafone'],
  airteltigo: ['airteltigo', 'airtel_tigo', 'airtel-tigo', 'airtel', 'tigo'],
  mtn_special: ['mtn_special', 'mtn-special'],
  telecel_special: ['telecel_special', 'telecel-special'],
};

export function normalizePhone(value: unknown): string | null {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.startsWith('00233')) digits = digits.slice(5);
  else if (digits.startsWith('233')) digits = digits.slice(3);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  return /^\d{9}$/.test(digits) ? `0${digits}` : null;
}

const phoneVariants = (local: string) => [local, `233${local.slice(1)}`, `+233${local.slice(1)}`];
const statusOf = (o: { order_status?: string | null; fulfillment_status?: string | null }) =>
  String(o.order_status || o.fulfillment_status || 'pending').trim().toLowerCase();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  hardenResponse(res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const auth = await requireAdmin(req, res);
  if (!auth) return;
  if (auth.role !== 'admin') return res.status(403).json({ error: 'Only full administrators can run bulk status updates' });

  const body = req.body || {};
  const action = body.action === 'apply' ? 'apply' : 'preview';
  const targetStatus = String(body.targetStatus || '').trim().toLowerCase();
  const mode: 'all' | 'latest' | 'oldest' = ['latest', 'oldest'].includes(body.mode) ? body.mode : 'all';
  const rawNumbers: unknown[] = Array.isArray(body.numbers) ? body.numbers : [];
  const filters = body.filters || {};

  if (!ALLOWED_STATUSES.includes(targetStatus)) return res.status(400).json({ error: 'Invalid target status' });
  if (rawNumbers.length === 0) return res.status(400).json({ error: 'No phone numbers provided' });
  if (rawNumbers.length > MAX_NUMBERS) return res.status(400).json({ error: `Too many numbers (max ${MAX_NUMBERS})` });

  const fromStatuses: string[] = (Array.isArray(filters.statuses) ? filters.statuses : []).map((s: unknown) => String(s).toLowerCase());
  const networkValues = filters.network && filters.network !== 'all' ? NETWORK_ALIASES[String(filters.network)] : null;
  if (filters.network && filters.network !== 'all' && !networkValues) return res.status(400).json({ error: 'Invalid network filter' });
  const fromDate = filters.from ? new Date(String(filters.from)) : null;
  const toDate = filters.to ? new Date(String(filters.to)) : null;
  if ((fromDate && isNaN(fromDate.getTime())) || (toDate && isNaN(toDate.getTime()))) return res.status(400).json({ error: 'Invalid date filter' });

  const invalid: string[] = [];
  const unique = new Set<string>();
  let duplicates = 0;
  for (const raw of rawNumbers) {
    const phone = normalizePhone(raw);
    if (!phone) { invalid.push(String(raw).slice(0, 40)); continue; }
    if (unique.has(phone)) { duplicates += 1; continue; }
    unique.add(phone);
  }
  const phones = [...unique];

  try {
    const byPhone = new Map<string, { id: string; customer_number: string; network: string | null; status: string; created_at: string }[]>();
    for (let i = 0; i < phones.length; i += LOOKUP_CHUNK) {
      const chunk = phones.slice(i, i + LOOKUP_CHUNK);
      let q = auth.admin.from('orders').select(ORDER_COLUMNS).in('customer_number', chunk.flatMap(phoneVariants)).order('created_at', { ascending: false }).limit(5000);
      if (networkValues) q = q.in('network', networkValues);
      if (fromDate) q = q.gte('created_at', fromDate.toISOString());
      if (toDate) q = q.lte('created_at', toDate.toISOString());
      const { data, error } = await q;
      if (error) throw error;
      for (const o of data || []) {
        const phone = normalizePhone(o.customer_number);
        if (!phone) continue;
        const status = statusOf(o);
        const paymentStatus = String(o.status || '').trim().toLowerCase();
        const fulfillment = String(o.fulfillment_status || '').trim().toLowerCase();
        if (
          PROTECTED_STATUSES.includes(status) || PROTECTED_STATUSES.includes(fulfillment) ||
          PROTECTED_STATUSES.includes(paymentStatus) || Number(o.refunded_amount || 0) > 0
        ) continue;
        if (fromStatuses.length && !fromStatuses.includes(status)) continue;
        if (!fromStatuses.length && FINAL_STATUSES.includes(status)) continue;
        const list = byPhone.get(phone) || [];
        list.push({ id: o.id, customer_number: phone, network: o.network, status, created_at: o.created_at });
        byPhone.set(phone, list);
      }
    }

    const rows = phones.map((phone) => {
      const orders = byPhone.get(phone) || [];
      const chosen = mode === 'latest' ? orders.slice(0, 1) : mode === 'oldest' ? orders.slice(-1) : orders;
      return { phone, matchCount: orders.length, statuses: [...new Set(orders.map((o) => o.status))], chosenIds: chosen.map((o) => o.id) };
    });
    const notFound = rows.filter((r) => r.matchCount === 0).map((r) => r.phone);
    const matchedRows = rows.filter((r) => r.matchCount > 0);
    const orderIds = [...new Set(matchedRows.flatMap((r) => r.chosenIds))];

    const summary = {
      submitted: rawNumbers.length,
      invalid: invalid.length,
      duplicatesRemoved: duplicates,
      unique: phones.length,
      matchedNumbers: matchedRows.length,
      notFound: notFound.length,
      ordersToChange: orderIds.length,
    };

    if (action === 'preview') {
      return res.status(200).json({
        success: true,
        summary,
        invalid,
        notFound,
        rows: matchedRows.slice(0, 500).map(({ chosenIds: _c, ...r }) => r),
        rowsTruncated: matchedRows.length > 500,
      });
    }

    const updatedAt = new Date().toISOString();
    let updated = 0;
    let skipped = 0;
    const failedIds: string[] = [];
    const changedIds: string[] = [];
    for (let i = 0; i < orderIds.length; i += CHUNK) {
      const chunk = orderIds.slice(i, i + CHUNK);
      // Idempotent: only rows not already at the target status are written.
      const { data, error } = await auth.admin
        .from('orders')
        .update({ fulfillment_status: targetStatus, order_status: targetStatus, updated_at: updatedAt })
        .in('id', chunk)
        .or(`order_status.is.null,order_status.neq.${targetStatus},fulfillment_status.is.null,fulfillment_status.neq.${targetStatus}`)
        .select('id');
      if (error) { failedIds.push(...chunk); continue; }
      const ids = (data || []).map((r: { id: string }) => r.id);
      changedIds.push(...ids);
      updated += ids.length;
      skipped += chunk.length - ids.length;
    }

    const counts = { ...summary, updated, skipped, failed: failedIds.length };
    const { error: auditError } = await auth.admin.from('bulk_order_status_runs').insert({
      admin_id: auth.user.id,
      admin_email: auth.user.email ?? null,
      target_status: targetStatus,
      mode,
      filters: { statuses: fromStatuses, network: filters.network ?? 'all', from: filters.from ?? null, to: filters.to ?? null },
      counts,
      order_ids: changedIds,
    });

    if (auditError) console.error('[admin-bulk-order-status] audit insert failed:', auditError.message);

    return res.status(200).json({ success: true, summary: counts, notFound, invalid, failedIds, auditLogged: !auditError });
  } catch (err: any) {
    console.error('[admin-bulk-order-status] error:', err?.message);
    return res.status(500).json({ error: 'Bulk update failed. Please try again.' });
  }
}
