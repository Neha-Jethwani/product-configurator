import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startSync } from './core/sync';
import './styles.css';

startSync(); // store -> shared panel canvases (feeds both the 2D editor and the 3D textures)
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
