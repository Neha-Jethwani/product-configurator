import { useState } from 'react';
import type { PriceQuote } from '../api/types';
import { uploadService } from '../api/uploadService';
import { getVariant } from '../products/canopy';
import { product, useConfigStore } from '../store/configStore';
import { captureViews } from '../three/previewCapture';
import { configHash } from '../core/customization';
import type { ProductConfiguration } from '../types/config';
import { buildCartPayload, cartTarget, type CartPayload } from './cart';
import { emit } from '../embed/bridge';

const dataUrlToBlob = async (u: string) => (await fetch(u)).blob();

/** jsPDF (~120 kB gz) is only fetched when a PDF is actually needed. */
export async function makePdf(quote: PriceQuote, config: ProductConfiguration) {
  const previews = (['front', 'right', 'back', 'left'] as const).map((side) => captureViews({ side })).filter(Boolean) as string[];
  const { buildProductionPdf } = await import('../pdf/productionPdf');
  return buildProductionPdf({ product, config, quote, previews });
}

export function useCheckout() {
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<{ payload: CartPayload; pdfUrl: string; previewUrl: string } | null>(null);

  async function addToCart(quote: PriceQuote) {
    setStatus('working'); setMessage('Rendering preview & production PDF…');
    try {
      const cfg = useConfigStore.getState().config;
      const variant = getVariant(product, cfg.variantId);
      const id = configHash(cfg);
      const pdf = await makePdf(quote, cfg);
      const preview = captureViews();
      setMessage('Uploading artwork…');
      // 1. upload every user asset and swap local data: URLs for hosted URLs
      const assets = Object.fromEntries(await Promise.all(Object.entries(cfg.assets).map(async ([k, a]) => {
        const { url } = await uploadService.upload(await dataUrlToBlob(a.url), a.name);
        return [k, { ...a, url }] as const;
      })));
      const hostedCfg: ProductConfiguration = { ...cfg, assets };
      const [pdfUp, prevUp, cfgUp] = await Promise.all([
        uploadService.upload(pdf, `${id}.pdf`),
        preview ? uploadService.upload(await dataUrlToBlob(preview), `${id}.jpg`) : Promise.resolve({ url: '' }),
        uploadService.upload(new Blob([JSON.stringify(hostedCfg)], { type: 'application/json' }), `${id}.json`),
      ]);
      setMessage('Adding to cart…');
      const payload = buildCartPayload(product, variant, hostedCfg, quote, { previewUrl: prevUp.url, pdfUrl: pdfUp.url, configUrl: cfgUp.url });
      const res = await cartTarget.addToCart(payload);
      emit('added', { configId: id });
      setResult({ payload, pdfUrl: pdfUp.url, previewUrl: prevUp.url });
      setMessage(res.note ?? 'Added to cart'); setStatus('done');
    } catch (e: any) { setMessage(e.message ?? 'Something went wrong'); setStatus('error'); }
  }
  return { status, message, result, addToCart, reset: () => { setStatus('idle'); setResult(null); } };
}
