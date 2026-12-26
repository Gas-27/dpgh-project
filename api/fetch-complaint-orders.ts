import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hardenResponse, requireAdmin } from './_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  hardenResponse(res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  const orderIds = Array.isArray(req.body?.orderIds)
    ? req.body.orderIds.filter((id: unknown) => typeof id === 'string')
    : [];
  if (!orderIds.length) return res.status(200).json({ orders: [] });

  const baseColumns = 'id, network, size_gb, package_id, amount, status, order_status, fulfillment_status, created_at, updated_at, agent_store_id, subagent_store_id, customer_id, customer_number, fulfillment_provider';
  // Optional columns may not exist in every database; fall back so the endpoint never 500s because of them.
  const columnSets = [`${baseColumns}, purchase_provider, provider_attempts`, `${baseColumns}, purchase_provider`, baseColumns];
  let data: any[] | null = null;
  let error: { message: string } | null = null;
  for (const columns of columnSets) {
    const result = await auth.admin.from('orders').select(columns).in('id', orderIds.slice(0, 500));
    data = result.data as any[] | null;
    error = result.error;
    if (!error) break;
  }

  if (error) {
    console.error('[fetch-complaint-orders] error:', error.message);
    return res.status(500).json({ error: 'Unable to load order details' });
  }
  return res.status(200).json({ orders: data || [] });
}
