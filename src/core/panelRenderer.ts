import type { Layer, SectionConfig } from '../types/config';
import type { SectionDef, VariantDef } from '../types/product';

type ImageGetter = (assetId: string) => CanvasImageSource | undefined;

/** Pixel size of a panel's backing canvas (shared by the 2D editor and the 3D texture). */
export function panelPixelSize(variant: VariantDef, s: SectionDef) {
  const phys = variant.panelSizeIn[s.group];
  const W = s.group === 'valance' ? 2048 : 1024;
  return { W, H: Math.max(96, Math.round((W * phys.h) / phys.w)) };
}

const fontOf = (l: Extract<Layer, { type: 'text' }>, H: number) =>
  `${l.fontWeight} ${Math.max(4, l.scale * H)}px ${l.fontFamily}`;

/** Bounding box of a layer in panel pixels (unrotated, centred on layer.x/y). */
export function layerBox(ctx: CanvasRenderingContext2D, l: Layer, _W: number, H: number, getImg: ImageGetter) {
  if (l.type === 'image') {
    const h = l.scale * H;
    return { w: h * l.aspect, h, img: getImg(l.assetId) };
  }
  ctx.save();
  ctx.font = fontOf(l, H);
  const lines = l.text.split('\n');
  const w = Math.max(...lines.map((t) => ctx.measureText(t || ' ').width));
  ctx.restore();
  const lh = l.scale * H * 1.15;
  return { w, h: lh * lines.length, img: undefined };
}

export function drawPanel(ctx: CanvasRenderingContext2D, W: number, H: number, section: SectionConfig, getImg: ImageGetter) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = section.background;
  ctx.fillRect(0, 0, W, H);
  for (const l of section.layers) {
    ctx.save();
    ctx.translate(l.x * W, l.y * H);
    ctx.rotate((l.rotation * Math.PI) / 180);
    if (l.type === 'image') {
      const { w, h, img } = layerBox(ctx, l, W, H, getImg);
      if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.font = fontOf(l, H);
      ctx.fillStyle = l.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = l.text.split('\n');
      const lh = l.scale * H * 1.15;
      lines.forEach((t, i) => ctx.fillText(t, 0, (i - (lines.length - 1) / 2) * lh));
    }
    ctx.restore();
  }
}
