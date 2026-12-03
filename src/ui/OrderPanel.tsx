import type { PriceQuote } from '../api/types';
import { product, useConfigStore } from '../store/configStore';
import { makePdf } from '../shopify/checkout';
import { configHash } from '../core/customization';

const usd = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(2);

export default function OrderPanel({ quote, loading, error }: { quote: PriceQuote | null; loading: boolean; error: string | null }) {
  const cfg = useConfigStore((s) => s.config);
  const st = useConfigStore.getState();

  const download = (blob: Blob, name: string) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <div className="order">
      <section>
        <h3>Size</h3>
        <div className="cards">
          {product.variants.map((v) => (
            <button key={v.id} className={'card' + (cfg.variantId === v.id ? ' is-on' : '')} onClick={() => st.setVariant(v.id)}>
              <b>{v.label}</b><small>{v.sku}</small>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>Options</h3>
        {product.options.map((o) => (
          <div className="opt" key={o.id}>
            <span>{o.label}</span>
            {o.type === 'toggle' ? (
              <label className="switch"><input type="checkbox" checked={!!cfg.options[o.id]} onChange={(e) => st.setOption(o.id, e.target.checked)} /><i /></label>
            ) : (
              <div className="seg">
                {o.choices!.map((c) => (
                  <button key={c.value} className={cfg.options[o.id] === c.value ? 'is-on' : ''} onClick={() => st.setOption(o.id, c.value)}>
                    <i className="dot" style={{ background: c.hex }} />{c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="opt">
          <span>Quantity</span>
          <div className="qty">
            <button onClick={() => st.setQuantity(cfg.quantity - 1)} aria-label="Fewer">−</button>
            <input type="number" min={1} value={cfg.quantity} onChange={(e) => st.setQuantity(+e.target.value)} />
            <button onClick={() => st.setQuantity(cfg.quantity + 1)} aria-label="More">+</button>
          </div>
        </div>
      </section>

      <section>
        <h3>Price</h3>
        {error && <p className="error">Pricing unavailable: {error}</p>}
        <ul className={'quote' + (loading ? ' is-loading' : '')}>
          {quote?.lines.map((l) => (
            <li key={l.code} className={l.kind}>
              <span>{l.label}{l.qty > 1 && l.kind !== 'discount' ? ` × ${l.qty}` : ''}</span><b>{usd(l.amount)}</b>
            </li>
          ))}
          {quote && <li className="total"><span>Total · {cfg.quantity} {cfg.quantity > 1 ? 'tents' : 'tent'}</span><b>{usd(quote.total)}</b></li>}
        </ul>
        <p className="hint">Prices come from the pricing service (mocked in this demo). Quote {quote?.quoteId ?? '…'}</p>
      </section>

      <section>
        <h3>Production files</h3>
        <div className="row">
          <button className="btn btn--ghost" disabled={!quote} onClick={async () => quote && download(await makePdf(quote, cfg), `production-${configHash(cfg)}.pdf`)}>Download PDF</button>
          <button className="btn btn--ghost" onClick={() => download(new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' }), 'configuration.json')}>Export JSON</button>
          <label className="btn btn--ghost">Import JSON
            <input type="file" accept="application/json" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { st.loadConfiguration(JSON.parse(await f.text())); } catch { alert('Not a valid configuration file'); }
              e.target.value = '';
            }} />
          </label>
        </div>
      </section>
    </div>
  );
}
