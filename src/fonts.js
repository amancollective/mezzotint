// A small font registry: a family name and a weight find the closest file.
// Works with opentype.js fonts in Node and in the browser.

export class Fonts {
  constructor() { this.families = new Map(); }

  /** @param {object} font an opentype.js font; family and weight are read from it unless given */
  add(font, { family, weight, italic } = {}) {
    const name = (family || font.names.preferredFamily?.en || font.names.fontFamily?.en || '').trim();
    const w = weight ?? font.tables?.os2?.usWeightClass ?? 400;
    const it = italic ?? Boolean(font.tables?.os2 && (font.tables.os2.fsSelection & 1));
    const key = name.toLowerCase();
    if (!this.families.has(key)) this.families.set(key, { name, faces: [] });
    this.families.get(key).faces.push({ weight: w, italic: it, font });
    return name;
  }

  list() { return [...this.families.values()].map((f) => ({ family: f.name, weights: [...new Set(f.faces.map((x) => x.weight))].sort((a, b) => a - b) })); }

  /** The face closest to the weight asked for, or null when the family isn't loaded. */
  pick(family, weight = 400, italic = false) {
    const fam = this.families.get(String(family ?? '').trim().toLowerCase());
    if (!fam) return null;
    const faces = fam.faces.filter((f) => f.italic === italic).length ? fam.faces.filter((f) => f.italic === italic) : fam.faces;
    return faces.reduce((best, f) => (Math.abs(f.weight - weight) < Math.abs(best.weight - weight) ? f : best)).font;
  }
}
