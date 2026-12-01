import { MOTION } from "./tokens";

/**
 * How long the web color morph runs, in milliseconds. Mirrors the `260ms`
 * duration in `global.css` (`html.theme-morph`); change both together.
 */
export const THEME_MORPH_DURATION = MOTION.slow;

const MORPH_CLASS = "theme-morph";

/**
 * Ease every color on the page from the old theme to the new one instead of
 * letting it snap, on the web only.
 *
 * CSS interpolates a property only when the element's computed value changes
 * *while a transition exists in its after-change style*. Adding the class in
 * the same commit that repaints the new colors therefore makes the very first
 * style recalculation already carry the transition — which is why this is called
 * from a layout effect and never from a passive one (a paint lands in between
 * a passive effect and the mutation, and the change would snap anyway).
 *
 * Returns a cleanup that drops the class early, so a second toggle during the
 * window restarts it rather than leaving a class behind forever.
 */
export function runThemeMorph(duration: number = THEME_MORPH_DURATION): () => void {
  if (typeof document === "undefined") return () => {};

  const root = document.documentElement;
  root.classList.add(MORPH_CLASS);

  const timer = setTimeout(() => root.classList.remove(MORPH_CLASS), duration);

  return () => {
    clearTimeout(timer);
    root.classList.remove(MORPH_CLASS);
  };
}
