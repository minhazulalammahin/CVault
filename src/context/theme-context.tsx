"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { getSettings, updateSettings } from "@/lib/db";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  setTheme: async () => {},
});

function resolveMode(mode: ThemeMode): "light" | "dark" {
  if (mode === "system" && typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return mode === "dark" ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const stored =
      typeof window !== "undefined"
        ? (localStorage.getItem("cv_scanner_theme") as ThemeMode | null)
        : null;
    if (stored) {
      setThemeState(stored);
      const res = resolveMode(stored);
      setResolvedTheme(res);
      document.documentElement.classList.toggle("dark", res === "dark");
    }

    getSettings()
      .then((s) => {
        setThemeState(s.theme);
        const res = resolveMode(s.theme);
        setResolvedTheme(res);
        document.documentElement.classList.toggle("dark", res === "dark");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      const res = resolveMode("system");
      setResolvedTheme(res);
      document.documentElement.classList.toggle("dark", res === "dark");
    };
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [theme]);

  const setTheme = async (next: ThemeMode) => {
    setThemeState(next);
    const res = resolveMode(next);
    setResolvedTheme(res);
    document.documentElement.classList.toggle("dark", res === "dark");
    if (typeof window !== "undefined") {
      localStorage.setItem("cv_scanner_theme", next);
    }
    await updateSettings({ theme: next }).catch(() => {});
  };

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

