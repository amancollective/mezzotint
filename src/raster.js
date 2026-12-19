// Turns SVG into PNG or JPG.
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';

function draw(svg, scale) {
  return new Resvg(svg, { fitTo: { mode: 'zoom', value: scale }, font: { loadSystemFonts: false }, imageRendering: 0, shapeRendering: 2, textRendering: 1 }).render();
}

export function toPng(svg, scale = 1) {
  return Buffer.from(draw(svg, scale).asPng());
}

/** JPG has no see-through parts, so they're laid on white. */
export function toJpg(svg, quality = 88, scale = 1) {
  const img = draw(svg, scale);
  const px = img.pixels;
  const data = Buffer.alloc(px.length);
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    // resvg's pixels have their colour already multiplied by alpha.
    data[i] = px[i] + (255 - a);
    data[i + 1] = px[i + 1] + (255 - a);
    data[i + 2] = px[i + 2] + (255 - a);
    data[i + 3] = 255;
  }
  return Buffer.from(jpeg.encode({ data, width: img.width, height: img.height }, quality).data);
}
