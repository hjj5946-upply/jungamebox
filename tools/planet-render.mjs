// 행성 합치기의 천체 그림을 그려 src/assets/planet/ 에 WebP 로 저장한다. Chrome 이 필요하다.
//   node tools/planet-render.mjs
// 그림은 게임에서 빙글빙글 돌므로 빛과 그림자는 넣지 않는다(게임이 위에 겹쳐 그린다).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const out = join(import.meta.dirname, "../src/assets/planet");

/* 여기부터는 Chrome 안에서 돈다 */
function draw() {
  const hash = (x, y, z) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1234567);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const fade = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, v) => fade(clamp((v - a) / (b - a)));
  const noise = (x, y, z) => {
    const [X, Y, Z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [u, v, w] = [fade(x - X), fade(y - Y), fade(z - Z)];
    const at = (i, j, k) => hash(X + i, Y + j, Z + k);
    return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
  };
  const fbm = (x, y, z) => noise(x, y, z) * 0.5 + noise(x * 2, y * 2, z * 2) * 0.27 + noise(x * 4, y * 4, z * 4) * 0.15 + noise(x * 8, y * 8, z * 8) * 0.08;
  const rgb = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
  const ramp = (t, ...stops) => {
    const at = clamp(t) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(at));
    const [a, b] = [rgb(stops[i]), rgb(stops[i + 1])];
    return a.map((v, k) => mix(v, b[k], at - i));
  };
  const blend = (a, hex, t) => rgb(hex).map((v, k) => mix(a[k], v, t));
  /** 구덩이. 안은 어둡고 테두리는 밝다 */
  const craters = (n, seed, count, big) => {
    let dark = 0;
    let rim = 0;
    for (let i = 0; i < count; i++) {
      const a = hash(i, seed, 1) * 6.283;
      const c = hash(i, seed, 2) * 0.95;
      const s = Math.sqrt(1 - c * c);
      const size = big * (0.35 + hash(i, seed, 3) * 0.75);
      const d = Math.hypot(n[0] - Math.cos(a) * s, n[1] - Math.sin(a) * s, n[2] - c) / size;
      dark = Math.max(dark, 1 - smooth(0.75, 0.95, d));
      rim = Math.max(rim, smooth(0.8, 1, d) * (1 - smooth(1, 1.25, d)));
    }
    return [dark, rim];
  };
  const rock = (stops, dark, light, seed, count, big) => (n) => {
    const base = ramp(fbm(n[0] * 2.4 + seed, n[1] * 2.4, n[2] * 2.4) * 1.5 - 0.25, ...stops);
    const [d, r] = craters(n, seed, count, big);
    return blend(blend(base, dark, d * 0.6), light, r * 0.6);
  };
  const PAINT = {
    asteroid: rock([0x8a6a58, 0xb08c74, 0xc9a98d], 0x5e463a, 0xe3c7ab, 11, 9, 0.42),
    moon: rock([0xd9d3c4, 0xf0ead8, 0xfffbee], 0xb3aa98, 0xffffff, 5, 12, 0.36),
    mercury: rock([0x6f8fa8, 0x8fb0c4, 0xb4d0dc], 0x4d6b85, 0xd9eef5, 23, 16, 0.27),
    mars: (n) => {
      const base = ramp(fbm(n[0] * 2.2 + 7, n[1] * 2.2, n[2] * 2.2) * 1.7 - 0.35, 0xb53a1e, 0xe8613a, 0xff9563);
      const [d, r] = craters(n, 31, 7, 0.24);
      const cap = smooth(0.8, 0.86, -n[1] + (fbm(n[0] * 5, 1, n[2] * 5) - 0.5) * 0.18);
      return blend(blend(blend(base, 0x8c2a14, d * 0.45), 0xffc09a, r * 0.4), 0xfff4ec, cap);
    },
    venus: (n) => {
      const warp = fbm(n[0] * 1.6 + 3, n[1] * 1.6, n[2] * 1.6) * 2.4;
      return ramp(fbm(n[0] * 1.4 + warp, n[1] * 4 + warp, n[2] * 1.4) * 1.7 - 0.35, 0xe89a2c, 0xffc85c, 0xffe9a8);
    },
    earth: (n) => {
      const land = fbm(n[0] * 1.9 + 4.2, n[1] * 1.9 + 1.3, n[2] * 1.9 + 9);
      const sea = ramp(land * 1.8, 0x1463c9, 0x1f86ec, 0x3fb2ff);
      const ground = ramp((land - 0.52) * 5, 0x43c465, 0x2f9e4f, 0x9ccf62);
      const t = smooth(0.515, 0.53, land);
      const base = sea.map((v, k) => mix(v, ground[k], t));
      const cloud = smooth(0.56, 0.66, fbm(n[0] * 2.4 + 20, n[1] * 4.4, n[2] * 2.4 + 3));
      return blend(blend(base, 0xffffff, smooth(0.87, 0.91, Math.abs(n[1]))), 0xffffff, cloud * 0.9);
    },
    neptune: (n) => {
      const band = n[1] * 5 + fbm(n[0] * 1.5, n[1] * 3, n[2] * 1.5) * 1.6;
      const base = ramp(0.5 + Math.sin(band * 2) * 0.35, 0x3730c9, 0x5a5cf0, 0x8d9bff);
      const spot = Math.hypot((n[0] + 0.35) / 0.3, (n[1] - 0.3) / 0.15);
      return blend(blend(base, 0x241d8f, 1 - smooth(0.75, 1, spot)), 0xe4e8ff, smooth(0.66, 0.74, fbm(n[0] * 2, n[1] * 9, n[2] * 2)) * 0.8);
    },
    saturn: (n) => ramp(0.5 + Math.sin(n[1] * 11 + fbm(n[0] * 1.2, n[1] * 2, n[2] * 1.2) * 1.4) * 0.3 + Math.sin(n[1] * 23) * 0.14, 0xd9a05b, 0xf3cb86, 0xffeabf),
    jupiter: (n) => {
      const warp = (fbm(n[0] * 3 + 5, n[1] * 6, n[2] * 3) - 0.5) * 1.5;
      const base = ramp(0.5 + Math.sin(n[1] * 13 + warp * 1.6) * 0.42 + warp * 0.2, 0xb9582f, 0xe9a06a, 0xffe6cd, 0xfff6ea);
      const spot = Math.hypot((n[0] - 0.38) / 0.27, (n[1] - 0.38) / 0.16);
      return blend(blend(base, 0xfff0e0, 1 - smooth(1, 1.25, spot)), 0xd8452b, 1 - smooth(0.8, 0.95, spot));
    },
    sun: (n) => {
      const warp = fbm(n[0] * 2.5, n[1] * 2.5, n[2] * 2.5) * 2;
      return ramp(fbm(n[0] * 3.4 + warp, n[1] * 3.4 + warp, n[2] * 3.4) * 1.9 - 0.4, 0xff7a0f, 0xffa51f, 0xffcf3a, 0xfff09a);
    },
  };
  const list = {};
  for (const [name, paint] of Object.entries(PAINT)) {
    const size = name === "asteroid" || name === "moon" || name === "mercury" ? 128 : 288;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sum = [0, 0, 0, 0];
        for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
          const u = ((x + ox) / size) * 2 - 1;
          const v = ((y + oy) / size) * 2 - 1;
          const far = Math.hypot(u, v) / (name === "asteroid" ? 0.9 + noise((u / Math.hypot(u, v)) * 1.6 + 9, (v / Math.hypot(u, v)) * 1.6 + 9, 2) * 0.12 : 0.995);
          if (far > 1) continue;
          const color = paint([u, v, Math.sqrt(1 - far * far)]);
          const edge = 1 - far ** 6 * 0.18;
          for (let k = 0; k < 3; k++) sum[k] += color[k] * edge;
          sum[3]++;
        }
        const at = (y * size + x) * 4;
        for (let k = 0; k < 3; k++) image.data[at + k] = sum[3] ? sum[k] / sum[3] : 0;
        image.data[at + 3] = (sum[3] / 4) * 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    list[name] = canvas.toDataURL("image/webp", 0.9);
  }
  const pre = document.createElement("pre");
  pre.textContent = JSON.stringify(list);
  document.body.append(pre);
}

const dir = mkdtempSync(join(tmpdir(), "planet-render-"));
try {
  const page = join(dir, "page.html");
  writeFileSync(page, `<meta charset="utf8"><body><script>(${draw})()</script>`);
  const html = execFileSync(CHROME, ["--headless=new", "--dump-dom", `--user-data-dir=${join(dir, "profile")}`, "--no-first-run", `file:///${page.replaceAll("\\", "/")}`], { encoding: "utf8", maxBuffer: 1 << 26 });
  const list = JSON.parse(html.match(/<pre>(.*?)<\/pre>/s)[1]);
  for (const [name, url] of Object.entries(list)) {
    writeFileSync(join(out, `${name}.webp`), Buffer.from(url.split(",")[1], "base64"));
    console.log(name);
  }
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
