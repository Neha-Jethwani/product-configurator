import { computeQuote } from './mock/pricingEngine';
import type { PriceQuote, PriceRequest, PricingClient } from './types';

/** Talks to a real pricing/CRM service: POST {base}/pricing/quote  ->  PriceQuote */
export class HttpPricingClient implements PricingClient {
  constructor(private baseUrl: string) {}
  async quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote> {
    const r = await fetch(`${this.baseUrl}/pricing/quote`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req), signal,
    });
    if (!r.ok) throw new Error(`Pricing API ${r.status}`);
    return r.json();
  }
}

/** In-browser stand-in with realistic latency + abort support. */
export class MockPricingClient implements PricingClient {
  quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote> {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve(computeQuote(req)), 280);
      signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); });
    });
  }
}

const url = import.meta.env.VITE_PRICING_API_URL as string | undefined;
export const pricingClient: PricingClient = url ? new HttpPricingClient(url) : new MockPricingClient();
