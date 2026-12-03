import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { usePrice } from './api/usePrice';
import { configChanged, embedFlag, emit, listen } from './embed/bridge';
import { useCheckout } from './shopify/checkout';
import { useConfigStore } from './store/configStore';
import Editor2D from './editor/Editor2D';
import LayerPanel from './ui/LayerPanel';
import OrderPanel from './ui/OrderPanel';
import SectionPicker from './ui/SectionPicker';

const Viewport3D = lazy(() => import('./three/Viewport3D'));

class Boundary extends Component<{ children: ReactNode }, { err?: string }> {
  state: { err?: string } = {};
  static getDerivedStateFromError(e: Error) { return { err: e.message }; }
  render() { return this.state.err ? <div className="fallback">3D preview unavailable ({this.state.err}). The 2D editor still works.</div> : this.props.children; }
}

const usd = (n: number) => '$' + n.toFixed(2);

export default function App() {
  const [tab, setTab] = useState<'design' | 'order'>('design');
  const { quote, loading, error } = usePrice();
  const checkout = useCheckout();
  const config = useConfigStore((s) => s.config);

  // iframe API: announce readiness, stream changes, accept configs from the host page
  useEffect(() => {
    emit('ready', { schemaVersion: 1 });
    return listen({
      'set-config': (c) => useConfigStore.getState().loadConfiguration(c),
      'get-config': (_p, rid) => emit('config', useConfigStore.getState().config, rid),
    });
  }, []);
  useEffect(() => { const t = setTimeout(() => configChanged(config, quote?.total), 300); return () => clearTimeout(t); }, [config, quote?.total]);

  return (
    <div className={'app' + (embedFlag ? ' is-embed' : '')}>
      {!embedFlag && (
        <header className="topbar">
          <div><strong>10×10 Logo Canopy Tent</strong><span>Dye-sublimation print · lifetime frame warranty · 2-day production</span></div>
        </header>
      )}
      <main className="main">
        <section className="viewport" aria-label="3D preview">
          <Boundary><Suspense fallback={<div className="fallback">Loading 3D model…</div>}><Viewport3D /></Suspense></Boundary>
          <p className="viewport__hint">Drag to orbit · scroll to zoom · click a panel to edit it</p>
        </section>

        <aside className="side">
          <nav className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'design'} className={tab === 'design' ? 'is-on' : ''} onClick={() => setTab('design')}>Design</button>
            <button role="tab" aria-selected={tab === 'order'} className={tab === 'order' ? 'is-on' : ''} onClick={() => setTab('order')}>Size, options &amp; price</button>
          </nav>
          <div className="side__body">
            {tab === 'design' ? (<><SectionPicker /><Editor2D /><LayerPanel /></>) : <OrderPanel quote={quote} loading={loading} error={error} />}
          </div>
          <footer className="side__foot">
            <div><small>Total</small><b className={loading ? 'is-loading' : ''}>{quote ? usd(quote.total) : '—'}</b></div>
            <button className="btn btn--primary" disabled={!quote || loading || checkout.status === 'working'} onClick={() => quote && void checkout.addToCart(quote)}>
              {checkout.status === 'working' ? 'Working…' : 'Add to cart'}
            </button>
          </footer>
        </aside>
      </main>

      {(checkout.status === 'done' || checkout.status === 'error') && (
        <div className="modal" role="dialog" onClick={checkout.reset}>
          <div className="modal__box" onClick={(e) => e.stopPropagation()}>
            <h2>{checkout.status === 'done' ? 'Added to cart' : 'Could not add to cart'}</h2>
            <p>{checkout.message}</p>
            {checkout.result && (<>
              <div className="row">
                <a className="btn" href={checkout.result.pdfUrl} target="_blank" rel="noreferrer">Open production PDF</a>
                <a className="btn btn--ghost" href={checkout.result.previewUrl} target="_blank" rel="noreferrer">Open preview</a>
              </div>
              <p className="hint">Payload handed to Shopify (<code>POST /cart/add.js</code>):</p>
              <pre>{JSON.stringify(checkout.result.payload, (k, v) => (k === '_configuration' ? '{…full configuration JSON…}' : v), 2)}</pre>
            </>)}
            <button className="btn btn--primary" onClick={checkout.reset}>Close</button>
          </div>
        </div>
      )}
      {checkout.status === 'working' && <div className="toast">{checkout.message}</div>}
    </div>
  );
}
