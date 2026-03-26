import React from 'react';
import ReactDOM from 'react-dom/client';
import { SSEProvider } from './app/SSEProvider';
import { Dashboard } from './app/Dashboard';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SSEProvider>
      <Dashboard />
    </SSEProvider>
  </React.StrictMode>
);
