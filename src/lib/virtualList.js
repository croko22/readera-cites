export function itemOffsets(items, getKey, heights, estimate) {
  const offsets = [0];
  for (const item of items) offsets.push(offsets.at(-1) + (heights.get(getKey(item)) || estimate));
  return offsets;
}

export function indexAtOffset(offsets, offset) {
  let low = 0;
  let high = offsets.length - 2;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (offsets[middle + 1] <= offset) low = middle + 1;
    else high = middle;
  }
  return Math.max(0, low);
}
