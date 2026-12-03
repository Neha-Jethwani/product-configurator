/**
 * Product-agnostic configuration schema. This is THE source of truth: the 2D editor,
 * the 3D preview, pricing, the PDF and the Shopify payload are all derived from it.
 * Coordinates are normalised (0..1) per panel so they survive resolution/size changes.
 */
export type SectionId = string;

export interface BaseLayer {
  id: string;
  /** centre of the layer, 0..1 of panel width / height (origin top-left) */
  x: number;
  y: number;
  /** degrees, clockwise */
  rotation: number;
  /** text: font size, image: height — both as a fraction of panel HEIGHT */
  scale: number;
}
export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontWeight: 400 | 700 | 900;
  color: string;
}
export interface ImageLayer extends BaseLayer {
  type: 'image';
  assetId: string;
  /** natural width / height */
  aspect: number;
}
export type Layer = TextLayer | ImageLayer;

export interface SectionConfig {
  background: string;
  layers: Layer[];
}

export interface AssetRef {
  id: string;
  name: string;
  mime: string;
  width: number;
  height: number;
  /** data: / blob: URL while local, https URL once uploaded through UploadService */
  url: string;
}

export type OptionValue = string | boolean;

export interface ProductConfiguration {
  schemaVersion: 1;
  productId: string;
  variantId: string;
  quantity: number;
  options: Record<string, OptionValue>;
  sections: Record<SectionId, SectionConfig>;
  assets: Record<string, AssetRef>;
}
