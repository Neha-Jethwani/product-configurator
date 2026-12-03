import { useCallback, useEffect, useRef, useState } from 'react';
import { getImage } from '../core/assets';
import { layerBox } from '../core/panelRenderer';
import { surfaces } from '../core/surfaces';
import { getVariant } from '../products/canopy';
import { product, useConfigStore } from '../store/configStore';
import type { Layer } from '../types/config';

type Drag =
  | { mode: 'move' | 'scale' | 'rotate'; layerId: string; px: number; py: number; start: Layer; cx: number; cy: number }
  | null;

const ACCENT = '#2b50ff';

/** Local-space box of a layer + handle positions (in panel px), used by both paint and hit-testing. */
function geometry(ctx: CanvasRenderingContext2D, l: Layer, W: number, H: number, u: number) {
  const b = layerBox(ctx, l, W, H, getImage);
  return { ...b, cx: l.x * W, cy: l.y * H, rot: (l.rotation * Math.PI) / 180, rotHandleY: -b.h / 2 - 26 * u };
}
const toLocal = (g: { cx: number; cy: number; rot: number }, x: number, y: number) => {
  const dx = x - g.cx, dy = y - g.cy, c = Math.cos(-g.rot), s = Math.sin(-g.rot);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
};

export default function Editor2D() {
  const sectionId = useConfigStore((s) => s.selectedSection);
  const selectedLayer = useConfigStore((s) => s.selectedLayer);
  const section = useConfigStore((s) => s.config.sections[s.selectedSection]);
  const variantId = useConfigStore((s) => s.config.variantId);
  const { selectLayer, updateLayer, removeLayer, addImage } = useConfigStore.getState();
  const def = product.sections.find((s) => s.id === sectionId)!;
  const phys = getVariant(product, variantId).panelSizeIn[def.group];

  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag>(null);
  const [guides, setGuides] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const latest = useRef({ section, selectedLayer, guides, def });
  latest.current = { section, selectedLayer, guides, def };

  const paint = useCallback(() => {
    const cv = ref.current, src = surfaces.get(latest.current.def.id);
    if (!cv || !src) return;
    if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
    const ctx = cv.getContext('2d')!;
    const { width: W, height: H } = cv;
    const u = W / 900; // keeps overlay strokes a constant on-screen size
    const { section: sec, selectedLayer: sel, guides: gd, def: d } = latest.current;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(src, 0, 0);

    ctx.save();
    if (d.shape === 'triangle') { // area outside the sewn triangle is never visible on the tent
      ctx.fillStyle = 'rgba(15,23,42,.62)';
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(0, H); ctx.lineTo(W / 2, 0); ctx.lineTo(W, H); ctx.closePath();
      ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W / 2, 0); ctx.lineTo(W, H); ctx.stroke();
    } else {
      ctx.setLineDash([6 * u, 5 * u]); ctx.strokeStyle = 'rgba(15,23,42,.35)'; ctx.lineWidth = 1 * u;
      const m = Math.min(W, H) * 0.06; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m); // safe zone
    }
    ctx.restore();

    ctx.save(); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1 * u; ctx.setLineDash([4 * u, 4 * u]);
    if (gd.x) { ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); }
    if (gd.y) { ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke(); }
    ctx.restore();

    const layer = sec.layers.find((l) => l.id === sel);
    if (layer) {
      const g = geometry(ctx, layer, W, H, u);
      ctx.save(); ctx.translate(g.cx, g.cy); ctx.rotate(g.rot);
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.6 * u;
      ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      ctx.beginPath(); ctx.moveTo(0, -g.h / 2); ctx.lineTo(0, g.rotHandleY); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, g.rotHandleY, 6 * u, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillRect(g.w / 2 - 6 * u, g.h / 2 - 6 * u, 12 * u, 12 * u);
      ctx.strokeRect(g.w / 2 - 6 * u, g.h / 2 - 6 * u, 12 * u, 12 * u);
      ctx.restore();
    }
  }, []);

  useEffect(() => { paint(); }, [paint, section, selectedLayer, guides, sectionId, variantId]);
  useEffect(() => surfaces.subscribe((id) => { if (id === latest.current.def.id) paint(); }), [paint]);

  const point = (e: React.PointerEvent) => {
    const cv = ref.current!, r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * cv.width) / r.width, y: ((e.clientY - r.top) * cv.height) / r.height, u: cv.width / 900 };
  };

  const onDown = (e: React.PointerEvent) => {
    const cv = ref.current!, ctx = cv.getContext('2d')!;
    const { x, y, u } = point(e);
    const { section: sec, selectedLayer: sel } = latest.current;
    const hit = (l: Layer, pad: number) => {
      const g = geometry(ctx, l, cv.width, cv.height, u), p = toLocal(g, x, y);
      return { g, p, inside: Math.abs(p.x) <= g.w / 2 + pad && Math.abs(p.y) <= g.h / 2 + pad };
    };
    const cur = sec.layers.find((l) => l.id === sel);
    let target: { l: Layer; mode: 'move' | 'scale' | 'rotate' } | null = null;
    if (cur) {
      const { g, p } = hit(cur, 0);
      if (Math.hypot(p.x - g.w / 2, p.y - g.h / 2) < 14 * u) target = { l: cur, mode: 'scale' };
      else if (Math.hypot(p.x, p.y - g.rotHandleY) < 14 * u) target = { l: cur, mode: 'rotate' };
    }
    if (!target) {
      for (let i = sec.layers.length - 1; i >= 0; i--) if (hit(sec.layers[i], 6 * u).inside) { target = { l: sec.layers[i], mode: 'move' }; break; }
    }
    if (!target) { selectLayer(null); return; }
    selectLayer(target.l.id);
    drag.current = { mode: target.mode, layerId: target.l.id, px: x, py: y, start: target.l, cx: target.l.x * cv.width, cy: target.l.y * cv.height };
    cv.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const cv = ref.current!;
    const { x, y } = point(e);
    if (d.mode === 'move') {
      let nx = d.start.x + (x - d.px) / cv.width, ny = d.start.y + (y - d.py) / cv.height;
      const sx = Math.abs(nx - 0.5) < 0.012, sy = Math.abs(ny - 0.5) < 0.02;
      if (sx) nx = 0.5; if (sy) ny = 0.5;
      setGuides((g) => (g.x === sx && g.y === sy ? g : { x: sx, y: sy }));
      updateLayer(sectionId, d.layerId, { x: Math.min(1, Math.max(0, nx)), y: Math.min(1, Math.max(0, ny)) });
    } else if (d.mode === 'scale') {
      const k = Math.hypot(x - d.cx, y - d.cy) / Math.max(1, Math.hypot(d.px - d.cx, d.py - d.cy));
      updateLayer(sectionId, d.layerId, { scale: Math.min(1.5, Math.max(0.03, d.start.scale * k)) });
    } else {
      let a = (Math.atan2(y - d.cy, x - d.cx) * 180) / Math.PI + 90;
      const snapped = Math.round(a / 15) * 15; if (Math.abs(a - snapped) < 4) a = snapped;
      updateLayer(sectionId, d.layerId, { rotation: Math.round(a * 10) / 10 });
    }
  };
  const onUp = () => { drag.current = null; setGuides({ x: false, y: false }); };

  const onKey = (e: React.KeyboardEvent) => {
    if (!selectedLayer || (e.target as HTMLElement).tagName === 'INPUT') return;
    const l = section.layers.find((x) => x.id === selectedLayer);
    if (!l) return;
    const step = e.shiftKey ? 0.02 : 0.004;
    const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (m[e.key]) { e.preventDefault(); updateLayer(sectionId, l.id, { x: l.x + m[e.key][0], y: l.y + m[e.key][1] }); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeLayer(sectionId, l.id); }
  };

  return (
    <div className="editor2d" tabIndex={0} onKeyDown={onKey}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) void addImage(sectionId, f); }}>
      <div className="editor2d__meta">
        <strong>{def.group === 'valance' ? 'Valance' : 'Roof panel'} · {def.label}</strong>
        <span>{phys.w}″ × {phys.h}″{def.shape === 'triangle' ? ' (triangle)' : ''}</span>
      </div>
      <canvas ref={ref} className="editor2d__canvas" style={{ aspectRatio: `${phys.w} / ${phys.h}` }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      <p className="hint">Drag to move · square handle scales · round handle rotates · drop an image to add it</p>
    </div>
  );
}
