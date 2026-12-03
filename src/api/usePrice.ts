import { useEffect, useState } from 'react';
import { summarize } from '../core/customization';
import { product, useConfigStore } from '../store/configStore';
import { pricingClient } from './pricingClient';
import type { PriceQuote } from './types';

/** Debounced, abortable quote for the current configuration. The UI never computes prices itself. */
export function usePrice() {
  const config = useConfigStore((s) => s.config);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Only the inputs that matter for price — moving a logo must not trigger a re-quote.
  const summary = summarize(product, config);
  const key = JSON.stringify([config.variantId, config.quantity, config.options, summary]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      pricingClient
        .quote({ productId: config.productId, variantId: config.variantId, quantity: config.quantity, options: config.options, customization: summary }, ctrl.signal)
        .then((q) => { setQuote(q); setError(null); setLoading(false); })
        .catch((e) => { if (e.name !== 'AbortError') { setError(e.message); setLoading(false); } });
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { quote, loading, error };
}
