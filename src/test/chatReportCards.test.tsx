import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrackingBubble } from '../components/ChatBot';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/public-client', () => ({ publicSupabase: { rpc } }));

const id = '00000000-0000-4000-8000-000000000001';
const tracking = {
  found: true,
  count: 1,
  orders: [{ order_id: id, date: 'test', status: 'delivered', network: 'MTN', package: 'Test bundle', amount: 'GHS 4', recipient: '0000000000', refunded: false, can_report: true }],
};

function renderTracking(status: string, reported: boolean) {
  rpc.mockImplementation((name: string) => Promise.resolve({
    data: name === 'search_orders_public'
      ? [{ id, order_status: status, status: 'paid', network: 'mtn' }]
      : reported ? [{ order_id: id }] : [],
    error: null,
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><TrackingBubble data={tracking} onReport={vi.fn()} /></QueryClientProvider>);
}

afterEach(() => { cleanup(); rpc.mockReset(); });

describe('chat report cards', () => {
  it('shows an existing report instead of offering another', async () => {
    renderTracking('delivered', true);
    expect(await screen.findByText('Already reported')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Report' })).not.toBeInTheDocument();
  });

  it('refreshes a saved delivered card when the order is processing', async () => {
    renderTracking('processing', false);
    await waitFor(() => expect(screen.getByText('Processing')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Report' })).not.toBeInTheDocument();
  });

  it('offers reporting for an unreported delivered order', async () => {
    renderTracking('delivered', false);
    expect(await screen.findByRole('button', { name: 'Report' })).toBeInTheDocument();
  });
});
