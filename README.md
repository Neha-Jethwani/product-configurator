# Interactive Product Configurator — 10×10 Logo Canopy Tent

React + TypeScript + three.js (react-three-fiber). Customers design each canopy panel (4 valances + 4 roof slopes) with
text, uploaded logos, colours and free positioning, see it live in 3D, get a server-side price, and add the configured
product to a Shopify cart together with a production PDF.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build -> dist/
```
Embed demo (host page + iframe + cart bridge): `/embed-demo.html`. Deploy `dist/` to any static host (`vercel.json` included).

## Architecture

```
types/config.ts        ProductConfiguration — THE structured data (JSON, versioned, product-agnostic)
types/product.ts       ProductDefinition  — declarative product: sections, variants, options, fonts, swatches
products/canopy.ts     the one concrete product. A new product = a new file like this (+ a mesh mapper if needed)
store/configStore.ts   zustand store holding the configuration + selection (single source of truth)
core/panelRenderer.ts  draws a section (background + layers) to a canvas — pure function
core/surfaces.ts       one canvas per section, re-rendered only when that section changes
core/sync.ts           store -> surfaces subscription
three/canopyMapper.ts  re-cuts the supplied GLB into 8 independently textured surfaces
three/Viewport3D.tsx   R3F scene (demand frameloop), click-to-select, camera follows selection
editor/Editor2D.tsx    2D canvas editor (move / scale / rotate / snap / keyboard / drop-to-add)
api/*                  PricingClient interface, HttpPricingClient, MockPricingClient + mock engine, UploadService
shopify/cart.ts        cart payload builder + 3 CartTargets (ajax, parent-window, mock)
shopify/checkout.ts    add-to-cart orchestration: PDF + preview -> upload -> payload -> cart
pdf/productionPdf.ts   production summary generator (jsPDF)
embed/bridge.ts        postMessage contract for iframe embedding
```

### 2D ↔ 3D synchronisation
There is exactly **one rendering of each panel**: `drawPanel()` paints into a per-section offscreen canvas. The 2D editor
blits that canvas and draws its handles on top; the 3D scene uses the *same canvas* as a `CanvasTexture`; the PDF exports it too.
Editing (2D drag, slider, text, colour) only mutates the store → `sync.ts` re-renders that one section → texture flagged dirty →
a single demand-frame is rendered. The reverse direction works too: clicking a panel in 3D selects it in the editor, and selecting a
section in the editor swings the camera to that side. Because the two views share pixels, they cannot drift apart.

### The model → panels mapping
The supplied GLBs have one welded outer-fabric mesh with a baked UV atlas. `canopyMapper.ts` splits its triangles into
valance vs roof (height + surface angle) and into 4 sides (angular sector), then generates planar UVs per panel so each
panel's canvas has the **measured aspect ratio of the real surface** (ratios live in `canopy.ts`) — text is never stretched.
Models were compressed from ~10 MB to ~0.5 MB each (`gltf-transform`: WebP 1024px textures + meshopt).

### Configuration data
`ProductConfiguration` = `{ schemaVersion, productId, variantId, quantity, options, sections: { [id]: { background, layers[] } }, assets }`.
Layer positions/sizes are normalised (0–1 of the panel) so they survive size changes; the PDF converts them to inches using
the variant's physical panel size. Uploaded images are referenced by `assetId`; pixels are not embedded in the JSON once uploaded.

### Pricing (no prices in the UI)
`usePrice()` sends a *summary* of the configuration (variant, qty, options, printed panels, number of images/text blocks) to a
`PricingClient`, debounced and abortable, and renders whatever line items come back. Rules in the mock engine: base price per
size, per-printed-panel fee (valance/roof), artwork setup per image, extra text blocks, options, volume discount.
Moving a logo does not re-quote (the summary is unchanged). Switch to a real service by setting `VITE_PRICING_API_URL`
(contract: `POST /pricing/quote` → `PriceQuote`, see `api/types.ts`). `api/mock/` can then be deleted.

### Shopify integration
- Base product: a Shopify product with one variant per size (`shopifyVariantId` in the product definition).
- Add to cart builds the exact body of `POST /cart/add.js`: the main variant with **line-item properties**
  (`Size`, `Print areas`, `Configuration ID`, and hidden `_configuration`, `_preview_url`, `_production_pdf_url`, `_config_url`,
  `_quote_id`, `_quote_signature`) so everything is on the order for fulfilment.
- **Dynamic price**: customisation fees ride along as a second line using a hidden `$0.01` "Customisation fee" variant with
  quantity = fee in cents (works on every Shopify plan). On Shopify Plus, send only the main line and let a **Cart Transform
  Function** reprice it from `_quote_id`/`_quote_signature` (verified server-side) — `buildCartPayload` is the only place to change.
- `CartTarget`s: `parentCart` (iframe → host page performs `/cart/add.js`), `ajaxCart` (hosted in the theme), `mockCart` (demo).
- **PDF ↔ order**: the PDF carries the configuration id and quote id (header, footer, metadata) and a JSON appendix; its URL is on the
  line item. A `orders/create` webhook can fetch `_production_pdf_url` and attach it to the order/fulfilment system.
- Not mocked-away but not done: real file hosting (`api/uploadService.ts` is a blob-URL mock; swap in a pre-signed S3 / Shopify Files
  upload) and server-side signature verification.

### Embedding
`<iframe src="https://configurator.example/?embed=1">`. Messages (`{source:'mvp-configurator', type, requestId?, payload?}`):
iframe → host: `ready`, `change`, `add-to-cart`, `added`; host → iframe: `set-config`, `get-config`, `cart-result`.
Restrict parents with `VITE_ALLOWED_PARENT_ORIGINS` and the `frame-ancestors` CSP in `vercel.json`.
`public/embed-demo.html` is a working host page; `shopify/configurator-embed.liquid` is the theme version.

### Performance & responsiveness
`frameloop="demand"` (renders only on change), DPR capped at 1.75, lazy-loaded 3D chunk, PDF code loaded on demand, vendor chunks
split for caching, compressed models, only changed panels re-rendered, price requests debounced/aborted. Layout collapses to
a stacked viewport/panel on narrow screens.

## Adding another product
1. Drop a GLB in `public/models`, 2. describe it in a new `ProductDefinition` (sections, variants, options, fonts),
3. if its meshes are not named per section, write a mapper like `canopyMapper.ts` (signature: scene → section meshes),
4. add price rules to the pricing service. Editor, store, pricing hook, PDF and cart code are product-agnostic.

## Known limitations / next steps
- Valance/roof split is geometric and tuned (`valanceRatio`) per model; models with named sections would be more robust.
- The supplied tents are labelled by their file names (5′, 6.5′, 8′); a true 10×10 only needs another GLB + variant entry.
- No undo/redo, no server persistence of drafts, fonts are system fonts (production should embed licensed fonts for the PDF/print file).
- Mock pricing signature is not cryptographic.
