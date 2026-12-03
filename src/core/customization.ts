import type { ProductConfiguration } from '../types/config';
import type { ProductDefinition } from '../types/product';

export interface CustomizationSummary {
  printedSections: { id: string; group: string; textLayers: number; imageLayers: number }[];
  textLayers: number;
  imageLayers: number;
}

/** Reduces a full configuration to the facts a pricing engine needs (small, uploadable, stable). */
export function summarize(product: ProductDefinition, cfg: ProductConfiguration): CustomizationSummary {
  const printedSections = product.sections.flatMap((s) => {
    const sec = cfg.sections[s.id];
    if (!sec) return [];
    const textLayers = sec.layers.filter((l) => l.type === 'text').length;
    const imageLayers = sec.layers.length - textLayers;
    const printed = sec.layers.length > 0 || sec.background.toLowerCase() !== product.defaultBackground;
    return printed ? [{ id: s.id, group: s.group, textLayers, imageLayers }] : [];
  });
  return {
    printedSections,
    textLayers: printedSections.reduce((a, s) => a + s.textLayers, 0),
    imageLayers: printedSections.reduce((a, s) => a + s.imageLayers, 0),
  };
}

/** Short stable id derived from the config — used on the PDF, the cart line and the order. */
export function configHash(cfg: ProductConfiguration): string {
  const { assets: _assets, ...rest } = cfg;
  const s = JSON.stringify(rest);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'CFG-' + (h >>> 0).toString(36).toUpperCase().padStart(7, '0');
}
