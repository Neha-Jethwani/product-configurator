// This file stands in for the CRM / pricing microservice. It has NO imports from the UI.
// Replace MockPricingClient with HttpPricingClient and delete this folder when a real API exists.
import type { PriceLine, PriceQuote, PriceRequest } from '../types';

const BASE_PRICE: Record<string, number> = { '5x5': 189, '6.5x6.5': 259, '8x8': 329 };
const RULES = {
  printedPanel: { valance: 18, roof: 34 } as Record<string, number>,
  imageArtworkSetup: 9, // per uploaded logo / image
  extraTextLayerAfter: 4, // text layers beyond this many (whole tent) cost extra
  extraTextLayer: 3,
  options: { frameBlack: 15, carryBag: 29, weightBags: 24 },
  volumeDiscount: [{ min: 10, pct: 0.15 }, { min: 5, pct: 0.1 }, { min: 2, pct: 0.05 }],
};
const money = (n: number) => Math.round(n * 100) / 100;

export function computeQuote(req: PriceRequest): PriceQuote {
  const lines: PriceLine[] = [];
  const base = BASE_PRICE[req.variantId] ?? BASE_PRICE['5x5'];
  lines.push({ code: 'BASE', label: `Canopy tent ${req.variantId.replace('x', '′ × ')}′`, qty: 1, unit: base, amount: base, kind: 'base' });

  const c = req.customization;
  for (const g of ['valance', 'roof']) {
    const n = c.printedSections.filter((s) => s.group === g).length;
    if (n) lines.push({ code: `PRINT_${g.toUpperCase()}`, label: `Dye-sub print · ${g} panels`, qty: n, unit: RULES.printedPanel[g], amount: n * RULES.printedPanel[g], kind: 'customization' });
  }
  if (c.imageLayers) lines.push({ code: 'ARTWORK', label: 'Logo / image artwork setup', qty: c.imageLayers, unit: RULES.imageArtworkSetup, amount: c.imageLayers * RULES.imageArtworkSetup, kind: 'customization' });
  const extraText = Math.max(0, c.textLayers - RULES.extraTextLayerAfter);
  if (extraText) lines.push({ code: 'EXTRA_TEXT', label: 'Additional text blocks', qty: extraText, unit: RULES.extraTextLayer, amount: extraText * RULES.extraTextLayer, kind: 'customization' });

  const o = req.options;
  if (o.frameFinish === 'black') lines.push({ code: 'FRAME_BLACK', label: 'Black powder-coated frame', qty: 1, unit: RULES.options.frameBlack, amount: RULES.options.frameBlack, kind: 'option' });
  if (o.carryBag) lines.push({ code: 'CARRY_BAG', label: 'Wheeled carry bag', qty: 1, unit: RULES.options.carryBag, amount: RULES.options.carryBag, kind: 'option' });
  if (o.weightBags) lines.push({ code: 'WEIGHTS', label: 'Sand weight bags ×4', qty: 1, unit: RULES.options.weightBags, amount: RULES.options.weightBags, kind: 'option' });

  const unitTotal = money(lines.reduce((a, l) => a + l.amount, 0));
  const customizationPerUnit = money(lines.filter((l) => l.kind === 'customization').reduce((a, l) => a + l.amount, 0));
  let total = money(unitTotal * req.quantity);
  const tier = RULES.volumeDiscount.find((t) => req.quantity >= t.min);
  if (tier) {
    const d = money(total * tier.pct);
    lines.push({ code: 'VOLUME', label: `Volume discount ${Math.round(tier.pct * 100)}% (${req.quantity} units)`, qty: 1, unit: -d, amount: -d, kind: 'discount' });
    total = money(total - d);
  }
  const quoteId = 'Q-' + Math.random().toString(36).slice(2, 10).toUpperCase();
  return {
    currency: 'USD', lines, unitTotal, customizationPerUnit, total, quoteId,
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    signature: 'mock-' + btoa(`${quoteId}:${total}`).slice(0, 16),
  };
}
