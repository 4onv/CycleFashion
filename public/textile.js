// A local material study. Our original eight cutouts supply texture and folds.
// Color and silhouette are descriptive only. No member photo is required.
const templates = new Map([
  ["coat", [0, 78]],
  ["stripe", [1, 99]],
  ["varsity", [2, 55]],
  ["flower", [3, 127]],
  ["rugby", [4, 61]],
  ["cardi", [5, 174]],
  ["tee", [6, 115]],
  ["hood", [8, 65]],
]);
const sources = new Map();
const dyes = new Map();
async function sprite(id) {
  const path = id === 0 ? "jacket.webp" : "rack.webp";
  if (!sources.has(path)) {
    const image = new Image();
    image.src = path;
    sources.set(
      path,
      image
        .decode()
        .then(() => image)
        .catch((e) => {
          sources.delete(path);
          throw e;
        }),
    );
  }
  return sources.get(path);
}
function region(study, source, index, w) {
  const span = source.naturalWidth / (index === 0 ? 1 : 3);
  const pos = Math.max(0, index - 1);
  study.drawImage(
    source,
    (pos % 3) * span,
    Math.floor(pos / 3) * span,
    span,
    span,
    0,
    0,
    w,
    w,
  );
}
function renderDye(index, base, color, source) {
  const canvas = document.createElement("canvas"),
    w = index === 0 ? 620 : 418;
  canvas.width = canvas.height = w;
  const ctx = canvas.getContext("2d");
  region(ctx, source, index, w);
  const material = ctx.getImageData(0, 0, w, w),
    data = material.data;
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));
  // Build a 256-entry tone curve. A different midtone per silhouette protects
  // the hardware and stitch highlights when a pale knit becomes a dark one.
  const table = [r, g, b].map((channel) =>
    Uint8ClampedArray.from({ length: 256 }, (_, l) => {
      const pivot = channel * 0.91 + 10;
      if (l < base) return pivot * (0.13 + (0.87 * l) / base);
      const amount = (l - base) / (255 - base);
      return pivot + (252 - pivot) * (amount * 0.47 + 0.53 * amount * amount);
    }),
  );
  for (let p = 0; p < data.length; p += 4) {
    if (data[p + 3] === 0) continue;
    const v = (54 * data[p] + 183 * data[p + 1] + 19 * data[p + 2]) >> 8;
    if ((index === 1 || index === 2 || index === 3 || index === 4) && v > 167)
      continue;
    data[p] = table[0][v];
    data[p + 1] = table[1][v];
    data[p + 2] = table[2][v];
  }
  ctx.putImageData(material, 0, 0);
  return canvas;
}
export async function textile(style, color) {
  if (!templates.has(style) || !/^#[0-9a-f]{6}$/i.test(color))
    throw Error("Unknown template");
  const key = style + color;
  if (!dyes.has(key)) {
    const [index, base] = templates.get(style);
    if (dyes.size >= 24) dyes.delete(dyes.keys().next().value);
    dyes.set(
      key,
      sprite(index)
        .then((source) => renderDye(index, base, color, source))
        .catch((err) => {
          dyes.delete(key);
          throw err;
        }),
    );
  }
  return dyes.get(key);
}
class Textile extends HTMLElement {
  async connectedCallback() {
    try {
      const source = await textile(this.dataset.style, this.dataset.color);
      if (!this.isConnected) return;
      const canvas = document.createElement("canvas");
      const w = this.getBoundingClientRect().width;
      canvas.width = canvas.height = w > 0 && w < 150 ? 180 : source.width;
      canvas
        .getContext("2d")
        .drawImage(source, 0, 0, canvas.width, canvas.height);
      this.replaceChildren(canvas);
    } catch {
      // Retain the original vector illustration if WebP decoding is unavailable.
    }
  }
}
customElements.define("cycle-textile", Textile);
