import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// Session-only, keyed by history entry: fresh visits never inherit old filters.
const contexts = new Map();
let libraryRevision = 0;
let currentBooks = null;

export const isLibraryContextCurrent = (context) =>
  context && (context.libraryRevision ?? 0) === libraryRevision;

// The keyed snapshot may be newer than the state attached to a UI Back link.
export const readLibraryContext = (key, routeContext) => {
  const context = contexts.get(key) || routeContext;
  return isLibraryContextCurrent(context) ? context : undefined;
};
export const readNavigationBooks = (key) =>
  isLibraryContextCurrent(contexts.get(key)) ? currentBooks : null;

// Call only after replacement persistence succeeds, even if Upload unmounted.
export function invalidateLibraryNavigation() {
  libraryRevision += 1;
  currentBooks = null;
  contexts.clear();
}

export function useLibraryNavigation(filters, ready, books, viewState = {}) {
  const location = useLocation();
  const initial = useRef(readLibraryContext(location.key, location.state?.libraryContext));
  const revision = useRef(libraryRevision);
  const latest = useRef(filters);
  latest.current = filters;
  const remember = (extras = {}) => {
    if (revision.current !== libraryRevision) return undefined;
    if (viewState.virtualState) viewState.virtualState.y = window.scrollY;
    const context = {
      ...initial.current, ...contexts.get(location.key), ...viewState, ...extras, filters: latest.current,
      scrollY: window.scrollY, libraryKey: location.key, libraryRevision,
      focusOffset: document.activeElement?.closest("[data-virtual-index]")
        ? document.activeElement.getBoundingClientRect().top : undefined,
      focusLabel: document.activeElement?.getAttribute("aria-label"),
      focusKey: document.activeElement?.dataset?.libraryFocus,
      focusHref: document.activeElement?.getAttribute("href"),
    };
    contexts.set(location.key, context);
    if (books) currentBooks = books;
    // Bound retained history without putting large book collections in history.state.
    if (contexts.size > 40) {
      const oldest = contexts.keys().next().value;
      contexts.delete(oldest);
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
    let adjustment;
    const frame = requestAnimationFrame(() => {
      const field = context && Array.from(document.querySelectorAll("[aria-label], [data-library-focus], a[href]"))
        .find((el) => (context.focusKey && el.dataset.libraryFocus === context.focusKey) ||
          (!context.focusKey && context.focusLabel && el.getAttribute("aria-label") === context.focusLabel) ||
          (context.focusHref && el.getAttribute("href") === context.focusHref));
      field?.focus({ preventScroll: true });
      window.scrollTo(0, context?.scrollY || 0);
      // After remeasurement (including a width change), keep the same control
      // at its previous viewport position rather than a stale absolute offset.
      if (field && Number.isFinite(context.focusOffset)) adjustment = requestAnimationFrame(() => {
        const delta = field.getBoundingClientRect().top - context.focusOffset;
        if (Math.abs(delta) > 1) window.scrollTo(0, window.scrollY + delta);
      });
    });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(adjustment); };
  }, [ready]);
  return { remember, initialContext: initial.current };
}
