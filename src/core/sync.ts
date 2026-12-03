import { getVariant } from '../products/canopy';
import { product, useConfigStore } from '../store/configStore';
import { loadAsset, onAssetLoaded } from './assets';
import { surfaces } from './surfaces';

/** Wires the store to the shared panel canvases. Only changed sections are re-rendered. */
export function startSync() {
  const renderAll = () => {
    const { config } = useConfigStore.getState();
    for (const s of product.sections) surfaces.render(s.id, config.sections[s.id]);
  };
  const boot = () => {
    const { config } = useConfigStore.getState();
    surfaces.configure(product, getVariant(product, config.variantId));
    Object.values(config.assets).forEach((a) => void loadAsset(a));
    renderAll();
  };
  boot();
  onAssetLoaded(renderAll);
  return useConfigStore.subscribe((s, prev) => {
    if (s.config.variantId !== prev.config.variantId) { boot(); return; }
    if (s.config.assets !== prev.config.assets) Object.values(s.config.assets).forEach((a) => void loadAsset(a));
    for (const sec of product.sections) {
      if (s.config.sections[sec.id] !== prev.config.sections[sec.id]) surfaces.render(sec.id, s.config.sections[sec.id]);
    }
  });
}
