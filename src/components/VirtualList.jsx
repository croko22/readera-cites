import React, { useRef } from "react";
import { useVirtualList } from "../hooks/useVirtualList";

const focusable = 'a[href], button:not([disabled]), [tabindex="0"]';
export function VirtualList({ items, getKey, estimateHeight = 100, snapshot, children }) {
  const local = useRef({});
  const list = useVirtualList(items, getKey, estimateHeight, snapshot || local.current);
  let end = 0;
  return <div ref={list.root} data-virtual-list style={{ overflowAnchor: "none" }}
    onFocusCapture={list.onFocus} onBlurCapture={list.onBlur}
    onKeyDownCapture={event => {
      const row = event.target.closest("[data-virtual-index]");
      if (!row) return;
      const index = Number(row.dataset.virtualIndex);
      const controls = [...row.querySelectorAll(focusable)];
      const disclosure = event.target.hasAttribute("data-radix-collection-item");
      let next;
      if (event.key === "Tab" && event.target === controls[event.shiftKey ? 0 : controls.length - 1]) {
        next = index + (event.shiftKey ? -1 : 1);
      } else if (disclosure && ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : index + (event.key === "ArrowUp" ? -1 : 1);
        next = (next + items.length) % items.length;
      }
      if (next >= 0 && next < items.length) {
        event.preventDefault();
        event.stopPropagation();
        list.focusRow(next, event.shiftKey, disclosure && event.key !== "Tab");
      }
    }}>
    {list.indices.map(index => {
      const gap = list.offsets[index] - end;
      end = list.offsets[index + 1];
      return <React.Fragment key={getKey(items[index])}>
        {gap > 0 && <div aria-hidden="true" style={{ height: gap }} />}
        <div data-virtual-index={index} ref={node => {
          if (node) list.nodes.current.set(index, node);
          else list.nodes.current.delete(index);
        }} style={{ display: "flow-root" }}>{children(items[index], index)}</div>
      </React.Fragment>;
    })}
    <div aria-hidden="true" style={{ height: Math.max(0, list.offsets.at(-1) - end) }} />
  </div>;
}
