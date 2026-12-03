/**
 * postMessage contract between the configurator (iframe) and the host page (e.g. Shopify theme).
 * Every message: { source: 'mvp-configurator', type, requestId?, payload? }
 *   iframe -> host : ready | change | add-to-cart
 *   host   -> iframe: set-config | get-config | cart-result
 */
import type { ProductConfiguration } from '../types/config';

export const SOURCE = 'mvp-configurator';
export const isEmbedded = typeof window !== 'undefined' && window.parent !== window;
export const embedFlag = typeof window !== 'undefined' && new URLSearchParams(location.search).get('embed') === '1';

/** Restrict who may talk to us: comma separated origins, '*' only for local demos. */
const allowed = (import.meta.env.VITE_ALLOWED_PARENT_ORIGINS as string | undefined)?.split(',').map((s) => s.trim()) ?? ['*'];
const parentOrigin = () => { try { return new URL(document.referrer).origin; } catch { return '*'; } };
const originOk = (o: string) => allowed.includes('*') || allowed.includes(o);

export function emit(type: string, payload?: unknown, requestId?: string) {
  if (!isEmbedded) return;
  window.parent.postMessage({ source: SOURCE, type, payload, requestId }, parentOrigin());
}

export function listen(handlers: Record<string, (payload: any, requestId?: string) => void>) {
  const fn = (e: MessageEvent) => {
    const d = e.data;
    if (!d || d.source !== SOURCE || !originOk(e.origin)) return;
    handlers[d.type]?.(d.payload, d.requestId);
  };
  window.addEventListener('message', fn);
  return () => window.removeEventListener('message', fn);
}

export const configChanged = (c: ProductConfiguration, total?: number) => emit('change', { config: stripAssets(c), total });
const stripAssets = (c: ProductConfiguration) => ({ ...c, assets: Object.fromEntries(Object.entries(c.assets).map(([k, a]) => [k, { ...a, url: a.url.startsWith('data:') ? '(local)' : a.url }])) });
