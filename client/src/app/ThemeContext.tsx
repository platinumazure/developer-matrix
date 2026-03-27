import React, { createContext, useContext, useEffect, useState } from 'react';
import { darkTheme, lightTheme, type Theme, type ThemeMode } from './theme';

interface ThemeContextValue {
  theme: Theme;
  themeMode: ThemeMode;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: darkTheme,
  themeMode: 'dark',
  toggleTheme: () => {},
});

function applyThemeCssVars(theme: Theme): void {
  const root = document.documentElement;
  root.style.setProperty('--bg-page', theme.bgPage);
  root.style.setProperty('--bg-widget', theme.bgWidget);
  root.style.setProperty('--border-std', theme.borderStd);
  root.style.setProperty('--text-subdued', theme.textSubdued);
  root.style.setProperty('--scroll-track', theme.scrollTrack);
  root.style.setProperty('--scroll-thumb', theme.scrollThumb);
  root.style.setProperty('--scroll-thumb-hover', theme.scrollThumbHover);
  root.style.setProperty('--accent-blue', theme.accentBlue);
  root.style.setProperty('--accent-blue-hover', theme.accentBlueHover);
}

export function ThemeProvider({ children }: { children: React.ReactNode }): JSX.Element {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const theme = themeMode === 'light' ? lightTheme : darkTheme;

  useEffect(() => {
    applyThemeCssVars(theme);
    document.documentElement.dataset.theme = themeMode;
    document.body.style.background = theme.bgPage;
    document.body.style.color = theme.textPrimary;
  }, [theme, themeMode]);

  function toggleTheme() {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', next);
      return next;
    });
  }

  return (
    <ThemeContext.Provider value={{ theme, themeMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
