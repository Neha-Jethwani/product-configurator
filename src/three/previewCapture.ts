/** Lets non-React code (PDF / cart) grab a still of the live 3D view. */
type Capture = (opts?: { side?: 'front' | 'back' | 'left' | 'right' }) => string | null;
let capture: Capture = () => null;
export const registerCapture = (fn: Capture) => { capture = fn; };
export const captureViews: Capture = (o) => capture(o);
