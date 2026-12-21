import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './theme.css';

type Theme = 'dark' | 'light';

function initialTheme(): Theme {
  try {
    return localStorage.getItem('theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

document.documentElement.dataset.theme = initialTheme();

function Root() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* ignore storage errors */
    }
    setTheme(next);
  };
  return (
    <>
      <button className="theme-toggle" onClick={toggle} aria-label="Toggle dark mode">
        {theme === 'dark' ? 'Light mode' : 'Dark mode'}
      </button>
      <App />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
