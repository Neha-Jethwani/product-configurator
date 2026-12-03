import type { ProductDefinition } from '../types/product';

/** Panel sizes in inches. Ratios were measured from the GLB geometry so the 2D panel has the
 *  exact aspect ratio of the 3D surface it is wrapped on (no stretched text). */
const sizes = (sideFt: number, valanceRatio: number, roofRatio: number) => ({
  valance: { w: sideFt * 12, h: Math.round(sideFt * 12 * valanceRatio) },
  roof: { w: sideFt * 12, h: Math.round(sideFt * 12 * roofRatio) },
});
const model = (f: string) => `${import.meta.env.BASE_URL}models/${f}`;

export const canopy: ProductDefinition = {
  id: 'custom-canopy-tent',
  title: 'Custom Logo Canopy Tent',
  shopifyProductId: 9000000001,
  feeVariantId: 49000000099,
  mapper: 'canopy',
  defaultBackground: '#ffffff',
  groups: [
    { id: 'valance', label: 'Valances' },
    { id: 'roof', label: 'Roof panels' },
  ],
  sections: [
    { id: 'valance-front', label: 'Front', group: 'valance', shape: 'rect', side: 'front' },
    { id: 'valance-right', label: 'Right', group: 'valance', shape: 'rect', side: 'right' },
    { id: 'valance-back', label: 'Back', group: 'valance', shape: 'rect', side: 'back' },
    { id: 'valance-left', label: 'Left', group: 'valance', shape: 'rect', side: 'left' },
    { id: 'roof-front', label: 'Front', group: 'roof', shape: 'triangle', side: 'front' },
    { id: 'roof-right', label: 'Right', group: 'roof', shape: 'triangle', side: 'right' },
    { id: 'roof-back', label: 'Back', group: 'roof', shape: 'triangle', side: 'back' },
    { id: 'roof-left', label: 'Left', group: 'roof', shape: 'triangle', side: 'left' },
  ],
  variants: [
    { id: '5x5', label: '5′ × 5′', modelUrl: model('tent-5x5.glb'), valanceRatio: 0.3,
      panelSizeIn: sizes(5, 0.232, 0.731), sku: 'CANOPY-5X5', shopifyVariantId: 49000000001 },
    { id: '6.5x6.5', label: '6.5′ × 6.5′', modelUrl: model('tent-6.5x6.5.glb'), valanceRatio: 0.3,
      panelSizeIn: sizes(6.5, 0.244, 0.753), sku: 'CANOPY-6.5X6.5', shopifyVariantId: 49000000002 },
    { id: '8x8', label: '8′ × 8′', modelUrl: model('tent-8x8.glb'), valanceRatio: 0.28,
      panelSizeIn: sizes(8, 0.163, 0.634), sku: 'CANOPY-8X8', shopifyVariantId: 49000000003 },
  ],
  options: [
    { id: 'frameFinish', label: 'Frame finish', type: 'select', default: 'silver',
      choices: [{ value: 'silver', label: 'Silver', hex: '#c9ced3' }, { value: 'black', label: 'Black', hex: '#1b1d20' }] },
    { id: 'carryBag', label: 'Wheeled carry bag', type: 'toggle', default: false },
    { id: 'weightBags', label: 'Sand weight bags (×4)', type: 'toggle', default: false },
  ],
  swatches: ['#ffffff', '#111827', '#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d4ed8', '#0b2a5b', '#7c3aed', '#9ca3af'],
  fonts: [
    { label: 'Helvetica', family: 'Helvetica Neue, Arial, sans-serif' },
    { label: 'Impact', family: 'Impact, Haettenschweiler, sans-serif' },
    { label: 'Georgia', family: 'Georgia, serif' },
    { label: 'Trebuchet', family: 'Trebuchet MS, sans-serif' },
    { label: 'Courier', family: 'Courier New, monospace' },
  ],
};

export const getVariant = (p: ProductDefinition, id: string) => p.variants.find((v) => v.id === id) ?? p.variants[0];
