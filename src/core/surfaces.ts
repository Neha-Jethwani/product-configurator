import type { SectionConfig } from '../types/config';
import type { ProductDefinition, VariantDef } from '../types/product';
import { getImage } from './assets';
import { drawPanel, panelPixelSize } from './panelRenderer';

/**
 * One offscreen canvas per configurable section. It is the single rendering of a panel:
 *  - the 2D editor blits it,
 *  - the 3D scene uses it as a CanvasTexture,
 *  - the PDF exports it.
 * Hence 2D <-> 3D can never drift apart.
 */
class Surfaces {
  private canvases = new Map<string, HTMLCanvasElement>();
  private listeners = new Set<(id: string) => void>();

  configure(product: ProductDefinition, variant: VariantDef) {
    for (const s of product.sections) {
      const { W, H } = panelPixelSize(variant, s);
      let c = this.canvases.get(s.id);
      if (!c) { c = document.createElement('canvas'); this.canvases.set(s.id, c); }
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    }
  }
  get(id: string) { return this.canvases.get(id)!; }
  render(id: string, section: SectionConfig) {
    const c = this.canvases.get(id);
    if (!c) return;
    drawPanel(c.getContext('2d')!, c.width, c.height, section, getImage);
    this.listeners.forEach((l) => l(id));
  }
  subscribe(fn: (id: string) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
}
export const surfaces = new Surfaces();
