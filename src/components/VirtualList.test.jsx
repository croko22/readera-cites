import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { VirtualList } from "./VirtualList";

it("windows an expanded collection and retains the last entry through document scrolling", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: -window.scrollY, height: 0 }));
  const items = Array.from({ length: 1000 }, (_, id) => ({ id }));
  render(<VirtualList items={items} getKey={item => item.id} estimateHeight={100}>
    {item => <button>Entry {item.id}</button>}
  </VirtualList>);
  expect(screen.getAllByRole("button").length).toBeLessThan(30);
  Object.defineProperty(window, "scrollY", { configurable: true, value: 99900 });
  fireEvent.scroll(window);
  expect(await screen.findByRole("button", { name: "Entry 999" })).toBeInTheDocument();
  expect(screen.getAllByRole("button").length).toBeLessThan(30);
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("keeps focused rows mounted and tabs to logical neighbors across the window", async () => {
  const items = Array.from({ length: 1000 }, (_, id) => ({ id }));
  render(<VirtualList items={items} getKey={item => item.id} estimateHeight={100}>
    {item => <button>Keyboard {item.id}</button>}
  </VirtualList>);
  screen.getByRole("button", { name: "Keyboard 0" }).focus();
  Object.defineProperty(window, "scrollY", { configurable: true, value: 99900 });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: -window.scrollY, height: 0 }));
  fireEvent.scroll(window);
  await screen.findByRole("button", { name: "Keyboard 999" });
  expect(screen.getByRole("button", { name: "Keyboard 0" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement, { key: "Tab" });
  await waitFor(() => expect(screen.getByRole("button", { name: "Keyboard 1" })).toHaveFocus());
  fireEvent.keyDown(document.activeElement, { key: "Tab", shiftKey: true });
  await waitFor(() => expect(screen.getByRole("button", { name: "Keyboard 0" })).toHaveFocus());
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});

it("remeasures variable rows, invalidates width-dependent heights and disconnects observers", async () => {
  const observers = [];
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback) { this.callback = callback; this.disconnect = vi.fn(); observers.push(this); }
    observe() {}
  });
  const snapshot = {};
  const items = Array.from({ length: 1000 }, (_, id) => ({ id }));
  const { container, unmount } = render(<VirtualList snapshot={snapshot} items={items} getKey={item => item.id} estimateHeight={100}>
    {item => <button>Measured {item.id}</button>}
  </VirtualList>);
  const root = container.querySelector("[data-virtual-list]");
  const row = container.querySelector('[data-virtual-index="0"]');
  const { act } = await import("@testing-library/react");
  act(() => observers.at(-1).callback([
    { target: root, contentRect: { width: 1000 } },
    { target: row, borderBoxSize: [{ blockSize: 350 }] },
  ]));
  expect(snapshot.heights.get(0)).toBe(350);
  expect(container.querySelector('[aria-hidden="true"]').style.height).toBe("99000px");
  act(() => observers.at(-1).callback([{ target: root, contentRect: { width: 375 } }]));
  expect(snapshot.heights.size).toBe(0);
  unmount();
  expect(observers.every(observer => observer.disconnect.mock.calls.length > 0)).toBe(true);
  vi.unstubAllGlobals();
});

it("anchors the viewport by +250 after an above-viewport row grows from 100 to 350", async () => {
  const observers = [];
  const { act } = await import("@testing-library/react");
  Object.defineProperty(window, "scrollY", { configurable: true, value: 500 });
  vi.spyOn(window, "scrollTo").mockImplementation((x, y) => {
    Object.defineProperty(window, "scrollY", { configurable: true, value: y });
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: -window.scrollY, height: 0 }));
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {}
    disconnect() {}
  });
  const items = Array.from({ length: 100 }, (_, id) => ({ id }));
  const snapshot = { heights: new Map([[1, 100]]) };
  const { container } = render(<VirtualList snapshot={snapshot} items={items} getKey={item => item.id} estimateHeight={100}>
    {item => <button>Growing {item.id}</button>}
  </VirtualList>);
  const row = container.querySelector('[data-virtual-index="1"]');
  expect(row).not.toBeNull();
  act(() => observers.at(-1).callback([{ target: row, borderBoxSize: [{ blockSize: 350 }] }]));
  expect(snapshot.heights.get(1)).toBe(350);
  expect(window.scrollTo).toHaveBeenLastCalledWith(0, 750);
  expect(window.scrollY).toBe(750);
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});
