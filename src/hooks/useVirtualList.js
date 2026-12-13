import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { indexAtOffset, itemOffsets } from "../lib/virtualList";

// A session-only snapshot is shared with history restoration, never persisted.
export function useVirtualList(items, getKey, estimateHeight, snapshot) {
  const root = useRef(null);
  const nodes = useRef(new Map());
  const pendingCorrection = useRef(0);
  const [version, setVersion] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    y: snapshot.y ?? window.scrollY, height: window.innerHeight || 800, top: snapshot.top || 0,
  }));
  const [focused, setFocused] = useState(snapshot.focused ?? -1);
  const heights = useMemo(() => snapshot.heights ||= new Map(), [snapshot]);
  const offsets = useMemo(() => itemOffsets(items, getKey, heights, estimateHeight),
    [items, getKey, heights, estimateHeight, version]);
  const offsetsRef = useRef(offsets);
  offsetsRef.current = offsets;
  const first = indexAtOffset(offsets, Math.max(0, viewport.y - viewport.top));
  const last = indexAtOffset(offsets, Math.max(0, viewport.y - viewport.top + viewport.height));
  const indices = new Set();
  for (let i = Math.max(0, first - 4); i <= Math.min(items.length - 1, last + 4); i++) indices.add(i);
  if (focused >= 0 && focused < items.length) indices.add(focused);

  useLayoutEffect(() => {
    let frame;
    const update = () => {
      const top = root.current.getBoundingClientRect().top + window.scrollY;
      snapshot.top = top;
      snapshot.y = window.scrollY;
      setViewport({ top, y: window.scrollY, height: window.innerHeight || 800 });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [snapshot]);

  useLayoutEffect(() => {
    if (pendingCorrection.current) {
      window.scrollTo(0, window.scrollY + pendingCorrection.current);
      pendingCorrection.current = 0;
    }
  }, [offsets]);

  useLayoutEffect(() => {
    if (!globalThis.ResizeObserver) return;
    const observer = new ResizeObserver(entries => {
      const previous = offsetsRef.current;
      const localY = window.scrollY - (root.current.getBoundingClientRect().top + window.scrollY);
      const anchor = indexAtOffset(previous, Math.max(0, localY));
      let changed = false;
      for (const entry of entries) {
        if (entry.target === root.current) {
          const width = entry.contentRect.width;
          if (snapshot.width && Math.abs(snapshot.width - width) > 1) {
            heights.clear();
            changed = true;
          }
          snapshot.width = width;
          continue;
        }
        const index = Number(entry.target.dataset.virtualIndex);
        const key = getKey(items[index]);
        const height = entry.borderBoxSize?.[0]?.blockSize || entry.target.getBoundingClientRect().height;
        if (height > 0 && height !== heights.get(key)) {
          heights.set(key, height);
          changed = true;
        }
      }
      if (changed) {
        // Explicit anchoring; the spacer tree opts out of native scroll anchoring.
        const next = itemOffsets(items, getKey, heights, estimateHeight);
        const correction = next[anchor] - previous[anchor];
        pendingCorrection.current += correction;
        setVersion(v => v + 1);
      }
    });
    observer.observe(root.current);
    nodes.current.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  });

  const focusRow = (index, lastControl = false, disclosure = false) => {
    if (index < 0 || index >= items.length) return;
    snapshot.focused = index;
    setFocused(index);
    requestAnimationFrame(() => {
      const row = nodes.current.get(index);
      const controls = row?.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]');
      const target = disclosure ? row?.querySelector('[data-radix-collection-item]') :
        controls?.[lastControl ? controls.length - 1 : 0];
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    });
  };
  return { root, nodes, offsets, indices: [...indices].sort((a, b) => a - b), focusRow,
    onFocus(event) {
      const row = event.target.closest("[data-virtual-index]");
      if (row) { snapshot.focused = Number(row.dataset.virtualIndex); setFocused(snapshot.focused); }
    },
    onBlur(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) { snapshot.focused = -1; setFocused(-1); }
    },
  };
}
