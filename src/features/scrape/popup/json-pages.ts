// Limit the size of a single text layout, even when a JSON string contains a very long line.
export const JSON_PAGE_CHARS = 48_000;
export function jsonPageOffsets(text: string): number[] {
  const offsets = [0];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + JSON_PAGE_CHARS, text.length);
    if (end < text.length) {
      const newline = text.slice(start, end).lastIndexOf('\n');
      if (newline >= JSON_PAGE_CHARS / 2) end = start + newline + 1;
      else if (text.charCodeAt(end - 1) >= 0xd800 && text.charCodeAt(end - 1) <= 0xdbff) end--;
    }
    offsets.push(end);
    start = end;
  }
  return offsets;
}
