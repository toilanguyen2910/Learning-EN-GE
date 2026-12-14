export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'bb_theme_v1';

/**
 * Resolves the initial theme from a stored preference value and OS preference.
 * Supports raw 'light'/'dark' strings as well as JSON-encoded strings.
 */
export function resolveInitialTheme(
  storedValue: string | null | undefined,
  systemPrefersDark: boolean,
): ThemeMode {
  if (storedValue) {
    const normalized = storedValue.trim().replace(/^"+|"+$/g, '').toLowerCase();
    if (normalized === 'dark' || normalized === 'light') {
      return normalized;
    }
  }
  return systemPrefersDark ? 'dark' : 'light';
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function readBrowserInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return resolveInitialTheme(stored, prefersDark);
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  root.dataset.theme = theme;
}
