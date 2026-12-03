import { configHash } from '../core/customization';
import type { PriceQuote } from '../api/types';
import type { ProductConfiguration } from '../types/config';
import type { ProductDefinition, VariantDef } from '../types/product';
import { SOURCE, emit, isEmbedded, listen } from '../embed/bridge';

/** Exactly the body Shopify's AJAX Cart API (POST /cart/add.js) accepts. */
export interface CartPayload {
  items: { id: number; quantity: number; properties: Record<string, string> }[];
}
export interface Artifacts { previewUrl: string; pdfUrl: string; configUrl: string }

export function buildCartPayload(
  product: ProductDefinition, variant: VariantDef, config: ProductConfiguration, quote: PriceQuote, art: Artifacts,
): CartPayload {
  const id = configHash(config);
  const printed = Object.entries(config.sections)
    .filter(([, s]) => s.layers.length || s.background.toLowerCase() !== product.defaultBackground)
    .map(([k]) => k);
  // Properties prefixed with "_" are hidden at checkout but stored on the order line (visible in admin / webhooks).
  const properties: Record<string, string> = {
    'Size': variant.label,
    'Print areas': printed.join(', ') || 'none',
    'Configuration ID': id,
    '_configuration': JSON.stringify(config),
    '_config_url': art.configUrl,
    '_preview_url': art.previewUrl,
    '_production_pdf_url': art.pdfUrl,
    '_quote_id': quote.quoteId,
    '_quote_signature': quote.signature,
  };
  const items: CartPayload['items'] = [{ id: variant.shopifyVariantId, quantity: config.quantity, properties }];
  // Dynamic price: a hidden $0.01 "customisation fee" variant, quantity = fee in cents.
  // (Alternative for Shopify Plus: send only the main item and let a Cart Transform Function re-price it
  //  from _quote_id — see README.)
  const feeCents = Math.round(quote.customizationPerUnit * 100 * config.quantity);
  if (feeCents > 0) items.push({ id: product.feeVariantId, quantity: feeCents, properties: { '_fee_for': id, '_quote_id': quote.quoteId } });
  return { items };
}

export interface CartTarget { addToCart(p: CartPayload): Promise<{ ok: boolean; note?: string }> }

/** Theme-hosted (same origin as the store): call the Ajax Cart API directly. */
export const ajaxCart: CartTarget = {
  async addToCart(p) {
    const r = await fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    if (!r.ok) throw new Error(`Shopify cart ${r.status}`);
    return { ok: true };
  },
};

/** Embedded via iframe: the host page owns the cart session, so we ask it to add the items. */
export const parentCart: CartTarget = {
  addToCart(p) {
    return new Promise((resolve, reject) => {
      const requestId = Math.random().toString(36).slice(2);
      const off = listen({ 'cart-result': (res, rid) => { if (rid !== requestId) return; off(); clearTimeout(t); res?.ok ? resolve(res) : reject(new Error(res?.error ?? 'Cart rejected')); } });
      const t = setTimeout(() => { off(); reject(new Error('Host page did not answer')); }, 10000);
      emit('add-to-cart', p, requestId);
    });
  },
};

/** Stand-alone demo: nothing to talk to, so keep a fake cart in localStorage. */
export const mockCart: CartTarget = {
  async addToCart(p) {
    await new Promise((r) => setTimeout(r, 400));
    try {
      const cart = JSON.parse(localStorage.getItem('mock-cart') ?? '[]');
      localStorage.setItem('mock-cart', JSON.stringify([...cart, ...p.items.map((i) => ({ ...i, properties: { ...i.properties, _configuration: '(omitted)' } }))]));
    } catch { /* storage may be blocked in iframes */ }
    return { ok: true, note: 'Mock cart (no Shopify store connected)' };
  },
};

const mode = import.meta.env.VITE_CART_MODE as 'mock' | 'parent' | 'ajax' | undefined;
export const cartTarget: CartTarget = mode === 'ajax' ? ajaxCart : mode === 'mock' ? mockCart : mode === 'parent' || isEmbedded ? parentCart : mockCart;
export { SOURCE };
