"use client";

import { useEffect, useState } from "react";

const KEY = "hermes.theme";

/** 預設深色；切到淺色時在 <html> 加上 theme-light，記在這個瀏覽器。 */
export function applySavedTheme() {
  let t: string | null = null;
  try {
    t = localStorage.getItem(KEY);
  } catch {}
  document.documentElement.classList.toggle("theme-light", t === "light");
  return t === "light" ? "light" : "dark";
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => setTheme(applySavedTheme()), []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button onClick={() => {
      try {
        localStorage.setItem(KEY, next);
      } catch {}
      document.documentElement.classList.toggle("theme-light", next === "light");
      setTheme(next);
    }} title={next === "light" ? "切換成淺色畫面" : "切換成深色畫面"} aria-label={next === "light" ? "切換成淺色畫面" : "切換成深色畫面"}>
      {theme === "dark" ? "☀︎" : "☾︎"}<span className="hide-narrow">{theme === "dark" ? " 淺色" : " 深色"}</span>
    </button>
  );
}
