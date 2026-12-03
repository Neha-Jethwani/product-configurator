import { create } from 'zustand';
import { canopy } from '../products/canopy';
import type { Layer, OptionValue, ProductConfiguration, SectionConfig, TextLayer } from '../types/config';
import type { ProductDefinition } from '../types/product';
import { fileToAsset, uid } from '../core/assets';

export const product: ProductDefinition = canopy;

export function createDefaultConfiguration(p: ProductDefinition): ProductConfiguration {
  const sections: ProductConfiguration['sections'] = {};
  for (const s of p.sections) {
    sections[s.id] = { background: p.defaultBackground, layers: [] };
  }
  // A small demo so the preview is not empty on first load.
  for (const s of p.sections.filter((x) => x.group === 'roof')) sections[s.id].background = '#1d4ed8';
  for (const id of ['valance-front', 'valance-back']) {
    sections[id].layers.push({
      id: uid(), type: 'text', text: 'YOUR LOGO HERE', x: 0.5, y: 0.5, rotation: 0, scale: 0.36,
      fontFamily: p.fonts[1].family, fontWeight: 400, color: '#1d4ed8',
    });
  }
  return {
    schemaVersion: 1, productId: p.id, variantId: p.variants[0].id, quantity: 1,
    options: Object.fromEntries(p.options.map((o) => [o.id, o.default])),
    sections, assets: {},
  };
}

interface State {
  config: ProductConfiguration;
  selectedSection: string;
  selectedLayer: string | null;
  mobileView: '3d' | 'design' | 'order';
  select: (section: string, layer?: string | null) => void;
  selectLayer: (id: string | null) => void;
  setMobileView: (v: State['mobileView']) => void;
  setVariant: (id: string) => void;
  setOption: (id: string, v: OptionValue) => void;
  setQuantity: (q: number) => void;
  setBackground: (sectionId: string, color: string, all?: boolean) => void;
  addText: (sectionId: string) => void;
  addImage: (sectionId: string, file: File) => Promise<void>;
  updateLayer: (sectionId: string, layerId: string, patch: Partial<Layer>) => void;
  removeLayer: (sectionId: string, layerId: string) => void;
  duplicateLayer: (sectionId: string, layerId: string) => void;
  copySection: (from: string, to: string[]) => void;
  loadConfiguration: (c: ProductConfiguration) => void;
}

const patchSection = (cfg: ProductConfiguration, id: string, fn: (s: SectionConfig) => SectionConfig) => ({
  ...cfg, sections: { ...cfg.sections, [id]: fn(cfg.sections[id]) },
});

export const useConfigStore = create<State>((set, get) => ({
  config: createDefaultConfiguration(product),
  selectedSection: 'valance-front',
  selectedLayer: null,
  mobileView: 'design',
  select: (section, layer = null) => set({ selectedSection: section, selectedLayer: layer }),
  selectLayer: (id) => set({ selectedLayer: id }),
  setMobileView: (mobileView) => set({ mobileView }),
  setVariant: (variantId) => set((s) => ({ config: { ...s.config, variantId } })),
  setOption: (id, v) => set((s) => ({ config: { ...s.config, options: { ...s.config.options, [id]: v } } })),
  setQuantity: (q) => set((s) => ({ config: { ...s.config, quantity: Math.max(1, Math.min(500, Math.round(q) || 1)) } })),
  setBackground: (sectionId, color, all) =>
    set((s) => {
      let cfg = s.config;
      const group = product.sections.find((x) => x.id === sectionId)!.group;
      const targets = all ? product.sections.filter((x) => x.group === group).map((x) => x.id) : [sectionId];
      for (const id of targets) cfg = patchSection(cfg, id, (sec) => ({ ...sec, background: color }));
      return { config: cfg };
    }),
  addText: (sectionId) => {
    const group = product.sections.find((x) => x.id === sectionId)!.group;
    const layer: TextLayer = {
      id: uid(), type: 'text', text: 'Your text', x: 0.5, y: group === 'roof' ? 0.75 : 0.5, rotation: 0, scale: group === 'roof' ? 0.1 : 0.34,
      fontFamily: product.fonts[0].family, fontWeight: 700, color: '#111827',
    };
    set((s) => ({
      config: patchSection(s.config, sectionId, (sec) => ({ ...sec, layers: [...sec.layers, layer] })),
      selectedLayer: layer.id,
    }));
  },
  addImage: async (sectionId, file) => {
    const asset = await fileToAsset(file);
    const group = product.sections.find((x) => x.id === sectionId)!.group;
    const layer: Layer = { id: uid(), type: 'image', assetId: asset.id, aspect: asset.width / asset.height, x: 0.5, y: group === 'roof' ? 0.72 : 0.5, rotation: 0, scale: group === 'roof' ? 0.3 : 0.7 };
    set((s) => ({
      config: {
        ...patchSection(s.config, sectionId, (sec) => ({ ...sec, layers: [...sec.layers, layer] })),
        assets: { ...s.config.assets, [asset.id]: asset },
      },
      selectedLayer: layer.id,
    }));
  },
  updateLayer: (sectionId, layerId, patch) =>
    set((s) => ({
      config: patchSection(s.config, sectionId, (sec) => ({
        ...sec, layers: sec.layers.map((l) => (l.id === layerId ? ({ ...l, ...patch } as Layer) : l)),
      })),
    })),
  removeLayer: (sectionId, layerId) =>
    set((s) => ({
      config: patchSection(s.config, sectionId, (sec) => ({ ...sec, layers: sec.layers.filter((l) => l.id !== layerId) })),
      selectedLayer: s.selectedLayer === layerId ? null : s.selectedLayer,
    })),
  duplicateLayer: (sectionId, layerId) => {
    const src = get().config.sections[sectionId].layers.find((l) => l.id === layerId);
    if (!src) return;
    const copy = { ...src, id: uid(), x: Math.min(0.95, src.x + 0.04), y: Math.min(0.95, src.y + 0.06) } as Layer;
    set((s) => ({
      config: patchSection(s.config, sectionId, (sec) => ({ ...sec, layers: [...sec.layers, copy] })),
      selectedLayer: copy.id,
    }));
  },
  copySection: (from, to) =>
    set((s) => {
      let cfg = s.config;
      const src = cfg.sections[from];
      for (const id of to) cfg = patchSection(cfg, id, () => ({ background: src.background, layers: src.layers.map((l) => ({ ...l, id: uid() })) }));
      return { config: cfg };
    }),
  loadConfiguration: (config) => set({ config, selectedLayer: null }),
}));
