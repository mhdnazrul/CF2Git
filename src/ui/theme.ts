import { createContext, createElement, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { browserApi } from "../platform/browser";

export type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const THEME_STORAGE_KEY = "cf2gitTheme";
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

async function loadThemePreference(): Promise<Theme> {
  const stored = await browserApi.storage.local.get(THEME_STORAGE_KEY);
  const value: unknown = stored[THEME_STORAGE_KEY];
  if (value === undefined) return "light";
  if (isTheme(value)) return value;

  console.warn("CF2Git: Invalid saved theme preference; using light theme.");
  return "light";
}

async function saveThemePreference(theme: Theme): Promise<void> {
  await browserApi.storage.local.set({ [THEME_STORAGE_KEY]: theme });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    let isMounted = true;

    loadThemePreference()
      .then((savedTheme) => {
        if (isMounted) setThemeState(savedTheme);
      })
      .catch((error: unknown) => {
        console.error("CF2Git: Failed to load theme preference.", error);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback(async (nextTheme: Theme) => {
    await saveThemePreference(nextTheme);
    setThemeState(nextTheme);
  }, []);

  const toggleTheme = useCallback(async () => {
    await setTheme(theme === "light" ? "dark" : "light");
  }, [setTheme, theme]);

  return createElement(
    ThemeContext.Provider,
    { value: { theme, setTheme, toggleTheme } },
    children,
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within a ThemeProvider");
  return context;
}
