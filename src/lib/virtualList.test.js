import { indexAtOffset, itemOffsets } from "./virtualList";

it("uses measured variable heights and includes the last expanded entry", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const offsets = itemOffsets(items, item => item.id, new Map([["b", 350]]), 100);
  expect(offsets).toEqual([0, 100, 450, 550]);
  expect(indexAtOffset(offsets, 99)).toBe(0);
  expect(indexAtOffset(offsets, 100)).toBe(1);
  expect(indexAtOffset(offsets, 449)).toBe(1);
  expect(indexAtOffset(offsets, 450)).toBe(2);
  expect(indexAtOffset(offsets, 900)).toBe(2);
});
