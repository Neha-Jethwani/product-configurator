import type { OptionValue } from './config';

export type PanelShape = 'rect' | 'triangle';

export interface SectionDef {
  id: string;
  label: string;
  group: string;
  shape: PanelShape;
  /** which side of the model it belongs to — used by the mesh mapper */
  side: 'front' | 'back' | 'left' | 'right';
}

export interface VariantDef {
  id: string;
  label: string;
  /** physical size in inches of each section group, used for production specs + canvas aspect */
  panelSizeIn: Record<string, { w: number; h: number }>;
  modelUrl: string;
  /** fraction of model height (from the lowest vertex) that belongs to the valance band */
  valanceRatio: number;
  sku: string;
  shopifyVariantId: number;
}

export interface OptionDef {
  id: string;
  label: string;
  type: 'select' | 'toggle';
  default: OptionValue;
  choices?: { value: string; label: string; hex?: string }[];
}

/** Everything product-specific lives in one declarative object -> new product = new file. */
export interface ProductDefinition {
  id: string;
  title: string;
  shopifyProductId: number;
  /** hidden $0.01 variant used to carry dynamic customisation fees through the cart */
  feeVariantId: number;
  variants: VariantDef[];
  sections: SectionDef[];
  groups: { id: string; label: string }[];
  options: OptionDef[];
  swatches: string[];
  fonts: { label: string; family: string }[];
  defaultBackground: string;
  /** strategy key resolved by the 3D layer */
  mapper: 'canopy';
}
