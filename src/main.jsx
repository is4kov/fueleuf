import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import './lib/i18n/i18n.js';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* Translations load lazily; render nothing until the current namespace is ready. */}
    <Suspense fallback={null}>
      <App />
    </Suspense>
  </StrictMode>,
);
