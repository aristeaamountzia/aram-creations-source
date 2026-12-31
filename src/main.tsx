import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import './studio.css';

const root = document.getElementById('root')!;
if (root.hasAttribute('data-seo-product-shell')) document.getElementById('public-detail-style')?.remove();
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
