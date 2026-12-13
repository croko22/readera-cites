import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// Session-only, keyed by history entry: fresh visits never inherit old filters.
const contexts = new Map();
const collections = new Map();
export const readLibraryContext = (key) => contexts.get(key);
export const readNavigationBooks = (key) => collections.get(key);

export function useLibraryNavigation(filters, ready, books, viewState = {}) {
  const location = useLocation();
  const initial = useRef(location.state?.libraryContext || contexts.get(location.key));
  const latest = useRef(filters);
  latest.current = filters;
  const remember = (extras = {}) => {
    const context = {
      ...initial.current, ...contexts.get(location.key), ...viewState, ...extras, filters: latest.current,
      scrollY: window.scrollY, libraryKey: location.key,
      focusLabel: document.activeElement?.getAttribute("aria-label"),
      focusKey: document.activeElement?.dataset?.libraryFocus,
      focusHref: document.activeElement?.getAttribute("href"),
    };
    contexts.set(location.key, context);
    if (books) collections.set(location.key, books);
    // Bound retained history without putting large book collections in history.state.
    if (contexts.size > 40) {
      const oldest = contexts.keys().next().value;
      contexts.delete(oldest);
      collections.delete(oldest);
    }
    return context;
  };
  const save = useRef(remember);
  save.current = remember;
  useLayoutEffect(() => () => { save.current(); }, [location.key]);
  useLayoutEffect(() => {
    if (!initial.current) window.scrollTo(0, 0);
    if (!ready) return;
    const context = initial.current;
    const frame = requestAnimationFrame(() => {
      const field = context && Array.from(document.querySelectorAll("[aria-label], [data-library-focus], a[href]"))
        .find((el) => (context.focusKey && el.dataset.libraryFocus === context.focusKey) ||
          (context.focusLabel && el.getAttribute("aria-label") === context.focusLabel) ||
          (context.focusHref && el.getAttribute("href") === context.focusHref));
      field?.focus({ preventScroll: true });
      window.scrollTo(0, context?.scrollY || 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  return { remember, initialContext: initial.current };
}
