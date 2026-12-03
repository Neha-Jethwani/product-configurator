import { product, useConfigStore } from '../store/configStore';

export default function SectionPicker() {
  const selected = useConfigStore((s) => s.selectedSection);
  const sections = useConfigStore((s) => s.config.sections);
  const select = useConfigStore((s) => s.select);
  return (
    <div className="sections">
      {product.groups.map((g) => (
        <div key={g.id} className="sections__group">
          <span className="sections__label">{g.label}</span>
          <div className="seg seg--wide">
            {product.sections.filter((s) => s.group === g.id).map((s) => {
              const sec = sections[s.id];
              const used = sec.layers.length > 0 || sec.background.toLowerCase() !== product.defaultBackground;
              return (
                <button key={s.id} className={s.id === selected ? 'is-on' : ''} onClick={() => select(s.id)}>
                  <i className="dot" style={{ background: sec.background }} />{s.label}{used && <em aria-label="customised">●</em>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
