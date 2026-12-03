import type { CustomizationSummary } from '../core/customization';
import type { OptionValue } from '../types/config';

export interface PriceRequest {
  productId: string;
  variantId: string;
  quantity: number;
  options: Record<string, OptionValue>;
  customization: CustomizationSummary;
}
export interface PriceLine {
  code: string;
  label: string;
  qty: number;
  unit: number;
  amount: number;
  kind: 'base' | 'customization' | 'option' | 'discount';
}
export interface PriceQuote {
  currency: 'USD';
  lines: PriceLine[];
  /** price of one tent incl. customisation + options, before quantity discount */
  unitTotal: number;
  /** customisation-only part per unit (what Shopify gets as the dynamic fee) */
  customizationPerUnit: number;
  total: number;
  quoteId: string;
  expiresAt: string;
  /** server-side HMAC in a real backend; lets a Shopify Function / webhook verify the price */
  signature: string;
}
export interface PricingClient {
  quote(req: PriceRequest, signal?: AbortSignal): Promise<PriceQuote>;
}
