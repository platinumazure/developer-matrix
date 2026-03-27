import React from 'react';
import ReactDOM from 'react-dom/client';
import { SSEProvider } from './app/SSEProvider';
import { Dashboard } from './app/Dashboard';
import { ThemeProvider } from './app/ThemeContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <SSEProvider>
        <Dashboard />
      </SSEProvider>
    </ThemeProvider>
  </React.StrictMode>
);
