import { jsPDF } from 'jspdf';
import { configHash } from '../core/customization';
import { surfaces } from '../core/surfaces';
import { getVariant } from '../products/canopy';
import type { PriceQuote } from '../api/types';
import type { Layer, ProductConfiguration } from '../types/config';
import type { ProductDefinition } from '../types/product';

const INK: [number, number, number] = [20, 32, 43];
const MUTED: [number, number, number] = [110, 120, 132];
const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const usd = (n: number) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(2);

export interface PdfInput {
  product: ProductDefinition;
  config: ProductConfiguration;
  quote: PriceQuote;
  /** data URLs of the live 3D view from several sides (optional) */
  previews: string[];
}

/** Production summary: structured so an order webhook can attach it (file name + metadata carry the config id). */
export function buildProductionPdf({ product, config, quote, previews }: PdfInput): Blob {
  const variant = getVariant(product, config.variantId);
  const id = configHash(config);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  // built-in PDF fonts are WinAnsi only: map typographic feet/inch marks to ASCII
  const clean = (t: string | string[]): string | string[] => (Array.isArray(t) ? t.map((x) => clean(x) as string) : t.replace(/′/g, "'").replace(/″/g, '"').replace(/−/g, '-').replace(/×/g, 'x'));
  const rawText = doc.text.bind(doc);
  (doc as unknown as { text: (t: string | string[], ...a: unknown[]) => unknown }).text = (t, ...a) => (rawText as (...x: unknown[]) => unknown)(clean(t), ...a);
  const PW = 210, M = 14, CW = PW - 2 * M;
  let y = 0;

  doc.setProperties({ title: `Production summary ${id}`, subject: product.title, keywords: `${id}, ${quote.quoteId}, ${variant.sku}`, creator: 'Product configurator' });

  const footer = () => {
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
      doc.setPage(p); doc.setFontSize(8); doc.setTextColor(...MUTED);
      doc.text(`${id} · ${quote.quoteId} · schema v${config.schemaVersion}`, M, 288);
      doc.text(`Page ${p}/${n}`, PW - M, 288, { align: 'right' });
    }
  };
  const ensure = (h: number) => { if (y + h > 280) { doc.addPage(); y = M; } };
  const h2 = (t: string) => { ensure(14); y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK); doc.text(t, M, y); y += 2; doc.setDrawColor(...INK); doc.setLineWidth(0.4); doc.line(M, y, PW - M, y); y += 5; };
  const kv = (k: string, v: string) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...MUTED); doc.text(k, M, y); doc.setTextColor(...INK); doc.text(v, M + 42, y); y += 5.2; };

  // ── Page 1: header + order data
  doc.setFillColor(...INK); doc.rect(0, 0, PW, 30, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('Production summary', M, 14);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(product.title, M, 21);
  doc.setFont('courier', 'bold'); doc.setFontSize(13); doc.text(id, PW - M, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', PW - M, 21, { align: 'right' });
  y = 40;

  h2('Order');
  kv('Product', product.title);
  kv('Size', variant.label);
  kv('SKU / Shopify variant', `${variant.sku} / ${variant.shopifyVariantId}`);
  kv('Quantity', String(config.quantity));
  kv('Print method', 'Dye-sublimation, full-colour, 2-day production');
  for (const o of product.options) {
    const v = config.options[o.id];
    kv(o.label, o.type === 'toggle' ? (v ? 'Yes' : 'No') : o.choices?.find((c) => c.value === v)?.label ?? String(v));
  }
  kv('Price quote', `${quote.quoteId} (valid until ${quote.expiresAt.slice(0, 16).replace('T', ' ')})`);

  h2('Pricing');
  for (const l of quote.lines) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK);
    doc.text(l.label + (l.qty > 1 && l.kind !== 'discount' ? `  × ${l.qty}` : ''), M, y);
    doc.text(usd(l.amount), PW - M, y, { align: 'right' }); y += 5.2;
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.line(M, y - 2.5, PW - M, y - 2.5);
  doc.text(`Total (${config.quantity} × ${usd(quote.unitTotal)} less discounts)`, M, y + 2); doc.text(usd(quote.total), PW - M, y + 2, { align: 'right' }); y += 8;

  if (previews.length) {
    h2('3D preview');
    const w = (CW - 4) / 2, h = w * 0.72;
    previews.slice(0, 4).forEach((p, i) => {
      if (i % 2 === 0) ensure(h + 2);
      const x = M + (i % 2) * (w + 4);
      doc.addImage(p, 'JPEG', x, y, w, h);
      if (i % 2 === 1 || i === previews.length - 1) y += h + 3;
    });
  }

  // ── Sections
  h2('Print areas');
  const phys = (group: string) => variant.panelSizeIn[group];
  const blank = product.sections.filter((s) => { const c = config.sections[s.id]; return !c.layers.length && c.background.toLowerCase() === product.defaultBackground; });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
  if (blank.length) { doc.text(`Unprinted (plain white): ${blank.map((s) => `${s.group} ${s.label.toLowerCase()}`).join(', ')}`, M, y); y += 6; }

  for (const s of product.sections) {
    const c = config.sections[s.id];
    if (blank.includes(s)) continue;
    const p = phys(s.group);
    const imgW = s.group === 'valance' ? CW : 100, imgH = (imgW * p.h) / p.w;
    ensure(imgH + 16 + c.layers.length * 5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK);
    doc.text(`${s.group === 'valance' ? 'Valance' : 'Roof panel'} · ${s.label}`, M, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text(`${p.w}″ × ${p.h}″ (${Math.round(p.w * 25.4)} × ${Math.round(p.h * 25.4)} mm)${s.shape === 'triangle' ? ' · triangle, apex up' : ''}`, PW - M, y, { align: 'right' });
    y += 3;
    const cv = surfaces.get(s.id);
    if (cv) {
      doc.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', M, y, imgW, imgH);
      doc.setDrawColor(200, 205, 212); doc.setLineWidth(0.2); doc.rect(M, y, imgW, imgH);
    }
    if (s.group === 'roof') { // the layer table sits next to the (narrower) roof image
      let ty = y + 3;
      doc.setFontSize(8.5); doc.setTextColor(...INK);
      doc.setFillColor(...hex(c.background)); doc.setDrawColor(150); doc.rect(M + imgW + 6, ty - 3, 4, 4, 'FD');
      doc.text(`Background ${c.background.toUpperCase()}`, M + imgW + 12, ty);
      for (const l of c.layers) { ty += 5.5; doc.text(layerLine(l, p, config), M + imgW + 6, ty, { maxWidth: CW - imgW - 6 }); }
      y += imgH + 5;
    } else {
      y += imgH + 4;
      doc.setFontSize(8.5); doc.setTextColor(...INK);
      doc.setFillColor(...hex(c.background)); doc.setDrawColor(150); doc.rect(M, y - 3, 4, 4, 'FD');
      doc.text(`Background ${c.background.toUpperCase()}`, M + 6, y); y += 5;
      for (const l of c.layers) { ensure(6); doc.text('• ' + layerLine(l, p, config), M + 2, y, { maxWidth: CW - 4 }); y += 5; }
      y += 3;
    }
  }

  // ── Machine-readable appendix
  doc.addPage(); y = M;
  h2('Configuration data (JSON, assets by reference)');
  const compact = JSON.stringify({ ...config, assets: Object.fromEntries(Object.entries(config.assets).map(([k, a]) => [k, { name: a.name, w: a.width, h: a.height, url: a.url.startsWith('data:') ? '(embedded)' : a.url }])) }, null, 1);
  doc.setFont('courier', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...INK);
  for (const line of compact.split('\n')) { if (y > 280) { doc.addPage(); y = M; } doc.text(line.slice(0, 150), M, y); y += 2.8; }

  footer();
  return doc.output('blob');
}

function layerLine(l: Layer, p: { w: number; h: number }, cfg: ProductConfiguration): string {
  const at = `at ${(l.x * p.w).toFixed(1)}″ from left, ${(l.y * p.h).toFixed(1)}″ from top`;
  const size = `${(l.scale * p.h).toFixed(1)}″ ${l.type === 'text' ? 'type size' : 'tall'}`;
  const rot = l.rotation ? `, rotated ${Math.round(l.rotation)}°` : '';
  if (l.type === 'text') return `Text "${l.text.replace(/\n/g, ' / ')}" · ${l.fontFamily.split(',')[0]} ${l.fontWeight} · ${l.color.toUpperCase()} · ${size} · ${at}${rot}`;
  const a = cfg.assets[l.assetId];
  return `Image ${a?.name ?? l.assetId} (${a?.width}×${a?.height}px) · ${size} · ${at}${rot}`;
}
