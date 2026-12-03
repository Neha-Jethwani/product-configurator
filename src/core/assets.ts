import type { AssetRef } from '../types/config';

/** Runtime image cache. The config only stores AssetRefs (serialisable); pixels live here. */
const images = new Map<string, HTMLImageElement>();
const listeners = new Set<() => void>();

export const getImage = (id: string) => {
  const img = images.get(id);
  return img && img.complete && img.naturalWidth ? img : undefined;
};
export const onAssetLoaded = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function loadAsset(ref: AssetRef): Promise<void> {
  if (images.has(ref.id)) return Promise.resolve();
  const img = new Image();
  img.crossOrigin = 'anonymous';
  images.set(ref.id, img);
  return new Promise((resolve) => {
    img.onload = () => { listeners.forEach((l) => l()); resolve(); };
    img.onerror = () => resolve();
    img.src = ref.url;
  });
}

/** Reads a File into an AssetRef (downscaled so huge uploads don't blow up memory/GPU). */
export async function fileToAsset(file: File, maxDim = 2048): Promise<AssetRef> {
  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Unsupported image'));
    i.src = dataUrl;
  });
  let url = dataUrl, w = img.naturalWidth || 512, h = img.naturalHeight || 512;
  const k = Math.min(1, maxDim / Math.max(w, h));
  if (k < 1 && file.type !== 'image/svg+xml') {
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    url = c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92);
    w = c.width; h = c.height;
  }
  const id = `asset_${uid()}`;
  const ref: AssetRef = { id, name: file.name, mime: file.type || 'image/png', width: w, height: h, url };
  await loadAsset(ref);
  return ref;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 12);
