// Lays out text in a box: wraps it, shrinks it until it fits, and aligns it.
// Widths come from the real font, so the result matches the drawn image.

/**
 * @param {{ text: string, font: object, size: number, minSize?: number, w: number, h: number, lines?: number, lineHeight?: number, letterSpacing?: number }} o
 *   font is an opentype.js font
 * @returns {{ size: number, lineHeight: number, lines: { text: string, width: number }[], fits: boolean }}
 */
export function layoutText(o) {
  const text = String(o.text ?? '').replace(/\r\n?/g, '\n');
  const maxLines = Math.max(1, o.lines ?? 99);
  const lh = o.lineHeight ?? 1.15;
  const minSize = Math.min(o.minSize ?? o.size, o.size);
  const spacing = o.letterSpacing ?? 0;
  const measure = (s, size) => o.font.getAdvanceWidth(s, size, { kerning: true, letterSpacing: spacing });

  for (let size = o.size; size >= minSize; size -= Math.max(1, Math.round(size * 0.04))) {
    const lines = wrap(text, o.w, (s) => measure(s, size));
    if (lines.length <= maxLines && lines.length * size * lh <= o.h + size * (lh - 1) + 0.5) {
      return { size, lineHeight: size * lh, lines: lines.map((t) => ({ text: t, width: measure(t, size) })), fits: true };
    }
    if (size === minSize) break;
  }
  // Still too long at the smallest size: keep what fits and end with an ellipsis.
  const size = minSize;
  const room = Math.max(1, Math.min(maxLines, Math.floor((o.h + size * (lh - 1)) / (size * lh)) || 1));
  let lines = wrap(text, o.w, (s) => measure(s, size));
  if (lines.length > room) {
    lines = lines.slice(0, room);
    let last = lines[room - 1];
    while (last.length > 1 && measure(`${last}…`, size) > o.w) last = last.slice(0, -1).trimEnd();
    lines[room - 1] = `${last}…`;
  }
  return { size, lineHeight: size * lh, lines: lines.map((t) => ({ text: t, width: measure(t, size) })), fits: false };
}

/** Breaks text into lines no wider than w. Very long words are split. */
export function wrap(text, w, measure) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(/ +/).filter((x) => x !== '');
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (let word of words) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= w) { line = next; continue; }
      if (line) { out.push(line); line = ''; }
      while (measure(word) > w && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && measure(word.slice(0, cut)) > w) cut--;
        out.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}
