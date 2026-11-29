import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are self-hosted, so the post images can embed them when they are captured.
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/instrument-serif';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
