import { useRef } from 'react';
import { product, useConfigStore } from '../store/configStore';
import type { Layer, TextLayer } from '../types/config';

const Swatches = ({ value, onPick }: { value: string; onPick: (c: string) => void }) => (
  <div className="swatches">
    {product.swatches.map((c) => (
      <button key={c} className={'swatch' + (c.toLowerCase() === value.toLowerCase() ? ' is-on' : '')} style={{ background: c }}
        aria-label={`Colour ${c}`} onClick={() => onPick(c)} />
    ))}
    <label className="swatch swatch--custom" title="Custom colour">
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} />
    </label>
  </div>
);

export default function LayerPanel() {
  const sectionId = useConfigStore((s) => s.selectedSection);
  const section = useConfigStore((s) => s.config.sections[s.selectedSection]);
  const assets = useConfigStore((s) => s.config.assets);
  const selectedId = useConfigStore((s) => s.selectedLayer);
  const st = useConfigStore.getState();
  const file = useRef<HTMLInputElement>(null);
  const def = product.sections.find((s) => s.id === sectionId)!;
  const sel: Layer | undefined = section.layers.find((l) => l.id === selectedId);
  const siblings = product.sections.filter((s) => s.group === def.group && s.id !== def.id).map((s) => s.id);
  const groupLabel = product.groups.find((g) => g.id === def.group)!.label.toLowerCase();
  const patch = (p: Partial<Layer>) => sel && st.updateLayer(sectionId, sel.id, p);

  return (
    <div className="layers">
      <section>
        <h3>Fabric colour</h3>
        <Swatches value={section.background} onPick={(c) => st.setBackground(sectionId, c)} />
        <div className="row">
          <button className="btn btn--ghost" onClick={() => st.setBackground(sectionId, section.background, true)}>Apply colour to all {groupLabel}</button>
          <button className="btn btn--ghost" onClick={() => st.copySection(sectionId, siblings)}>Copy design to all {groupLabel}</button>
        </div>
      </section>

      <section>
        <h3>Artwork</h3>
        <div className="row">
          <button className="btn" onClick={() => st.addText(sectionId)}>+ Text</button>
          <button className="btn" onClick={() => file.current?.click()}>+ Logo / image</button>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void st.addImage(sectionId, f); e.target.value = ''; }} />
        </div>
        {section.layers.length === 0 && <p className="hint">Nothing on this panel yet — add text or upload your logo.</p>}
        <ul className="layerlist">
          {[...section.layers].reverse().map((l) => (
            <li key={l.id}>
              <button className={l.id === selectedId ? 'is-on' : ''} onClick={() => st.selectLayer(l.id)}>
                {l.type === 'image'
                  ? <><img src={assets[l.assetId]?.url} alt="" /><span>{assets[l.assetId]?.name ?? 'Image'}</span></>
                  : <><b className="ico">T</b><span>{l.text.split('\n')[0] || '(empty)'}</span></>}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {sel && (
        <section className="props">
          <h3>{sel.type === 'text' ? 'Text' : 'Image'} settings</h3>
          {sel.type === 'text' && (
            <>
              <textarea rows={2} value={sel.text} onChange={(e) => patch({ text: e.target.value } as Partial<TextLayer>)} />
              <div className="row">
                <select value={sel.fontFamily} onChange={(e) => patch({ fontFamily: e.target.value } as Partial<TextLayer>)}>
                  {product.fonts.map((f) => <option key={f.label} value={f.family}>{f.label}</option>)}
                </select>
                <div className="seg">
                  {([400, 700, 900] as const).map((w) => (
                    <button key={w} className={sel.fontWeight === w ? 'is-on' : ''} onClick={() => patch({ fontWeight: w } as Partial<TextLayer>)}>
                      {w === 400 ? 'Regular' : w === 700 ? 'Bold' : 'Black'}
                    </button>
                  ))}
                </div>
              </div>
              <Swatches value={sel.color} onPick={(c) => patch({ color: c } as Partial<TextLayer>)} />
            </>
          )}
          <label className="slider"><span>Size</span>
            <input type="range" min={0.03} max={1.2} step={0.005} value={sel.scale} onChange={(e) => patch({ scale: +e.target.value })} />
          </label>
          <label className="slider"><span>Rotation {Math.round(sel.rotation)}°</span>
            <input type="range" min={-180} max={180} step={1} value={sel.rotation} onChange={(e) => patch({ rotation: +e.target.value })} />
          </label>
          <div className="row">
            <button className="btn btn--ghost" onClick={() => patch({ x: 0.5 })}>Centre ↔</button>
            <button className="btn btn--ghost" onClick={() => patch({ y: 0.5 })}>Centre ↕</button>
            <button className="btn btn--ghost" onClick={() => st.duplicateLayer(sectionId, sel.id)}>Duplicate</button>
            <button className="btn btn--danger" onClick={() => st.removeLayer(sectionId, sel.id)}>Delete</button>
          </div>
        </section>
      )}
    </div>
  );
}
