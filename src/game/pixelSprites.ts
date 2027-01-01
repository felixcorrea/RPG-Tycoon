import { GATE_THEME_MAP } from './catalog';
import { AdventurerClass, GateArchStyle, GateThemeId, MonsterKind, Race } from './types';

export interface PixelSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  anchorX: number; // pixel x corresponding to tile center
  anchorY: number; // pixel y corresponding to tile center (ground diamond middle)
}

// Helper: low-level pixel painter with crisp 1x1 pixel plotting, outlines, dithering & isometric fills
class PixelPainter {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public w: number;
  public h: number;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
  }

  public px(x: number, y: number, color: string) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(ix, iy, 1, 1);
  }

  public rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  public line(x0: number, y0: number, x1: number, y1: number, color: string) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0);
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.px(ix0, iy0, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  public ellipse(cx: number, cy: number, rx: number, ry: number, color: string) {
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1.0) this.px(x, y, color);
      }
    }
  }

  public poly(pts: Array<[number, number]>, color: string, ditherColor?: string) {
    let minY = this.h;
    let maxY = 0;
    for (const [, y] of pts) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    minY = Math.max(0, Math.floor(minY));
    maxY = Math.min(this.h - 1, Math.ceil(maxY));
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= y + 0.01 && y2 > y + 0.01) || (y2 <= y + 0.01 && y1 > y + 0.01)) {
          const t = (y + 0.01 - y1) / (y2 - y1);
          xs.push(x1 + t * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xStart = Math.max(0, Math.floor(xs[i]));
        const xEnd = Math.min(this.w - 1, Math.ceil(xs[i + 1]));
        for (let x = xStart; x <= xEnd; x++) {
          if (ditherColor && (x + y) % 2 === 0 && Math.sin(x * 3.7 + y * 5.3) > 0.35) {
            this.px(x, y, ditherColor);
          } else {
            this.px(x, y, color);
          }
        }
      }
    }
  }

  public isoDiamond(cx: number, cy: number, hw: number, hh: number, color: string, dither?: string) {
    this.poly(
      [
        [cx, cy - hh],
        [cx + hw, cy],
        [cx, cy + hh],
        [cx - hw, cy],
      ],
      color,
      dither
    );
  }

  public isoBox(
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    h: number,
    top: string,
    left: string,
    right: string,
    leftDark?: string,
    rightDark?: string,
    brickLines?: boolean
  ) {
    // Left face
    this.poly(
      [
        [cx - hw, cy],
        [cx, cy + hh],
        [cx, cy + hh - h],
        [cx - hw, cy - h],
      ],
      left,
      leftDark
    );
    // Right face
    this.poly(
      [
        [cx + hw, cy],
        [cx, cy + hh],
        [cx, cy + hh - h],
        [cx + hw, cy - h],
      ],
      right,
      rightDark
    );
    // Top face
    this.isoDiamond(cx, cy - h, hw, hh, top);

    if (brickLines) {
      const mortar = 'rgba(28,18,12,0.22)';
      for (let row = 2; row < h - 1; row += 3) {
        this.line(cx - hw + 1, cy - row, cx - 1, cy + hh - row, mortar);
        this.line(cx + 1, cy + hh - row, cx + hw - 1, cy - row, mortar);
      }
    }
  }

  public isoGable(
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    peak: number,
    left: string,
    right: string,
    leftHi: string,
    rightDark: string,
    ridge: string
  ) {
    // Left slope
    this.poly(
      [
        [cx - hw - 1, cy + 1],
        [cx, cy + hh + 1],
        [cx, cy - peak],
      ],
      left,
      leftHi
    );
    // Right slope
    this.poly(
      [
        [cx + hw + 1, cy + 1],
        [cx, cy + hh + 1],
        [cx, cy - peak],
      ],
      right,
      rightDark
    );
    // Crisp shingle rows
    for (let i = 2; i < peak + hh; i += 3) {
      const t = i / (peak + hh);
      const lx = Math.round(cx - (hw + 1) * t);
      const ly = Math.round(cy - peak + (peak + 1) * t);
      const mx = cx;
      const my = Math.round(cy - peak + (peak + hh + 1) * t);
      this.line(lx, ly, mx - 1, my, 'rgba(24,14,10,0.24)');
      const rx = Math.round(cx + (hw + 1) * t);
      this.line(mx + 1, my, rx, ly, 'rgba(18,10,8,0.28)');
    }
    this.line(cx, cy - peak, cx, cy + hh + 1, ridge);
  }

  public outline(ink = '#231810') {
    const img = this.ctx.getImageData(0, 0, this.w, this.h);
    const data = img.data;
    const copy = new Uint8ClampedArray(data);
    const r = parseInt(ink.slice(1, 3), 16);
    const g = parseInt(ink.slice(3, 5), 16);
    const b = parseInt(ink.slice(5, 7), 16);

    const alphaAt = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return copy[(y * this.w + x) * 4 + 3];
    };

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const idx = (y * this.w + x) * 4;
        if (copy[idx + 3] > 180) continue;
        if (
          alphaAt(x - 1, y) > 180 ||
          alphaAt(x + 1, y) > 180 ||
          alphaAt(x, y - 1) > 180 ||
          alphaAt(x, y + 1) > 180
        ) {
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }

  public toSprite(anchorX: number, anchorY: number): PixelSprite {
    return { canvas: this.canvas, w: this.w, h: this.h, anchorX, anchorY };
  }
}

// =========================================================================
// TERRAIN TILE SPRITES (34x18 crisp logical pixels, rendered at 2x = 68x36)
// =========================================================================
const terrainCache = new Map<string, PixelSprite>();

export function getTerrainSprite(kind: string): PixelSprite {
  const existing = terrainCache.get(kind);
  if (existing) return existing;

  const p = new PixelPainter(36, 20);
  const cx = 18;
  const cy = 9;

  if (kind.startsWith('grass_')) {
    const shade = kind.endsWith('0') ? 0 : kind.endsWith('1') ? 1 : kind.endsWith('2') ? 2 : 3;
    const base = ['#5e9442', '#568a3c', '#689e48', '#3c5439'][shade];
    const hi = ['#72aa4e', '#69a04a', '#7eb556', '#466142'][shade];
    const lo = ['#4b7a34', '#44702e', '#528238', '#30452e'][shade];
    p.isoDiamond(cx, cy, 17, 8.5, base);
    // Subtle stippled pixel grass blades
    for (let i = 0; i < 18; i++) {
      const dx = Math.round(((i * 7 + shade * 5) % 24) - 12);
      const dy = Math.round(((i * 11 + shade * 3) % 10) - 5);
      if (Math.abs(dx) / 15 + Math.abs(dy) / 7.5 < 0.92) {
        p.px(cx + dx, cy + dy, i % 3 === 0 ? hi : lo);
        if (i % 6 === 0 && shade < 3) p.px(cx + dx, cy + dy - 1, hi);
      }
    }
    if (kind === 'grass_flower1') {
      p.px(cx - 4, cy + 1, '#fff3a1');
      p.px(cx - 3, cy + 1, '#f0b83e');
      p.px(cx + 4, cy - 2, '#f5f0dc');
      p.px(cx + 5, cy - 2, '#f29cb8');
    } else if (kind === 'grass_flower2') {
      p.px(cx + 2, cy + 2, '#f5c2d1');
      p.px(cx + 3, cy + 2, '#e36b89');
      p.px(cx - 5, cy - 1, '#ffe47a');
    }
  } else if (kind === 'path' || kind === 'path_stone') {
    p.isoDiamond(cx, cy, 17, 8.5, '#b8a682');
    // Warm mortar & individual flagstone pixels
    const stones: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#cfc0a0'],
      [0, -4, 4, 3, '#c4b492'],
      [5, -2, 5, 3, '#d4c6a6'],
      [-9, 0, 5, 3, '#bfb08d'],
      [-2, 0, 6, 3, '#d6c8a8'],
      [6, 1, 5, 3, '#c7b796'],
      [-5, 3, 5, 2, '#b09e7a'],
      [1, 3, 5, 3, '#cbb997'],
    ];
    for (const [sx, sy, sw, sh, col] of stones) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#8c7b5c');
      p.px(cx + sx, cy + sy, '#e3d6b8');
    }
  } else if (kind === 'path_wood') {
    p.isoDiamond(cx, cy, 17, 8.5, '#7a4e26');
    p.isoDiamond(cx, cy, 15, 7.5, '#996838');
    for (let i = -10; i <= 10; i += 3) {
      p.line(cx + i, cy - 5, cx + i - 3, cy + 3, '#5c3919');
    }
    p.line(cx - 12, cy - 1, cx, cy - 6, '#bd8a55');
    p.line(cx, cy - 6, cx + 12, cy - 1, '#bd8a55');
    p.px(cx - 4, cy + 1, '#4a2c12');
    p.px(cx + 4, cy - 1, '#4a2c12');
    p.px(cx + 0, cy + 3, '#c99660');
  } else if (kind === 'path_dirt_road') {
    p.isoDiamond(cx, cy, 17, 8.5, '#997149');
    p.line(cx - 9, cy - 1, cx + 1, cy - 4, '#b5895d');
    p.line(cx - 5, cy + 3, cx + 7, cy + 0, '#785432');
    p.px(cx - 6, cy + 1, '#bd9266');
    p.px(cx + 2, cy - 2, '#69492a');
    p.px(cx + 6, cy + 2, '#a89f91');
    p.px(cx - 2, cy + 2, '#b0a596');
    p.px(cx + 0, cy - 1, '#855f3b');
  } else if (kind === 'path_marble') {
    p.isoDiamond(cx, cy, 17, 8.5, '#c9c2b2');
    const slabs: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#eae5d8'],
      [0, -4, 5, 3, '#e0dacb'],
      [6, -2, 4, 3, '#ede8dc'],
      [-8, 1, 5, 3, '#ded7c8'],
      [-1, 0, 6, 3, '#f2ede2'],
      [6, 1, 4, 3, '#e3ddd0'],
      [-4, 3, 5, 2, '#d6cfbf'],
      [2, 3, 4, 2, '#e8e2d3'],
    ];
    for (const [sx, sy, sw, sh, col] of slabs) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#99907d');
      p.px(cx + sx, cy + sy, '#ffffff');
    }
    // Delicate gold inlay edge highlights
    p.px(cx - 12, cy + 0, '#ebd07c');
    p.px(cx + 12, cy + 0, '#ebd07c');
    p.px(cx, cy - 6, '#ebd07c');
    p.px(cx, cy + 6, '#ebd07c');
  } else if (kind === 'path_cobble_dark') {
    p.isoDiamond(cx, cy, 17, 8.5, '#3b3842');
    const darkStones: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#524e5c'],
      [0, -4, 4, 3, '#4a4654'],
      [5, -2, 5, 3, '#5a5566'],
      [-9, 0, 5, 3, '#474350'],
      [-2, 0, 6, 3, '#5d5869'],
      [6, 1, 5, 3, '#4e4a57'],
      [-5, 3, 5, 2, '#433f4a'],
      [1, 3, 5, 3, '#54505e'],
    ];
    for (const [sx, sy, sw, sh, col] of darkStones) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#26242b');
      p.px(cx + sx, cy + sy, '#7b758a');
    }
  } else if (kind === 'path_moss') {
    p.isoDiamond(cx, cy, 17, 8.5, '#596e47');
    const mossStones: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#a8a28c'],
      [1, -3, 4, 3, '#9c9681'],
      [-8, 1, 4, 2, '#918d7a'],
      [-1, 0, 6, 3, '#b5af98'],
      [6, 0, 4, 3, '#9e9882'],
      [-3, 3, 5, 2, '#8d8875'],
      [3, 3, 4, 2, '#a39e88'],
    ];
    for (const [sx, sy, sw, sh, col] of mossStones) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#445435');
      p.px(cx + sx, cy + sy, '#ccc7b4');
    }
    p.px(cx - 2, cy - 2, '#78a350');
    p.px(cx + 5, cy - 1, '#85b359');
    p.px(cx - 5, cy + 2, '#699145');
  } else if (kind === 'path_grass_trail') {
    // Soft green clover meadow border with warm sunlit stepping stones
    p.isoDiamond(cx, cy, 17, 8.5, '#5b8f3e');
    p.isoDiamond(cx, cy, 13, 6.5, '#b8a06e');
    const stepStones: Array<[number, number, number, number, string]> = [
      [-6, -2, 4, 2, '#d9c89a'],
      [0, -3, 5, 3, '#e3d4a8'],
      [5, -1, 4, 2, '#cfbd8f'],
      [-8, 1, 4, 2, '#cbb889'],
      [-2, 1, 5, 2, '#e6d8ae'],
      [4, 2, 4, 2, '#d6c496'],
    ];
    for (const [sx, sy, sw, sh, col] of stepStones) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.px(cx + sx, cy + sy, '#f5ebd0');
    }
    // Clover edging & tiny daisies
    p.px(cx - 12, cy + 0, '#78ba52');
    p.px(cx + 11, cy - 1, '#78ba52');
    p.px(cx - 4, cy + 5, '#fff09e');
    p.px(cx + 5, cy - 4, '#fff7cc');
    p.px(cx - 9, cy - 3, '#4c7d32');
    p.px(cx + 8, cy + 4, '#4c7d32');
  } else if (kind === 'path_jungle') {
    // Lush rainforest path: deep emerald ferns, twisted roots & mossy sandstone slabs
    p.isoDiamond(cx, cy, 17, 8.5, '#2b5e35');
    p.isoDiamond(cx, cy, 14, 7, '#4d4a31');
    const jungleSlabs: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#8f8c68'],
      [1, -3, 5, 3, '#9e9a73'],
      [-8, 1, 4, 2, '#7d7a59'],
      [-2, 0, 6, 3, '#a8a47c'],
      [5, 0, 5, 3, '#8a8762'],
      [-3, 3, 5, 2, '#737050'],
      [3, 3, 4, 2, '#96926c'],
    ];
    for (const [sx, sy, sw, sh, col] of jungleSlabs) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#363b22');
      p.px(cx + sx, cy + sy, '#c2be95');
    }
    // Tropical vines & curled emerald ferns around edges
    p.line(cx - 13, cy + 0, cx - 8, cy - 3, '#46a856');
    p.line(cx + 8, cy + 3, cx + 13, cy + 0, '#46a856');
    p.px(cx - 10, cy + 3, '#7be082');
    p.px(cx + 9, cy - 3, '#7be082');
    p.px(cx + 0, cy - 5, '#58c769');
    p.px(cx - 1, cy + 5, '#358c44');
    p.px(cx + 4, cy + 1, '#6ed477');
    p.px(cx - 5, cy - 1, '#267034');
    // Tiny hibiscus fleck
    p.px(cx + 11, cy - 2, '#ff8f70');
  } else if (kind === 'path_sand') {
    // Sun-baked sandstone promenade drifted with golden sand ripples
    p.isoDiamond(cx, cy, 17, 8.5, '#d9b56c');
    const sandSlabs: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#e8cb8e'],
      [0, -4, 5, 3, '#f0d79e'],
      [6, -2, 4, 3, '#dec080'],
      [-8, 0, 5, 3, '#e0c284'],
      [-2, 0, 6, 3, '#f5dea8'],
      [5, 1, 5, 3, '#e6c88a'],
      [-4, 3, 5, 2, '#cfa963'],
      [2, 3, 4, 2, '#ebd094'],
    ];
    for (const [sx, sy, sw, sh, col] of sandSlabs) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#a88342');
      p.px(cx + sx, cy + sy, '#fff2c9');
    }
    // Turquoise oasis corner inlays & drifted sand rim
    p.px(cx - 12, cy + 0, '#42b8b2');
    p.px(cx + 12, cy + 0, '#42b8b2');
    p.px(cx, cy - 6, '#fff2c9');
    p.px(cx, cy + 6, '#bd964f');
  } else if (kind === 'path_ice') {
    // Frosted glacial crystal ice bricks rimmed with snow
    p.isoDiamond(cx, cy, 17, 8.5, '#d6eefc');
    const iceBlocks: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#8fd2eb'],
      [0, -4, 5, 3, '#a8e1f5'],
      [6, -2, 4, 3, '#7fc5e0'],
      [-8, 0, 5, 3, '#97d8f0'],
      [-2, 0, 6, 3, '#b8ebfc'],
      [5, 1, 5, 3, '#88cde6'],
      [-4, 3, 5, 2, '#70b8d4'],
      [2, 3, 4, 2, '#a3ddf2'],
    ];
    for (const [sx, sy, sw, sh, col] of iceBlocks) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#4c8fb0');
      p.px(cx + sx, cy + sy, '#ffffff');
    }
    // Diagonal ice sheen lines & frost glint
    p.line(cx - 3, cy + 1, cx + 1, cy - 2, '#e8fbff');
    p.line(cx + 6, cy + 2, cx + 8, cy + 0, '#ffffff');
    p.px(cx - 11, cy - 1, '#ffffff');
    p.px(cx + 11, cy + 1, '#ffffff');
    p.px(cx - 1, cy - 5, '#7de5ff');
  } else if (kind === 'path_swamp') {
    // Half-sunken dark-timber bog boardwalk with murky moss & reeds
    p.isoDiamond(cx, cy, 17, 8.5, '#3b4a30');
    p.isoDiamond(cx, cy, 14, 7, '#594f3c');
    for (let i = -9; i <= 9; i += 3) {
      p.line(cx + i, cy - 5, cx + i - 3, cy + 4, '#2e291e');
      p.px(cx + i - 1, cy - 2, '#75684f');
    }
    // Damp moss patches & glowing swamp spore dots
    p.rect(cx - 8, cy + 1, 3, 2, '#5a7842');
    p.rect(cx + 5, cy - 3, 3, 2, '#52703b');
    p.px(cx - 12, cy + 0, '#2d4d45');
    p.px(cx + 11, cy + 1, '#2d4d45');
    p.px(cx - 5, cy + 3, '#a4e36f');
    p.px(cx + 6, cy - 2, '#99db65');
    p.px(cx + 1, cy + 4, '#394f29');
  } else if (kind === 'path_ash') {
    // Cracked charcoal basalt plates with glowing molten magma seams
    p.isoDiamond(cx, cy, 17, 8.5, '#2b2429');
    const ashPlates: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#47404a'],
      [0, -4, 5, 3, '#524954'],
      [6, -2, 4, 3, '#3f3842'],
      [-8, 0, 5, 3, '#443d47'],
      [-2, 0, 6, 3, '#544c57'],
      [5, 1, 5, 3, '#423a45'],
      [-4, 3, 5, 2, '#38313b'],
      [2, 3, 4, 2, '#4c444f'],
    ];
    for (const [sx, sy, sw, sh, col] of ashPlates) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#1d181c');
      p.px(cx + sx, cy + sy, '#6e6473');
    }
    // Molten ember veins glowing between basalt stones
    p.px(cx - 1, cy - 1, '#ff6d1f');
    p.px(cx + 0, cy - 1, '#ffd05c');
    p.px(cx + 4, cy + 1, '#e8501c');
    p.px(cx - 5, cy + 2, '#ff7b29');
    p.px(cx - 11, cy + 0, '#c43b14');
    p.px(cx + 11, cy - 1, '#ff9d3b');
  } else if (kind === 'path_mystic') {
    // Arcane violet-slate paving inlaid with luminous cyan/gold runes
    p.isoDiamond(cx, cy, 17, 8.5, '#3b3263');
    const runeSlabs: Array<[number, number, number, number, string]> = [
      [-6, -3, 5, 3, '#63569e'],
      [0, -4, 5, 3, '#7264b0'],
      [6, -2, 4, 3, '#594c91'],
      [-8, 0, 5, 3, '#5d5099'],
      [-2, 0, 6, 3, '#796ab8'],
      [5, 1, 5, 3, '#61549c'],
      [-4, 3, 5, 2, '#514685'],
      [2, 3, 4, 2, '#6d5fab'],
    ];
    for (const [sx, sy, sw, sh, col] of runeSlabs) {
      p.rect(cx + sx, cy + sy, sw, sh, col);
      p.rect(cx + sx, cy + sy + sh, sw, 1, '#2c244d');
      p.px(cx + sx, cy + sy, '#a99cff');
    }
    // Glowing cyan rune diamond center & gold starlight corner pips
    p.px(cx, cy - 1, '#82f5ff');
    p.px(cx - 1, cy + 0, '#82f5ff');
    p.px(cx + 1, cy + 0, '#82f5ff');
    p.px(cx, cy + 1, '#82f5ff');
    p.px(cx, cy + 0, '#ffffff');
    p.px(cx - 12, cy + 0, '#ffd86b');
    p.px(cx + 12, cy + 0, '#ffd86b');
    p.px(cx, cy - 6, '#e6b8ff');
    p.px(cx, cy + 6, '#e6b8ff');
  } else if (kind === 'bridge') {
    p.isoDiamond(cx, cy, 17, 8.5, '#3b7c9e');
    // Wooden plank deck
    p.isoDiamond(cx, cy - 1, 15, 7.5, '#9c6c3b');
    for (let i = -10; i <= 10; i += 3) {
      p.line(cx + i, cy - 5, cx + i - 3, cy + 3, '#613f1e');
    }
    p.line(cx - 14, cy - 1, cx, cy - 8, '#c29259');
    p.line(cx, cy - 8, cx + 14, cy - 1, '#c29259');
    p.line(cx - 14, cy + 1, cx, cy + 8, '#6e4924');
    p.line(cx, cy + 8, cx + 14, cy + 1, '#6e4924');
  } else if (kind.startsWith('water_')) {
    const f = kind.endsWith('1') ? 1 : 0;
    p.isoDiamond(cx, cy, 17, 8.5, f ? '#3684ab' : '#327da3');
    p.line(cx - 8 + f * 2, cy - 2, cx - 2 + f * 2, cy - 2, '#78c9e8');
    p.line(cx + 1 - f * 2, cy + 2, cx + 7 - f * 2, cy + 2, '#62b6d9');
    p.px(cx - 1, cy - 4 + f, '#b5ebff');
    p.px(cx + 6, cy + 0 - f, '#9be0fc');
  } else if (kind.startsWith('sand_')) {
    const isLocked = kind === 'sand_locked';
    const isDune = kind === 'sand_dune';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#998259' : shade ? '#d9b56c' : '#e3c278';
    const hi = isLocked ? '#b0986b' : '#f2d99b';
    const lo = isLocked ? '#7a6543' : '#ba944f';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    // Wind-rippled sand lines
    p.line(cx - 9, cy - 2, cx - 2, cy - 3, hi);
    p.line(cx + 1, cy + 1, cx + 8, cy + 0, hi);
    p.line(cx - 6, cy + 3, cx + 2, cy + 2, lo);
    if (isDune) {
      p.line(cx - 10, cy + 0, cx - 1, cy - 4, hi);
      p.line(cx - 1, cy - 4, cx + 7, cy - 1, lo);
      p.px(cx + 2, cy - 5, hi);
    }
    // Tiny desert pebbles & shimmering sand grains
    p.px(cx - 4 + shade * 2, cy - 1, lo);
    p.px(cx + 5 - shade, cy + 3, lo);
    if (!isLocked) {
      p.px(cx - 2, cy + 4, '#fff0c2');
      p.px(cx + 7, cy - 2, '#fff0c2');
    }
  } else if (kind.startsWith('snow_')) {
    const isLocked = kind === 'snow_locked';
    const isDrift = kind === 'snow_drift';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#8ea0b3' : shade ? '#d4e6f2' : '#e1eff7';
    const hi = isLocked ? '#abc0d4' : '#ffffff';
    const lo = isLocked ? '#6f8296' : '#a9c4d6';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    p.line(cx - 8, cy - 2, cx - 1, cy - 3, hi);
    p.line(cx + 2, cy + 2, cx + 9, cy + 1, hi);
    p.line(cx - 6, cy + 3, cx + 1, cy + 2, lo);
    if (isDrift) {
      p.line(cx - 10, cy + 0, cx - 1, cy - 4, hi);
      p.line(cx - 1, cy - 4, cx + 7, cy - 1, lo);
      p.px(cx + 2, cy - 4, hi);
    }
    p.px(cx - 3 + shade * 2, cy - 1, lo);
    if (!isLocked) {
      p.px(cx + 5, cy - 2, '#ffffff');
      p.px(cx - 5, cy + 2, '#c6ecff');
    }
  } else if (kind.startsWith('swamp_')) {
    const isLocked = kind === 'swamp_locked';
    const isPool = kind === 'swamp_pool';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#2f3829' : shade ? '#475939' : '#506440';
    const hi = isLocked ? '#3e4a35' : '#6c8551';
    const lo = isLocked ? '#22291d' : '#313d26';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    for (let i = 0; i < 14; i++) {
      const dx = Math.round(((i * 9 + shade * 4) % 24) - 12);
      const dy = Math.round(((i * 7 + shade * 3) % 10) - 5);
      if (Math.abs(dx) / 15 + Math.abs(dy) / 7.5 < 0.9) {
        p.px(cx + dx, cy + dy, i % 3 === 0 ? hi : lo);
      }
    }
    if (isPool && !isLocked) {
      p.ellipse(cx - 2, cy + 1, 5, 2, '#2d4d45');
      p.line(cx - 4, cy + 0, cx - 1, cy + 0, '#5a8f7a');
      p.px(cx + 5, cy - 2, '#7b994d');
      p.px(cx + 5, cy - 3, '#a4c464');
    }
  } else if (kind.startsWith('dirt_')) {
    const isLocked = kind === 'dirt_locked';
    const isPebble = kind === 'dirt_pebble';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#5c4630' : shade ? '#87623d' : '#966e46';
    const hi = isLocked ? '#70563c' : '#b58a5c';
    const lo = isLocked ? '#453322' : '#66482b';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    p.line(cx - 8, cy + 1, cx - 2, cy - 1, lo);
    p.line(cx + 1, cy + 2, cx + 8, cy + 0, lo);
    p.px(cx - 4 + shade, cy - 2, hi);
    p.px(cx + 4 - shade, cy + 1, hi);
    p.px(cx - 1, cy + 3, hi);
    if (isPebble && !isLocked) {
      p.rect(cx - 5, cy - 1, 2, 2, '#a39889');
      p.px(cx + 5, cy - 2, '#8a8072');
      p.px(cx + 2, cy + 2, '#7a5837');
    }
  } else if (kind.startsWith('ash_')) {
    const isLocked = kind === 'ash_locked';
    const isEmber = kind === 'ash_ember';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#2a262b' : shade ? '#423c45' : '#4d4650';
    const hi = isLocked ? '#38333a' : '#6a616e';
    const lo = isLocked ? '#1c191d' : '#2c272e';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    p.line(cx - 7, cy - 2, cx - 1, cy + 1, lo);
    p.line(cx + 1, cy - 2, cx + 6, cy + 1, lo);
    p.px(cx - 4, cy + 2, hi);
    p.px(cx + 3, cy - 3, hi);
    p.px(cx + 7, cy + 2, hi);
    if (isEmber && !isLocked) {
      p.px(cx - 2, cy + 0, '#ff7b29');
      p.px(cx - 1, cy + 0, '#ffd05c');
      p.px(cx + 4, cy + 2, '#d9481f');
    }
  } else if (kind.startsWith('mystic_')) {
    const isLocked = kind === 'mystic_locked';
    const isCrystal = kind === 'mystic_crystal';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#342e52' : shade ? '#4f4680' : '#5b5291';
    const hi = isLocked ? '#463f6e' : '#8578cc';
    const lo = isLocked ? '#241f3b' : '#3a3261';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    for (let i = 0; i < 12; i++) {
      const dx = Math.round(((i * 11 + shade * 5) % 24) - 12);
      const dy = Math.round(((i * 7 + shade * 2) % 10) - 5);
      if (Math.abs(dx) / 15 + Math.abs(dy) / 7.5 < 0.88) {
        p.px(cx + dx, cy + dy, i % 3 === 0 ? hi : lo);
      }
    }
    if (isCrystal && !isLocked) {
      p.px(cx - 4, cy + 0, '#78f0ff');
      p.px(cx - 4, cy - 1, '#e8fbff');
      p.px(cx + 5, cy + 2, '#f5a3ff');
      p.px(cx + 6, cy + 1, '#b97aff');
    } else if (!isLocked) {
      p.px(cx + 2, cy - 2, '#c8b8ff');
      p.px(cx - 6, cy + 2, '#7ce0d6');
    }
  } else if (kind.startsWith('jungle_')) {
    const isLocked = kind === 'jungle_locked';
    const isFern = kind === 'jungle_fern';
    const shade = kind.endsWith('1') ? 1 : 0;
    const base = isLocked ? '#1e3824' : shade ? '#2b6637' : '#32733f';
    const hi = isLocked ? '#2a4d32' : '#58b865';
    const lo = isLocked ? '#142618' : '#1f4a28';
    p.isoDiamond(cx, cy, 17, 8.5, base);
    for (let i = 0; i < 16; i++) {
      const dx = Math.round(((i * 9 + shade * 5) % 24) - 12);
      const dy = Math.round(((i * 7 + shade * 3) % 10) - 5);
      if (Math.abs(dx) / 15 + Math.abs(dy) / 7.5 < 0.9) {
        p.px(cx + dx, cy + dy, i % 3 === 0 ? hi : lo);
      }
    }
    if (isFern && !isLocked) {
      // Broad tropical fern fronds & vibrant blossom
      p.line(cx - 6, cy + 1, cx - 2, cy - 2, '#6ed477');
      p.line(cx - 4, cy + 2, cx - 1, cy - 1, '#46a856');
      p.line(cx + 2, cy + 2, cx + 6, cy - 1, '#6ed477');
      p.px(cx + 4, cy - 2, '#ff8f70');
      p.px(cx + 5, cy - 2, '#ffd166');
    } else if (!isLocked) {
      p.px(cx - 5, cy + 1, '#7ce082');
      p.px(cx + 6, cy - 2, '#4ea859');
    }
  }

  const sprite = p.toSprite(cx, cy);
  terrainCache.set(kind, sprite);
  return sprite;
}

// =========================================================================
// UNIQUE PIXEL-ART BUILDING SPRITES (23 completely distinct handcrafted buildings!)
// =========================================================================
const buildingCache = new Map<string, PixelSprite>();

function drawGrandGateSprite(themeId: GateThemeId = 'royal', styleId: GateArchStyle = 'castle'): PixelSprite {
  const th = GATE_THEME_MAP[themeId] || GATE_THEME_MAP.royal;
  const p = new PixelPainter(72, 66);
  const cx = 36;
  const cy = 53;

  // Ground stone forecourt pad
  p.isoDiamond(cx, cy + 1, 30, 12, th.stoneDark, th.stoneShade);
  p.isoDiamond(cx, cy, 27, 10, th.stoneMid);
  // Central road threshold tiles
  p.rect(cx - 10, cy - 1, 20, 4, th.stoneLight);
  p.line(cx - 10, cy + 3, cx + 10, cy + 3, th.stoneShade);

  if (styleId === 'castle') {
    // === STYLE: FORTALEZA — Massive twin gatehouse towers + high battlemented bridge ===
    // Outer wing buttresses
    p.isoBox(cx - 23, cy + 1, 6, 4, 15, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoBox(cx + 23, cy + 1, 6, 4, 15, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    // Flanking wing crenellations
    for (let dx = -26; dx <= -20; dx += 3) p.rect(cx + dx, cy - 16, 2, 2, th.stoneLight);
    for (let dx = 19; dx <= 25; dx += 3) p.rect(cx + dx, cy - 16, 2, 2, th.stoneLight);

    // Grand twin corner towers
    p.isoBox(cx - 16, cy + 2, 8, 5, 31, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoBox(cx + 16, cy + 2, 8, 5, 31, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    // Tower trim bands
    p.rect(cx - 23, cy - 12, 14, 2, th.trimGold);
    p.rect(cx + 9, cy - 12, 14, 2, th.trimGold);
    // Narrow arrow slits
    p.rect(cx - 17, cy - 22, 2, 6, th.archDark);
    p.rect(cx + 15, cy - 22, 2, 6, th.archDark);
    p.rect(cx - 17, cy - 7, 2, 5, th.archDark);
    p.rect(cx + 15, cy - 7, 2, 5, th.archDark);

    // Center fortified bridge wall & upper gallery
    p.isoBox(cx, cy - 14, 12, 4, 12, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    for (let x = -11; x <= 10; x += 3) p.rect(cx + x, cy - 28, 2, 3, th.stoneLight);
    p.rect(cx - 11, cy - 20, 22, 2, th.trimGold);

    // Tall conical / gabled twin tower roofs
    p.isoGable(cx - 16, cy - 29, 9.5, 5, 16, th.roofMid, th.roofDark, th.roofLight, th.roofDeep, th.trimGold);
    p.isoGable(cx + 16, cy - 29, 9.5, 5, 16, th.roofMid, th.roofDark, th.roofLight, th.roofDeep, th.trimGold);
    // Spire finials
    p.rect(cx - 17, cy - 48, 2, 4, th.trimGold);
    p.rect(cx + 15, cy - 48, 2, 4, th.trimGold);
    p.px(cx - 16, cy - 49, th.torchCore);
    p.px(cx + 16, cy - 49, th.torchCore);

    // Grand recessed arched portcullis
    p.rect(cx - 8, cy - 12, 16, 14, th.archDark);
    p.rect(cx - 6, cy - 14, 12, 3, th.archDark);
    // Stone arch voussoirs
    p.rect(cx - 9, cy - 13, 1, 15, th.stoneLight);
    p.rect(cx + 8, cy - 13, 1, 15, th.stoneLight);
    p.rect(cx - 7, cy - 15, 14, 2, th.trimGold);
    // Heavy iron portcullis grid
    for (let gx = -6; gx <= 6; gx += 3) p.line(cx + gx, cy - 12, cx + gx, cy + 1, th.bars);
    p.line(cx - 7, cy - 8, cx + 7, cy - 8, th.bars);
    p.line(cx - 7, cy - 4, cx + 7, cy - 4, th.bars);

    // Long royal banners hanging on both towers
    p.rect(cx - 19, cy - 24, 5, 12, th.banner);
    p.rect(cx - 18, cy - 23, 3, 2, th.bannerAccent);
    p.px(cx - 17, cy - 19, th.bannerAccent);
    p.rect(cx + 14, cy - 24, 5, 12, th.banner);
    p.rect(cx + 15, cy - 23, 3, 2, th.bannerAccent);
    p.px(cx + 16, cy - 19, th.bannerAccent);
    // Center royal crest shield
    p.rect(cx - 3, cy - 25, 6, 6, th.banner);
    p.rect(cx - 2, cy - 24, 4, 4, th.bannerAccent);
    p.px(cx, cy - 22, th.roofMid);

    // Twin flaming sconces flanking the archway
    p.rect(cx - 10, cy - 6, 2, 4, th.bars);
    p.rect(cx + 8, cy - 6, 2, 4, th.bars);
    p.rect(cx - 10, cy - 9, 2, 3, th.torch);
    p.rect(cx + 8, cy - 9, 2, 3, th.torch);
    p.px(cx - 9, cy - 9, th.torchCore);
    p.px(cx + 9, cy - 9, th.torchCore);
  } else if (styleId === 'triumph') {
    // === STYLE: ARCO TRIUNFAL — Sweeping monumental arch flanked by carved obelisks ===
    // Flanking obelisk pedestals & tall obelisks
    p.isoBox(cx - 24, cy + 2, 5, 4, 12, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoBox(cx + 24, cy + 2, 5, 4, 12, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.poly(
      [
        [cx - 24, cy - 42],
        [cx - 21, cy - 10],
        [cx - 27, cy - 10],
      ],
      th.stoneMid,
      th.stoneLight
    );
    p.poly(
      [
        [cx + 24, cy - 42],
        [cx + 27, cy - 10],
        [cx + 21, cy - 10],
      ],
      th.stoneMid,
      th.stoneDark
    );
    p.rect(cx - 25, cy - 44, 2, 3, th.trimGold);
    p.rect(cx + 23, cy - 44, 2, 3, th.trimGold);
    p.px(cx - 24, cy - 45, th.torchCore);
    p.px(cx + 24, cy - 45, th.torchCore);

    // Thick monumental arch piers
    p.isoBox(cx - 14, cy + 2, 7, 5, 29, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoBox(cx + 14, cy + 2, 7, 5, 29, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    // Grand stepped frieze / attic crown
    p.isoBox(cx, cy - 22, 22, 5, 11, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.rect(cx - 22, cy - 24, 44, 2, th.trimGold);
    p.rect(cx - 20, cy - 34, 40, 2, th.trimGold);
    // Stepped triumph roof crest
    p.isoBox(cx, cy - 35, 14, 4, 7, th.roofLight, th.roofMid, th.roofDark, th.roofDeep, th.roofDeep, true);
    // Monumental crown emblem / sun orb
    p.rect(cx - 4, cy - 47, 8, 6, th.trimGold);
    p.ellipse(cx, cy - 46, 5, 5, th.torch);
    p.ellipse(cx, cy - 46, 3, 3, th.torchCore);

    // Wide sweeping triumphal archway
    p.rect(cx - 9, cy - 16, 18, 18, th.archDark);
    p.ellipse(cx, cy - 15, 9, 6, th.archDark);
    // Double gold arch trim
    p.rect(cx - 10, cy - 17, 1, 19, th.trimGold);
    p.rect(cx + 9, cy - 17, 1, 19, th.trimGold);
    p.rect(cx - 9, cy - 21, 18, 2, th.trimGold);
    // Hanging triumph silk banners
    p.rect(cx - 17, cy - 21, 4, 15, th.banner);
    p.rect(cx - 16, cy - 18, 2, 3, th.bannerAccent);
    p.rect(cx + 13, cy - 21, 4, 15, th.banner);
    p.rect(cx + 14, cy - 18, 2, 3, th.bannerAccent);
    // Decorative frieze reliefs
    for (let rx = -14; rx <= 14; rx += 7) {
      p.rect(cx + rx - 2, cy - 31, 4, 5, th.roofMid);
      p.px(cx + rx, cy - 29, th.bannerAccent);
    }
    // Braziers atop pedestals
    p.rect(cx - 25, cy - 12, 3, 3, th.torch);
    p.rect(cx + 22, cy - 12, 3, 3, th.torch);
    p.px(cx - 24, cy - 12, th.torchCore);
    p.px(cx + 23, cy - 12, th.torchCore);
  } else {
    // === STYLE: CIDADELA — Triple-turret grand keep gatehouse with soaring center spire ===
    // Low curtain bastions
    p.isoBox(cx - 23, cy + 2, 6, 4, 18, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoBox(cx + 23, cy + 2, 6, 4, 18, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoGable(cx - 23, cy - 16, 7, 4, 10, th.roofMid, th.roofDark, th.roofLight, th.roofDeep, th.trimGold);
    p.isoGable(cx + 23, cy - 16, 7, 4, 10, th.roofMid, th.roofDark, th.roofLight, th.roofDeep, th.trimGold);

    // Mid twin flanking bastions
    p.isoBox(cx - 14, cy + 2, 7, 5, 29, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoBox(cx + 14, cy + 2, 7, 5, 29, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.isoGable(cx - 14, cy - 27, 8, 4.5, 13, th.roofMid, th.roofDark, th.roofLight, th.roofDeep, th.trimGold);
    p.isoGable(cx + 14, cy - 27, 8, 4.5, 13, th.roofMid, th.roofDark, th.roofLight, th.roofDeep, th.trimGold);

    // Soaring central keep spire directly over the arch
    p.isoBox(cx, cy - 16, 10, 5, 21, th.stoneLight, th.stoneMid, th.stoneDark, th.stoneDark, th.stoneShade, true);
    p.rect(cx - 9, cy - 28, 18, 2, th.trimGold);
    p.isoGable(cx, cy - 37, 11, 5.5, 18, th.roofLight, th.roofMid, th.roofLight, th.roofDeep, th.trimGold);
    // Tall golden flagpole & waving pennant
    p.rect(cx - 1, cy - 61, 2, 8, th.trimGold);
    p.rect(cx + 1, cy - 60, 8, 4, th.banner);
    p.rect(cx + 2, cy - 59, 4, 2, th.bannerAccent);
    // Glowing rose/citadel window
    p.ellipse(cx, cy - 29, 3, 4, th.torch);
    p.ellipse(cx, cy - 29, 1.5, 2, th.torchCore);

    // Heavy arched doorway & double portcullis
    p.rect(cx - 8, cy - 13, 16, 15, th.archDark);
    p.rect(cx - 6, cy - 15, 12, 3, th.archDark);
    p.rect(cx - 9, cy - 15, 18, 2, th.trimGold);
    for (let gx = -6; gx <= 6; gx += 3) p.line(cx + gx, cy - 13, cx + gx, cy + 1, th.bars);
    p.line(cx - 7, cy - 8, cx + 7, cy - 8, th.bars);
    p.line(cx - 7, cy - 4, cx + 7, cy - 4, th.bars);

    // Banners on mid bastions
    p.rect(cx - 16, cy - 22, 4, 12, th.banner);
    p.px(cx - 14, cy - 18, th.bannerAccent);
    p.rect(cx + 12, cy - 22, 4, 12, th.banner);
    p.px(cx + 14, cy - 18, th.bannerAccent);

    // Warm sconces
    p.rect(cx - 10, cy - 8, 2, 3, th.torch);
    p.rect(cx + 8, cy - 8, 2, 3, th.torch);
    p.px(cx - 9, cy - 8, th.torchCore);
    p.px(cx + 9, cy - 8, th.torchCore);
  }

  // Biome-specific signature pixel flourishes!
  if (themeId === 'glacial') {
    // Hanging icicles beneath arch & snow caps
    for (let ix = -7; ix <= 7; ix += 3) p.rect(cx + ix, cy - 14, 1, 2 + (Math.abs(ix) % 2), '#e3f9ff');
    p.rect(cx - 18, cy - 30, 5, 2, '#ffffff');
    p.rect(cx + 13, cy - 30, 5, 2, '#ffffff');
  } else if (themeId === 'jungle') {
    // Lush draped emerald vines & glowing jungle blossoms
    p.line(cx - 13, cy - 28, cx - 10, cy - 14, '#46a856');
    p.line(cx + 13, cy - 26, cx + 10, cy - 12, '#58c769');
    p.rect(cx - 8, cy - 15, 3, 2, '#7be082');
    p.rect(cx + 5, cy - 15, 3, 2, '#58c769');
    p.px(cx - 11, cy - 20, '#ff8f70');
    p.px(cx + 11, cy - 18, '#ffd166');
  } else if (themeId === 'volcanic') {
    // Glowing lava cracks snaking up the dark basalt towers
    p.line(cx - 18, cy - 4, cx - 14, cy - 12, '#ff5d1c');
    p.px(cx - 16, cy - 8, '#ffd05c');
    p.line(cx + 17, cy - 2, cx + 13, cy - 10, '#ff5d1c');
    p.px(cx + 15, cy - 6, '#ffd05c');
  } else if (themeId === 'swamp') {
    // Hanging bog moss & pale spore drips
    p.line(cx - 9, cy - 15, cx - 9, cy - 9, '#6f9c4e');
    p.line(cx + 8, cy - 15, cx + 8, cy - 8, '#6f9c4e');
    p.px(cx - 18, cy - 15, '#a4f57f');
    p.px(cx + 18, cy - 13, '#a4f57f');
  } else if (themeId === 'mystic') {
    // Glowing arcane runes along the outer piers
    p.px(cx - 13, cy - 8, '#82f5ff');
    p.px(cx - 13, cy - 5, '#c49cff');
    p.px(cx + 13, cy - 8, '#82f5ff');
    p.px(cx + 13, cy - 5, '#c49cff');
  } else if (themeId === 'desert') {
    // Radiant golden sun disc inlay above threshold
    p.ellipse(cx, cy - 17, 3, 2, '#ffd859');
    p.px(cx, cy - 17, '#ffffff');
  } else if (themeId === 'timber') {
    // Crossed dark oak reinforcement beams on front towers
    p.line(cx - 20, cy - 2, cx - 12, cy - 10, '#4f3217');
    p.line(cx + 12, cy - 2, cx + 20, cy - 10, '#4f3217');
  }

  p.outline(themeId === 'glacial' ? '#1c3b57' : themeId === 'volcanic' ? '#12080a' : '#1b140e');
  return p.toSprite(cx, cy);
}

export function getBuildingSprite(
  defId: string,
  mergeTier = 1,
  gateTheme?: GateThemeId,
  gateStyle?: GateArchStyle
): PixelSprite {
  const tier = Math.max(1, Math.min(4, Math.floor(mergeTier || 1)));
  const cacheKey =
    defId === 'portao_real'
      ? `${defId}_${gateTheme || 'royal'}_${gateStyle || 'castle'}`
      : `${defId}_t${tier}`;
  const cached = buildingCache.get(cacheKey);
  if (cached) return cached;

  let sp: PixelSprite;

  // Bespoke evolved sprites for merged bosque & floresta (tiers 2-4)
  if (defId === 'bosque' && tier >= 2) {
    const p = new PixelPainter(48, 46);
    const cx = 24;
    const cy = 34;
    const leafDark = tier === 2 ? '#1f5e32' : tier === 3 ? '#1e5c4e' : '#2a5f28';
    const leafMid = tier === 2 ? '#348a41' : tier === 3 ? '#2c8f73' : '#6ea832';
    const leafHi = tier === 2 ? '#61c456' : tier === 3 ? '#5ad9ab' : '#ffd257';
    // Dense clearing base
    p.isoDiamond(cx, cy + 1, 18, 9, tier >= 4 ? '#788f3d' : '#587836', '#46612b');
    p.ellipse(cx + 2, cy + 2, 8, 4, '#6b4d2e');
    // Multiple thick trunks & lush canopy
    p.rect(cx - 13, cy - 13, 4, 13, '#4f3118');
    p.rect(cx - 3, cy - 16, 4, 16, '#5e3a1c');
    p.rect(cx + 9, cy - 14, 4, 14, '#472a14');
    p.ellipse(cx - 12, cy - 19, 8, 6.5, leafDark);
    p.ellipse(cx - 13, cy - 22, 5, 4, leafHi);
    p.ellipse(cx + 10, cy - 20, 7.5, 8.5, leafDark);
    p.ellipse(cx + 9, cy - 24, 4.5, 5, leafHi);
    p.ellipse(cx - 1, cy - 23, 9.5, 7, leafMid);
    p.ellipse(cx - 3, cy - 26, 6, 4, leafHi);
    if (tier >= 3) {
      // Extra tall ancient center crown
      p.ellipse(cx + 1, cy - 29, 7, 5, leafHi);
      p.px(cx - 6, cy - 28, '#fff4b3');
      p.px(cx + 7, cy - 27, '#fff4b3');
    }
    // Lumberjack hut / sawmill shed
    p.isoBox(cx + 6, cy + 1, 6, 3, 6, '#b88850', '#8c6134', '#634321');
    p.isoGable(cx + 6, cy - 5, 7, 3.5, 4.5, tier >= 3 ? '#7c3626' : '#6e4522', '#4a2d15', tier >= 3 ? '#a64d36' : '#8f5d32', '#331d0c', '#e0b354');
    p.rect(cx + 4, cy - 2, 2, 3, '#24180e');
    // Big neatly stacked firewood pile
    for (let row = 0; row < Math.min(3, tier); row++) {
      for (let i = 0; i < 4 - Math.floor(row / 2); i++) {
        p.rect(cx - 13 + i * 3 + row, cy + 1 - row * 2, 3, 2, '#6b4423');
        p.px(cx - 12 + i * 3 + row, cy + 1 - row * 2, '#e3be84');
      }
    }
    // Chopping block + gleaming axe
    p.rect(cx - 1, cy, 4, 4, '#6e4726');
    p.line(cx + 1, cy - 1, cx + 4, cy - 7, '#8c5c32');
    p.rect(cx - 1, cy - 4, 3, 2, tier >= 3 ? '#ffd86b' : '#d2e0eb');
    p.outline('#162114');
    sp = p.toSprite(cx, cy);
    buildingCache.set(cacheKey, sp);
    return sp;
  }

  if (defId === 'floresta' && tier >= 2) {
    const p = new PixelPainter(54, 52);
    const cx = 27;
    const cy = 39;
    const canopyDeep = tier === 2 ? '#164526' : tier === 3 ? '#134245' : '#2a4d19';
    const canopyMid = tier === 2 ? '#236e36' : tier === 3 ? '#1f7a70' : '#4a8526';
    const canopyLit = tier === 2 ? '#45b04f' : tier === 3 ? '#52e0c4' : '#ffe066';
    // Ancient sacred ground
    p.isoDiamond(cx, cy + 1, 20, 10, tier >= 4 ? '#4c6628' : '#2f542d', '#244222');
    // Timber crane / stacked logs
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        p.rect(cx - 15 + i * 3 + (row % 2), cy + 1 - row * 2, 3, 2, '#5c381c');
        p.px(cx - 14 + i * 3 + (row % 2), cy + 1 - row * 2, '#e8c488');
      }
    }
    // Massive ancestral trunks
    p.rect(cx - 14, cy - 18, 5, 18, '#3f2612');
    p.rect(cx - 2, cy - 24, 6, 24, '#4d2f17');
    p.rect(cx + 10, cy - 20, 5, 20, '#3a2210');
    // Lush layered canopies
    p.ellipse(cx - 12, cy - 22, 10, 8, canopyDeep);
    p.ellipse(cx + 11, cy - 24, 10, 8.5, canopyDeep);
    p.ellipse(cx + 1, cy - 29, 13, 10, canopyMid);
    p.ellipse(cx - 2, cy - 33, 9, 6.5, canopyLit);
    p.ellipse(cx + 6, cy - 26, 6.5, 5, canopyLit);
    if (tier >= 3) {
      p.ellipse(cx + 1, cy - 36, 6.5, 4.5, tier >= 4 ? '#fff3a8' : '#96fff0');
      p.px(cx - 11, cy - 25, tier >= 4 ? '#ffe066' : '#a8fff3');
      p.px(cx + 12, cy - 27, tier >= 4 ? '#ffe066' : '#a8fff3');
      p.px(cx - 3, cy - 12, '#ffe066');
      p.px(cx + 3, cy - 9, '#a8fff3');
    }
    // Fortified grand sawmill lodge
    p.isoBox(cx + 6, cy + 2, 7.5, 4, 8, '#c29055', '#966938', '#6b4924');
    p.isoGable(cx + 6, cy - 6, 8.5, 4.5, 6, tier >= 3 ? '#7d2f24' : '#5e391b', '#3d2410', tier >= 3 ? '#ad4434' : '#855228', '#291608', '#f0c45c');
    p.rect(cx + 4, cy - 3, 3, 5, '#1e140c');
    p.px(cx + 9, cy - 3, '#ffcf66'); // lantern
    p.outline('#101d12');
    sp = p.toSprite(cx, cy);
    buildingCache.set(cacheKey, sp);
    return sp;
  }

  switch (defId) {
    case 'portao_real': {
      sp = drawGrandGateSprite(gateTheme, gateStyle);
      break;
    }

    case 'cemiterio': {
      const p = new PixelPainter(38, 28);
      const cx = 19;
      const cy = 18;
      p.isoDiamond(cx, cy, 15, 7.5, '#4c5c47', '#3f4f3c');
      // Wrought-iron fence posts
      const fencePts: Array<[number, number]> = [[-13, -1], [-7, -5], [0, -7], [7, -5], [13, -1], [0, 7]];
      for (const [fx, fy] of fencePts) p.rect(cx + fx, cy + fy - 5, 1, 5, '#3b3f45');
      // Weathered headstones & cross
      p.rect(cx - 7, cy - 6, 4, 6, '#9ba39c');
      p.rect(cx - 6, cy - 7, 2, 1, '#b5bdb6');
      p.rect(cx - 1, cy - 9, 4, 7, '#89918b');
      p.px(cx, cy - 7, '#5a635c');
      p.rect(cx + 5, cy - 6, 3, 5, '#9ea69f');
      p.rect(cx + 2, cy - 2, 1, 6, '#b0b8b1');
      p.rect(cx + 0, cy - 1, 5, 1, '#b0b8b1');
      // Mossy tufts & wilted blue flower
      p.px(cx - 8, cy + 1, '#688f50');
      p.px(cx + 6, cy + 2, '#78b0c9');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'fogueira': {
      const p = new PixelPainter(36, 26);
      const cx = 18;
      const cy = 17;
      p.ellipse(cx, cy, 11, 5.5, '#735438');
      p.ellipse(cx, cy, 7, 3.5, '#4a3525');
      // Pixel stone ring
      const stones = [[-6, 0], [-4, -3], [0, -4], [4, -3], [6, 0], [4, 3], [0, 4], [-4, 3]];
      for (let i = 0; i < stones.length; i++) {
        p.rect(cx + stones[i][0] - 1, cy + stones[i][1] - 1, 2, 2, i % 2 === 0 ? '#968f82' : '#787063');
      }
      // Crossed logs
      p.line(cx - 4, cy + 1, cx + 4, cy - 1, '#4f311b');
      p.line(cx - 4, cy - 1, cx + 4, cy + 1, '#694123');
      // Timber camp benches
      p.rect(cx - 14, cy + 1, 5, 2, '#855832');
      p.rect(cx + 9, cy - 2, 5, 2, '#855832');
      p.rect(cx - 3, cy - 9, 6, 2, '#754b2a');
      // Cooking spit rack
      p.line(cx - 5, cy, cx - 5, cy - 7, '#422c1a');
      p.line(cx + 5, cy, cx + 5, cy - 7, '#422c1a');
      p.line(cx - 5, cy - 6, cx + 5, cy - 6, '#878e94');
      p.rect(cx - 2, cy - 7, 4, 2, '#a85934'); // roast!
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'tenda': {
      const p = new PixelPainter(38, 32);
      const cx = 19;
      const cy = 22;
      // Back green-striped A-frame tent
      p.poly([[cx + 1, cy + 3], [cx + 8, cy - 10], [cx + 15, cy + 3]], '#e8d8b5');
      p.poly([[cx + 1, cy + 3], [cx + 8, cy - 10], [cx + 8, cy + 4]], '#3d7a47');
      p.rect(cx + 6, cy - 1, 4, 4, '#241a12');
      // Front crimson-striped knight pavilion tent
      p.poly([[cx - 13, cy + 2], [cx - 4, cy - 13], [cx + 5, cy + 4]], '#f0e2c2');
      p.poly([[cx - 13, cy + 2], [cx - 4, cy - 13], [cx - 5, cy + 4]], '#a8362a');
      p.line(cx - 9, cy - 5, cx - 5, cy + 3, '#f0e2c2');
      p.poly([[cx - 7, cy + 4], [cx - 4, cy - 4], [cx - 1, cy + 4]], '#261a12');
      // Pennant pole
      p.line(cx - 4, cy - 13, cx - 4, cy - 19, '#4f351e');
      p.rect(cx - 3, cy - 19, 5, 3, '#e0b041');
      // Bedroll & wooden supply crate
      p.rect(cx + 1, cy + 4, 5, 2, '#5c7ea8');
      p.rect(cx - 14, cy + 3, 4, 3, '#8c6134');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'cozinha': {
      const p = new PixelPainter(38, 32);
      const cx = 19;
      const cy = 22;
      // Timber platform
      p.isoBox(cx, cy + 1, 13, 6, 3, '#bf9863', '#8c6a3e', '#6b4e2b');
      // Brick hearth stove on right
      p.isoBox(cx + 6, cy - 2, 4, 3, 9, '#9e533e', '#82402e', '#612d1f', undefined, undefined, true);
      p.rect(cx + 7, cy - 13, 2, 4, '#6e685f'); // chimney
      // Four wooden posts
      for (const [ox, oy] of [[-9, 0], [0, 4], [9, 0], [0, -4]]) {
        p.line(cx + ox, cy + oy - 1, cx + ox, cy + oy - 11, '#4f341b');
      }
      // Shingled canopy roof
      p.isoGable(cx, cy - 10, 13, 6, 8, '#c27929', '#8f5519', '#d9913d', '#6e3f10', '#f0c46c');
      // Big bubbling cauldron in center
      p.ellipse(cx - 3, cy - 2, 4, 3, '#2d2d33');
      p.ellipse(cx - 3, cy - 4, 3, 1.5, '#9ed94a');
      p.px(cx - 2, cy - 4, '#e6ff9e');
      // Spice barrels
      p.rect(cx - 10, cy - 2, 3, 4, '#7d4f28');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'taberna': {
      const p = new PixelPainter(44, 40);
      const cx = 22;
      const cy = 29;
      // Cobblestone foundation terrace
      p.isoBox(cx, cy + 2, 15, 7, 2, '#968b7a', '#73695b', '#595045');
      // Half-timbered plaster tavern walls
      p.isoBox(cx, cy, 14, 7, 13, '#efe2c6', '#dac7a0', '#b5a07a', undefined, '#9c8662');
      // Oak timber framing beams
      p.line(cx - 14, cy - 6, cx, cy + 1, '#54351d');
      p.line(cx, cy + 1, cx + 14, cy - 6, '#3d2513');
      p.line(cx - 7, cy + 3, cx - 7, cy - 10, '#54351d');
      p.line(cx + 7, cy + 3, cx + 7, cy - 10, '#3d2513');
      p.line(cx, cy + 6, cx, cy - 7, '#4a2e18');
      // Diagonal brace beams
      p.line(cx - 13, cy - 11, cx - 8, cy - 7, '#54351d');
      p.line(cx + 13, cy - 11, cx + 8, cy - 7, '#3d2513');
      // Stone chimney on right roof side
      p.isoBox(cx + 6, cy - 14, 3, 2, 9, '#7a7267', '#615a50', '#4a443c');
      p.rect(cx + 5, cy - 22, 4, 2, '#8c8376');
      // Burgundy-terracotta pitched shingle roof with golden ridge
      p.isoGable(cx, cy - 12, 15, 8, 12, '#9c3a2b', '#70261b', '#bf503b', '#521a12', '#f0c46c');
      // Front dormer window glowing amber
      p.rect(cx - 5, cy - 19, 4, 4, '#6e4526');
      p.rect(cx - 4, cy - 18, 2, 2, '#ffcf54');
      // Arched oak entrance door (front-left)
      p.rect(cx - 5, cy - 1, 4, 6, '#4a2d16');
      p.rect(cx - 4, cy - 2, 2, 2, '#5c391c');
      p.px(cx - 2, cy + 2, '#f0c46c'); // brass knob
      // Glowing leaded tavern windows
      p.rect(cx - 12, cy - 5, 3, 3, '#3b2413');
      p.rect(cx - 11, cy - 4, 2, 2, '#ffbf40');
      p.rect(cx + 3, cy - 3, 4, 3, '#3b2413');
      p.rect(cx + 4, cy - 2, 2, 2, '#ffcf54');
      p.rect(cx + 9, cy - 6, 3, 3, '#3b2413');
      p.rect(cx + 10, cy - 5, 1, 2, '#ffab36');
      // Stacked ale barrels outside door
      p.rect(cx - 13, cy + 1, 3, 4, '#7d4f28');
      p.px(cx - 13, cy + 2, '#3d3935');
      p.rect(cx - 10, cy + 2, 3, 4, '#915c2f');
      p.px(cx - 10, cy + 3, '#3d3935');
      // Hanging golden tankard signpost + quest notice board on right
      p.line(cx + 12, cy + 1, cx + 12, cy - 6, '#4f341b');
      p.line(cx + 12, cy - 5, cx + 16, cy - 5, '#4f341b');
      p.rect(cx + 14, cy - 4, 3, 4, '#e6b23a'); // golden tankard
      p.px(cx + 15, cy - 4, '#fff4cf'); // foam top
      p.rect(cx + 1, cy + 2, 4, 3, '#8f6537'); // quest board frame
      p.rect(cx + 2, cy + 3, 1, 2, '#f0e2c0'); // parchment note
      p.px(cx + 4, cy + 3, '#f7d89c');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'loja_pocoes': {
      const p = new PixelPainter(40, 38);
      const cx = 20;
      const cy = 27;
      // Half-timbered cottage base
      p.isoBox(cx, cy + 1, 12, 6, 12, '#e8dcc0', '#d4c3a0', '#ab9b7b', undefined, '#9c8c6d');
      // Timber beams
      p.line(cx - 12, cy - 5, cx, cy + 1, '#5c3f24');
      p.line(cx - 6, cy + 4, cx - 6, cy - 8, '#5c3f24');
      p.line(cx + 6, cy + 4, cx + 6, cy - 8, '#5c3f24');
      // Glowing emerald shingled roof
      p.isoGable(cx, cy - 11, 13, 7, 12, '#2d9468', '#1d6949', '#49b583', '#134a33', '#7be3b0');
      // Chimney
      p.isoBox(cx + 6, cy - 17, 3, 2, 7, '#8f887d', '#706a60', '#544f47');
      // Potion display window (ruby, sapphire, emerald vials!)
      p.rect(cx - 9, cy - 6, 7, 5, '#1f3028');
      p.rect(cx - 8, cy - 4, 2, 3, '#ff5978');
      p.rect(cx - 6, cy - 5, 2, 4, '#59e8a8');
      p.rect(cx - 4, cy - 4, 1, 3, '#61b5ff');
      // Arched wooden door
      p.rect(cx + 2, cy - 4, 4, 6, '#5c391e');
      p.px(cx + 5, cy - 1, '#f0c456');
      // Climbing ivy pixels
      p.px(cx - 10, cy - 1, '#3b8c47');
      p.px(cx - 11, cy - 3, '#4ea658');
      p.px(cx - 10, cy - 5, '#3b8c47');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'ferraria': {
      const p = new PixelPainter(42, 38);
      const cx = 21;
      const cy = 27;
      p.isoBox(cx, cy + 1, 13, 6.5, 11, '#bfb39b', '#998d76', '#736957', undefined, undefined, true);
      p.isoGable(cx, cy - 10, 14, 7, 10, '#a8442a', '#752c19', '#c45b3b', '#571e10', '#e0b86c');
      // Massive stone forge chimney
      p.isoBox(cx + 8, cy - 12, 4, 2.5, 14, '#7d776d', '#635e56', '#47433c', undefined, undefined, true);
      // Glowing open furnace hearth
      p.rect(cx - 9, cy - 6, 7, 6, '#26140c');
      p.rect(cx - 8, cy - 4, 5, 4, '#ff6d1f');
      p.rect(cx - 7, cy - 3, 3, 2, '#ffe066');
      // Anvil + quench barrel
      p.rect(cx + 3, cy + 1, 5, 2, '#3a3f47');
      p.rect(cx + 4, cy + 3, 3, 2, '#282c33');
      p.rect(cx + 9, cy + 0, 3, 4, '#6e4522');
      p.px(cx + 10, cy + 0, '#59a6d4');
      // Weapon rack displaying steel blade
      p.line(cx - 2, cy + 2, cx - 2, cy - 3, '#c9d4de');
      p.px(cx - 2, cy + 2, '#8c6134');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'armoreiro': {
      const p = new PixelPainter(40, 38);
      const cx = 20;
      const cy = 27;
      p.isoBox(cx, cy + 1, 12, 6, 12, '#ded4be', '#baad93', '#918670', undefined, undefined, true);
      p.isoGable(cx, cy - 11, 13, 7, 11, '#476585', '#2f455c', '#6182a6', '#213245', '#d9b55c');
      // Brass heraldic shield emblem
      p.rect(cx - 7, cy - 9, 4, 5, '#d9aa3e');
      p.rect(cx - 6, cy - 8, 2, 3, '#9c2d2d');
      // Arched heavy iron-bound door
      p.rect(cx + 2, cy - 5, 5, 7, '#4a321e');
      p.px(cx + 3, cy - 3, '#aeb6bf');
      p.px(cx + 5, cy - 3, '#aeb6bf');
      // Armor mannequin outside displaying gleaming steel plate!
      p.rect(cx - 10, cy - 2, 4, 5, '#b8c4cf');
      p.rect(cx - 9, cy - 4, 2, 2, '#dce4eb');
      p.rect(cx - 9, cy + 3, 2, 2, '#5c3c1e');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'estabulo': {
      const p = new PixelPainter(44, 38);
      const cx = 22;
      const cy = 27;
      // Timber barn
      p.isoBox(cx - 2, cy, 12, 6, 11, '#ba8145', '#966330', '#704720');
      p.isoGable(cx - 2, cy - 11, 13, 6.5, 11, '#854c24', '#5c3216', '#a36436', '#40210d', '#e0b863');
      // Open barn doorway with hay inside
      p.rect(cx - 7, cy - 5, 6, 7, '#291a0f');
      p.rect(cx - 6, cy - 1, 4, 2, '#e3be52');
      // Golden hay bales
      p.isoBox(cx - 12, cy + 2, 3.5, 2, 4, '#f0cc5e', '#d1aa3b', '#ab8626');
      // Fenced paddock + pixel chestnut horse!
      p.line(cx + 4, cy + 4, cx + 15, cy - 1, '#754c28');
      p.line(cx + 15, cy - 1, cx + 15, cy - 4, '#5e3c1f');
      p.line(cx + 9, cy + 2, cx + 9, cy - 2, '#5e3c1f');
      // Horse body & neck
      p.rect(cx + 8, cy - 4, 5, 3, '#6e3c1e');
      p.rect(cx + 12, cy - 7, 2, 4, '#6e3c1e');
      p.px(cx + 14, cy - 7, '#6e3c1e');
      p.px(cx + 8, cy - 1, '#4a2611');
      p.px(cx + 12, cy - 1, '#4a2611');
      p.px(cx + 7, cy - 4, '#241710'); // tail
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'arena_combate': {
      const p = new PixelPainter(44, 34);
      const cx = 22;
      const cy = 22;
      // Timber palisade ring + sandy fighting pit
      p.ellipse(cx, cy + 1, 17, 9, '#6e4726');
      p.ellipse(cx, cy, 15, 7.5, '#d9b879');
      p.ellipse(cx, cy, 11, 5.5, '#cca968');
      // Sand scuff pixels & crossed steel sword emblem
      p.line(cx - 4, cy - 2, cx + 4, cy + 2, '#eef2f5');
      p.line(cx + 4, cy - 2, cx - 4, cy + 2, '#c8d1d9');
      // Vertical timber fence spikes around back
      for (const ox of [-15, -11, -6, 0, 6, 11, 15]) {
        const yOff = Math.round(-Math.sqrt(Math.max(0, 1 - (ox / 16.5) ** 2)) * 7);
        p.rect(cx + ox, cy + yOff - 5, 2, 6, ox % 2 === 0 ? '#784e2a' : '#5e3b1e');
        p.px(cx + ox, cy + yOff - 6, '#9c6e42');
      }
      // Corner crimson battle banners
      p.line(cx - 14, cy + 2, cx - 14, cy - 13, '#472c15');
      p.rect(cx - 13, cy - 13, 5, 4, '#b8322c');
      p.px(cx - 11, cy - 12, '#ffd866');
      p.line(cx + 13, cy + 2, cx + 13, cy - 13, '#472c15');
      p.rect(cx + 8, cy - 13, 5, 4, '#b8322c');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'biblioteca_magia': {
      const p = new PixelPainter(38, 52);
      const cx = 19;
      const cy = 41;
      // Wide carved limestone base hall
      p.isoBox(cx, cy + 1, 12, 6, 11, '#dfd7c7', '#bfb6a4', '#948d7e', undefined, undefined, true);
      // Tall slender wizard tower
      p.isoBox(cx, cy - 10, 8, 4.5, 17, '#e6dfd1', '#c7bfb0', '#9e9788', undefined, undefined, true);
      // Pointed cobalt starry spire roof!
      p.poly([[cx - 10, cy - 26], [cx, cy - 42], [cx, cy - 22]], '#2c5ba8', '#4275c7');
      p.poly([[cx + 10, cy - 26], [cx, cy - 42], [cx, cy - 22]], '#1e3e75', '#2a5294');
      // Gold star accents on roof
      p.px(cx - 3, cy - 30, '#ffe073');
      p.px(cx + 3, cy - 28, '#ffd452');
      // Glowing arched rune windows
      p.rect(cx - 2, cy - 20, 4, 6, '#75caff');
      p.px(cx - 1, cy - 19, '#d9f2ff');
      p.rect(cx - 6, cy - 5, 3, 4, '#ffda78');
      // Heavy book-trimmed door
      p.rect(cx + 3, cy - 5, 4, 6, '#4f321b');
      // Brass spire collar
      p.rect(cx - 1, cy - 43, 2, 2, '#e3b84b');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'patio_tiro': {
      const p = new PixelPainter(40, 32);
      const cx = 20;
      const cy = 22;
      p.isoDiamond(cx, cy, 15, 7.5, '#9e8557', '#8c7448');
      // Covered archery gallery roof on left
      p.line(cx - 12, cy + 1, cx - 12, cy - 9, '#52341b');
      p.line(cx - 3, cy + 4, cx - 3, cy - 7, '#52341b');
      p.isoGable(cx - 7, cy - 8, 7, 4, 6, '#447a42', '#2f592d', '#5c9658', '#20401f', '#8cc270');
      // Two bright bullseye targets on right!
      for (const [tx, ty] of [[6, -4], [10, 1]]) {
        p.line(cx + tx, cy + ty, cx + tx, cy + ty - 6, '#5c3c1e');
        p.ellipse(cx + tx, cy + ty - 6, 3.2, 3.2, '#f2e8cf');
        p.ellipse(cx + tx, cy + ty - 6, 2.0, 2.0, '#c9382e');
        p.px(cx + tx, cy + ty - 6, '#f7d04a');
      }
      // Stuck arrow!
      p.line(cx + 3, cy - 11, cx + 6, cy - 10, '#f2e8cf');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'oficina_alquimica': {
      const p = new PixelPainter(40, 38);
      const cx = 20;
      const cy = 28;
      p.isoBox(cx, cy + 1, 12, 6, 11, '#dfd5be', '#bdb39d', '#948b78', undefined, undefined, true);
      // Patina copper dome
      p.ellipse(cx, cy - 10, 9, 8, '#2d8f7e');
      p.ellipse(cx - 2, cy - 12, 5, 4, '#4eb09f');
      // Brass cupola finial
      p.rect(cx - 2, cy - 20, 4, 2, '#d9a941');
      p.px(cx, cy - 22, '#ffe180');
      // Glowing glass alembic tubes
      p.rect(cx + 6, cy - 10, 3, 6, '#59f0d2');
      p.px(cx + 7, cy - 9, '#d6fff7');
      p.rect(cx - 8, cy - 6, 3, 5, '#f0a243');
      p.rect(cx - 2, cy - 5, 4, 6, '#52341b');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'templo_solaris': {
      const p = new PixelPainter(44, 44);
      const cx = 22;
      const cy = 33;
      // Stepped white marble plinth
      p.isoBox(cx, cy + 1, 14, 7, 5, '#f5eedb', '#dfd5be', '#bdb197');
      // Inner sanctuary & pillars
      p.isoBox(cx, cy - 4, 10, 5, 11, '#faf5e6', '#e0d6bf', '#bfb49a');
      for (const ox of [-7, -2, 3, 7]) p.rect(cx + ox, cy - 10, 1, 10, '#fffbf0');
      // Gleaming gold dome
      p.ellipse(cx, cy - 15, 8.5, 7, '#d9a632');
      p.ellipse(cx - 2, cy - 17, 5, 4, '#f2cc5a');
      // Sunburst emblem finial
      p.ellipse(cx, cy - 24, 3, 3, '#ffe475');
      p.px(cx, cy - 28, '#fff4b8');
      p.px(cx - 4, cy - 24, '#ffe475');
      p.px(cx + 4, cy - 24, '#ffe475');
      // Twin flaming braziers flanking entrance
      p.px(cx - 5, cy - 1, '#ff9f43');
      p.px(cx + 5, cy - 1, '#ff9f43');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'santuario_sylvanis': {
      const p = new PixelPainter(42, 40);
      const cx = 21;
      const cy = 29;
      p.isoDiamond(cx, cy, 16, 8, '#3f7d47', '#326939');
      // Druid standing stone monolith circle
      const rocks: Array<[number, number, number]> = [[-11, -1, 8], [-6, -5, 9], [6, -5, 9], [11, -1, 8]];
      for (const [rx, ry, rh] of rocks) {
        p.rect(cx + rx - 2, cy + ry - rh, 4, rh, '#a3aba1');
        p.px(cx + rx, cy + ry - Math.round(rh / 2), '#6ef2d6'); // rune!
      }
      // Sacred blossoming ancient tree in the middle
      p.rect(cx - 2, cy - 12, 4, 12, '#c2c7be');
      p.rect(cx - 1, cy - 12, 1, 12, '#e3e8df');
      p.ellipse(cx, cy - 18, 9, 7, '#348c4f');
      p.ellipse(cx - 2, cy - 20, 6, 4.5, '#59bd6b');
      // Tiny sacred pink & gold blossoms
      p.px(cx - 5, cy - 18, '#ffb8d4');
      p.px(cx + 4, cy - 19, '#fff099');
      p.px(cx + 1, cy - 23, '#ffb8d4');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'altar_noctra': {
      const p = new PixelPainter(40, 44);
      const cx = 20;
      const cy = 33;
      p.isoBox(cx, cy + 1, 13, 6.5, 6, '#524763', '#3b324a', '#292236');
      // Jagged obsidian lunar spire
      p.poly([[cx - 9, cy - 4], [cx, cy - 29], [cx, cy - 1]], '#4f3a6e', '#694e91');
      p.poly([[cx + 9, cy - 4], [cx, cy - 29], [cx, cy - 1]], '#322447', '#251a36');
      // Glowing violet portal rune
      p.rect(cx - 2, cy - 12, 4, 7, '#c78cff');
      p.px(cx - 1, cy - 10, '#f2e0ff');
      // Silver crescent moon hovering atop
      p.ellipse(cx, cy - 34, 4, 4, '#d9c4ff');
      p.ellipse(cx + 2, cy - 35, 3.2, 3.2, '#292236');
      p.outline('#120c1a');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'altar_fenix': {
      const p = new PixelPainter(44, 44);
      const cx = 22;
      const cy = 33;
      p.isoBox(cx, cy + 1, 14, 7, 7, '#eddbc2', '#c7b093', '#9e876d');
      p.isoGable(cx, cy - 6, 13, 6.5, 11, '#bf3820', '#872212', '#e05334', '#61160b', '#f7c954');
      // Golden sculpted wings flanking fire bowl
      p.poly([[cx - 11, cy - 14], [cx - 3, cy - 18], [cx - 4, cy - 11]], '#f2c14e');
      p.poly([[cx + 11, cy - 14], [cx + 3, cy - 18], [cx + 4, cy - 11]], '#d99e2b');
      // Eternal phoenix crest flame
      p.poly([[cx - 5, cy - 15], [cx, cy - 28], [cx + 5, cy - 15]], '#ff6426');
      p.poly([[cx - 3, cy - 16], [cx, cy - 24], [cx + 3, cy - 16]], '#ffe169');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    // === 6 DRAMATICALLY DISTINCT PROGRESSIVE DUNGEONS ===
    case 'masmorra_goblins': {
      const p = new PixelPainter(42, 34);
      const cx = 21;
      const cy = 24;
      // Mossy earthen hillside burrow
      p.ellipse(cx, cy - 4, 15, 11, '#665b4a');
      p.ellipse(cx, cy - 8, 13, 7, '#5c8c42');
      p.ellipse(cx - 3, cy - 10, 7, 4, '#72a852');
      // Lashed wooden mine beams & dark tunnel
      p.rect(cx - 6, cy - 7, 12, 10, '#1c150f');
      p.rect(cx - 7, cy - 8, 2, 11, '#78502a');
      p.rect(cx + 5, cy - 8, 2, 11, '#78502a');
      p.rect(cx - 8, cy - 9, 16, 2, '#916337');
      // Tattered goblin green pennant & skull bone
      p.line(cx - 10, cy - 6, cx - 10, cy - 16, '#4a3119');
      p.rect(cx - 9, cy - 16, 5, 4, '#5ea63a');
      p.px(cx + 9, cy + 1, '#e8e0cf'); // bone
      p.px(cx - 4, cy - 4, '#ffab40'); // torch inside
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_ruinas': {
      const p = new PixelPainter(44, 38);
      const cx = 22;
      const cy = 27;
      // Ancient moss-covered carved ruin facade
      p.isoBox(cx, cy + 1, 14, 7, 14, '#788a6f', '#6b7063', '#4f5449', undefined, undefined, true);
      // Broken marble columns & arch
      p.rect(cx - 9, cy - 13, 3, 14, '#b8bdad');
      p.rect(cx + 6, cy - 11, 3, 12, '#a3a899');
      p.rect(cx - 10, cy - 15, 20, 3, '#c7ccb8');
      // Glowing emerald mossy doorway
      p.rect(cx - 5, cy - 8, 10, 11, '#121a14');
      p.rect(cx - 3, cy - 5, 6, 7, '#2f7a53');
      p.px(cx, cy - 3, '#94ffbd');
      // Cascading pixel vines
      p.line(cx - 8, cy - 14, cx - 7, cy - 7, '#3f8a45');
      p.line(cx + 5, cy - 14, cx + 4, cy - 9, '#4ea654');
      p.px(cx - 2, cy - 13, '#4ea654');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_kobolds': {
      const p = new PixelPainter(44, 40);
      const cx = 22;
      const cy = 29;
      // Red volcanic crag mountain
      p.isoBox(cx, cy + 1, 14, 7, 16, '#8c5342', '#703f32', '#522c23', undefined, undefined, true);
      // Jagged glowing ruby/amber crystal spires!
      p.poly([[cx - 11, cy - 14], [cx - 7, cy - 26], [cx - 3, cy - 14]], '#e05334', '#ff9854');
      p.poly([[cx + 3, cy - 14], [cx + 8, cy - 24], [cx + 12, cy - 14]], '#c93a2b', '#ff7a45');
      // Fiery cave arch
      p.rect(cx - 6, cy - 9, 12, 12, '#1c0f0a');
      p.rect(cx - 4, cy - 5, 8, 7, '#b53d1c');
      p.px(cx - 1, cy - 3, '#ffd257');
      // Tiny iron mining rail tracks exiting mouth
      p.line(cx - 3, cy + 2, cx - 6, cy + 6, '#8c949c');
      p.line(cx + 3, cy + 2, cx + 0, cy + 6, '#8c949c');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_orcs': {
      const p = new PixelPainter(46, 44);
      const cx = 23;
      const cy = 32;
      // Brutal iron-bound fortress bastion
      p.isoBox(cx, cy + 1, 15, 7.5, 19, '#634f46', '#4f3e37', '#382b26', undefined, undefined, true);
      // Spiked palisade parapet spikes
      for (const ox of [-12, -7, -2, 3, 8, 12]) {
        p.poly([[cx + ox - 1, cy - 18], [cx + ox, cy - 24], [cx + ox + 1, cy - 18]], '#8f9499');
      }
      // Horned skull war trophy above iron arch!
      p.rect(cx - 3, cy - 15, 6, 4, '#ede5d5');
      p.px(cx - 2, cy - 13, '#1f1612');
      p.px(cx + 1, cy - 13, '#1f1612');
      p.line(cx - 4, cy - 15, cx - 7, cy - 19, '#ded4be');
      p.line(cx + 3, cy - 15, cx + 6, cy - 19, '#ded4be');
      // Dark gated maw & war banners
      p.rect(cx - 6, cy - 9, 12, 12, '#17100c');
      p.rect(cx - 4, cy - 6, 8, 8, '#541f1b');
      p.rect(cx - 13, cy - 12, 3, 9, '#9e2620');
      p.rect(cx + 10, cy - 12, 3, 9, '#9e2620');
      p.px(cx - 9, cy - 1, '#ff9429');
      p.px(cx + 9, cy - 1, '#ff9429');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_lodo': {
      const p = new PixelPainter(46, 46);
      const cx = 23;
      const cy = 34;
      // Corroded mossy catacomb keep
      p.isoBox(cx, cy + 1, 15, 7.5, 22, '#485c49', '#394a3b', '#273629', undefined, undefined, true);
      // Toxic bubbling emerald & violet slime pool spilling out!
      p.ellipse(cx, cy + 3, 12, 5, '#5ec93e');
      p.ellipse(cx - 2, cy + 2, 7, 3, '#8ff257');
      p.px(cx + 4, cy + 2, '#c86bf2');
      // Acid-dripping archway
      p.rect(cx - 6, cy - 11, 12, 13, '#101a11');
      p.rect(cx - 4, cy - 7, 8, 8, '#408f32');
      // Dripping ooze tendrils over stone lintel!
      p.line(cx - 4, cy - 13, cx - 4, cy - 8, '#7cf04f');
      p.line(cx + 2, cy - 13, cx + 2, cy - 7, '#7cf04f');
      p.line(cx + 5, cy - 12, cx + 5, cy - 9, '#b561eb');
      // Glowing spore mushroom clusters on roof
      p.rect(cx - 9, cy - 23, 3, 3, '#a855e8');
      p.rect(cx + 5, cy - 24, 4, 3, '#6ee846');
      p.outline('#111c13');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_dragao': {
      const p = new PixelPainter(50, 54);
      const cx = 25;
      const cy = 41;
      // Towering obsidian basalt dragon citadel
      p.isoBox(cx, cy + 1, 16, 8, 25, '#3b303d', '#2b222e', '#1c151f', undefined, undefined, true);
      // Giant dragon crest horns / swept basalt wings!
      p.poly([[cx - 15, cy - 18], [cx - 21, cy - 36], [cx - 6, cy - 24]], '#4d2b3b', '#75334a');
      p.poly([[cx + 15, cy - 18], [cx + 21, cy - 36], [cx + 6, cy - 24]], '#361c2a', '#592338');
      p.poly([[cx - 7, cy - 24], [cx, cy - 39], [cx + 7, cy - 24]], '#8c2335', '#bf374f');
      // Lava veins pouring down the sides
      p.line(cx - 11, cy - 15, cx - 10, cy - 3, '#ff6d29');
      p.line(cx + 10, cy - 17, cx + 11, cy - 4, '#ff6d29');
      // Piercing glowing crimson dragon eyes
      p.rect(cx - 6, cy - 20, 3, 2, '#ff4545');
      p.rect(cx + 3, cy - 20, 3, 2, '#ff4545');
      p.px(cx - 5, cy - 20, '#ffd475');
      p.px(cx + 4, cy - 20, '#ffd475');
      // Furnace-lit maw entrance & gold hoard glint
      p.rect(cx - 6, cy - 11, 12, 13, '#170a0c');
      p.rect(cx - 4, cy - 7, 8, 8, '#c73e1d');
      p.px(cx - 2, cy + 1, '#ffd959');
      p.px(cx + 1, cy + 1, '#f2bd3d');
      p.outline('#0d080f');
      sp = p.toSprite(cx, cy);
      break;
    }

    // === 5 PIXEL DECORATIONS ===
    case 'carvalho': {
      const p = new PixelPainter(34, 38);
      const cx = 17;
      const cy = 29;
      p.rect(cx - 2, cy - 11, 4, 12, '#5e3c20');
      p.rect(cx - 1, cy - 11, 1, 12, '#7d5430');
      p.px(cx - 3, cy, '#4d3018');
      p.px(cx + 2, cy, '#4d3018');
      // Rich layered pixel oak foliage
      p.ellipse(cx - 5, cy - 16, 7, 6, '#265c2b');
      p.ellipse(cx + 5, cy - 15, 6.5, 5.5, '#265c2b');
      p.ellipse(cx, cy - 20, 8.5, 7, '#387d39');
      p.ellipse(cx - 2, cy - 22, 6, 4.5, '#58a34d');
      p.ellipse(cx - 3, cy - 24, 3, 2, '#7ec466');
      p.outline('#1b2e19');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'cipreste': {
      const p = new PixelPainter(26, 40);
      const cx = 13;
      const cy = 32;
      p.rect(cx - 1, cy - 8, 3, 9, '#52341c');
      p.ellipse(cx, cy - 17, 5, 11, '#224f31');
      p.ellipse(cx - 1, cy - 19, 3.5, 9, '#327045');
      p.ellipse(cx - 1, cy - 22, 2, 5, '#4b945e');
      p.outline('#18291d');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'lanterna': {
      const p = new PixelPainter(20, 30);
      const cx = 10;
      const cy = 24;
      p.rect(cx - 2, cy - 1, 4, 2, '#5c554c');
      p.line(cx, cy - 1, cx, cy - 17, '#2f2c2a');
      p.line(cx, cy - 17, cx + 4, cy - 17, '#2f2c2a');
      p.rect(cx + 3, cy - 15, 3, 4, '#ffda6b');
      p.px(cx + 4, cy - 14, '#fff7d1');
      p.px(cx + 4, cy - 16, '#2f2c2a');
      p.outline('#1a1612');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'estatua': {
      const p = new PixelPainter(28, 38);
      const cx = 14;
      const cy = 30;
      p.isoBox(cx, cy, 7, 3.5, 7, '#d4cbb5', '#b0a690', '#877f6d');
      // Gilded bronze knight statue raising sword!
      p.rect(cx - 3, cy - 17, 6, 10, '#c49642');
      p.rect(cx - 2, cy - 21, 4, 4, '#e0b85c');
      p.line(cx + 3, cy - 16, cx + 7, cy - 24, '#f2d98d'); // sword!
      p.rect(cx - 5, cy - 15, 3, 5, '#9e752e'); // shield
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'poco': {
      const p = new PixelPainter(30, 30);
      const cx = 15;
      const cy = 22;
      p.ellipse(cx, cy, 8, 4.5, '#8c867c');
      p.ellipse(cx, cy - 1, 6, 3, '#3b8db8');
      p.px(cx - 2, cy - 1, '#9be0ff');
      p.line(cx - 6, cy - 1, cx - 6, cy - 11, '#5c3c1e');
      p.line(cx + 6, cy - 1, cx + 6, cy - 11, '#5c3c1e');
      p.isoGable(cx, cy - 10, 8, 3.5, 6, '#874b2c', '#5e321c', '#a8633e', '#402011', '#d9b56c');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'cais_barcos': {
      const p = new PixelPainter(42, 34);
      const cx = 21;
      const cy = 24;
      // Water pool edge beneath pier
      p.isoDiamond(cx, cy + 2, 16, 8, '#2b6f94', '#3886ad');
      p.line(cx - 10, cy + 3, cx - 4, cy + 3, '#88d6f2');
      p.line(cx + 3, cy + 5, cx + 10, cy + 5, '#72c4e6');
      // Timber support stilts
      for (const [sx, sy] of [[-9, 1], [-2, 4], [5, 1], [11, -2]]) {
        p.rect(cx + sx, cy + sy - 5, 2, 8, '#4a3019');
      }
      // Wooden plank pier deck
      p.isoDiamond(cx - 2, cy - 3, 13, 6.5, '#a87643', '#916233');
      for (let i = -9; i <= 7; i += 3) {
        p.line(cx + i, cy - 7, cx + i - 3, cy + 1, '#5e3b1b');
      }
      // Docked striped rowboat floating right side
      p.poly([[cx + 5, cy + 2], [cx + 15, cy - 1], [cx + 13, cy + 4], [cx + 6, cy + 5]], '#8c5527');
      p.line(cx + 6, cy + 2, cx + 14, cy + 0, '#c94a36');
      p.rect(cx + 9, cy + 1, 2, 2, '#f0dec0');
      // Mooring bollard + coiled rope
      p.rect(cx - 10, cy - 7, 3, 5, '#5c3c1e');
      p.px(cx - 9, cy - 7, '#d9b56c');
      p.rect(cx - 6, cy - 3, 3, 2, '#c9b07d');
      // Dock lantern post
      p.line(cx - 11, cy - 2, cx - 11, cy - 15, '#3b2614');
      p.line(cx - 11, cy - 15, cx - 8, cy - 15, '#3b2614');
      p.rect(cx - 9, cy - 13, 3, 3, '#ffdf78');
      p.px(cx - 8, cy - 12, '#fff9db');
      // Ticket booth awning
      p.isoBox(cx - 4, cy - 6, 5, 3, 6, '#e6d8b5', '#c9b995', '#a39370');
      p.isoGable(cx - 4, cy - 12, 6, 3.5, 5, '#2f6e96', '#1f4e6e', '#4990bd', '#15384f', '#f0cf78');
      p.outline('#1c140d');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'bosque': {
      const p = new PixelPainter(44, 40);
      const cx = 22;
      const cy = 29;
      // Soft clearing soil patch
      p.isoDiamond(cx, cy + 1, 16, 8, '#6f8740', '#5a7333');
      p.ellipse(cx + 1, cy + 2, 7, 3.5, '#7a5a3a');
      // Back oak + side pine
      p.rect(cx - 9, cy - 11, 3, 11, '#5c3a1d');
      p.ellipse(cx - 9, cy - 17, 7, 6, '#2d6e32');
      p.ellipse(cx - 11, cy - 19, 4.5, 3.5, '#59a64c');
      p.rect(cx + 7, cy - 10, 3, 10, '#4d3018');
      p.ellipse(cx + 8, cy - 17, 6, 9, '#245936');
      p.ellipse(cx + 7, cy - 20, 3.5, 6, '#3e8750');
      // Chopping stump with embedded steel axe!
      p.rect(cx - 2, cy - 2, 5, 5, '#6e4726');
      p.ellipse(cx + 0.5, cy - 2, 2.5, 1.5, '#d4b37f');
      p.line(cx + 1, cy - 3, cx + 4, cy - 9, '#8c5c32'); // axe handle
      p.rect(cx - 1, cy - 6, 3, 3, '#c8d4de'); // axe blade
      // Stacked cut firewood logs
      for (let i = 0; i < 3; i++) {
        p.rect(cx - 11 + i * 3, cy + 2, 3, 3, '#6e4726');
        p.px(cx - 10 + i * 3, cy + 3, '#cfa872');
      }
      p.rect(cx - 9, cy, 3, 2, '#7d522d');
      p.px(cx - 8, cy + 1, '#e0bc87');
      p.rect(cx - 6, cy, 3, 2, '#7d522d');
      p.px(cx - 5, cy + 1, '#e0bc87');
      // Small wood basket
      p.rect(cx + 6, cy + 1, 4, 4, '#a67a3f');
      p.rect(cx + 7, cy, 2, 2, '#d4b37f');
      p.outline('#1b2416');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'floresta': {
      const p = new PixelPainter(48, 46);
      const cx = 24;
      const cy = 34;
      // Deep ancient woodland floor
      p.isoDiamond(cx, cy + 1, 18, 9, '#396134', '#2e4f29');
      // Fallen mossy log
      p.line(cx - 12, cy + 3, cx - 2, cy + 6, '#5c3c20');
      p.line(cx - 12, cy + 2, cx - 3, cy + 5, '#7a522e');
      p.px(cx - 8, cy + 2, '#6cb04d');
      // Towering dense canopy behind
      p.rect(cx - 11, cy - 15, 4, 15, '#4a2e18');
      p.rect(cx + 8, cy - 17, 4, 17, '#422814');
      p.rect(cx - 1, cy - 19, 5, 19, '#52341b');
      p.ellipse(cx - 10, cy - 20, 8, 7, '#1f4f2b');
      p.ellipse(cx + 9, cy - 22, 8.5, 7.5, '#1b4728');
      p.ellipse(cx + 1, cy - 26, 11, 8.5, '#2a6b36');
      p.ellipse(cx - 2, cy - 29, 7, 5.5, '#439148');
      p.ellipse(cx + 5, cy - 24, 5, 4, '#367d3d');
      // Tiny rustic lumberjack shed
      p.isoBox(cx + 6, cy + 1, 6, 3.5, 7, '#b5844c', '#8c6134', '#634321');
      p.isoGable(cx + 6, cy - 6, 7, 4, 5, '#6e4522', '#4a2d15', '#8f5d32', '#331d0c', '#c79e63');
      p.rect(cx + 4, cy - 3, 3, 4, '#24180e');
      // Wild red-capped forest mushrooms & timber pile
      p.px(cx - 11, cy - 1, '#f0e8d5');
      p.rect(cx - 12, cy - 2, 3, 1, '#d43d35');
      p.px(cx + 1, cy + 4, '#f0e8d5');
      p.rect(cx, cy + 3, 3, 1, '#d43d35');
      p.rect(cx - 6, cy - 1, 5, 3, '#6e4522');
      p.px(cx - 5, cy, '#d9b57e');
      p.px(cx - 3, cy, '#d9b57e');
      p.outline('#121f13');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_piramide_areia': {
      const p = new PixelPainter(46, 44);
      const cx = 23;
      const cy = 34;
      // Sandy stone terrace base
      p.isoDiamond(cx, cy + 1, 20, 9.5, '#c9a059');
      // Stepped sandstone pyramid tiers (5 distinct tiers)
      p.isoBox(cx, cy, 18, 9, 5, '#e8c87d', '#d4ae60', '#a8833e', undefined, '#8f6c30', true);
      p.isoBox(cx, cy - 5, 14, 7, 6, '#edd08a', '#dbb667', '#b08a42', undefined, '#967232', true);
      p.isoBox(cx, cy - 11, 10, 5, 6, '#f2d999', '#e0be6f', '#b89146', undefined, undefined, true);
      p.isoBox(cx, cy - 17, 6, 3, 5, '#f5e0a8', '#e6c577', '#bd974b');
      // Gleaming gold pyramidion capstone
      p.poly([[cx, cy - 30], [cx - 6, cy - 22], [cx, cy - 19]], '#ffe169');
      p.poly([[cx, cy - 30], [cx + 6, cy - 22], [cx, cy - 19]], '#d49d2a');
      p.px(cx, cy - 30, '#fff9c4');
      // Recessed dark tomb entrance with gold lintel & flanking columns
      p.rect(cx - 5, cy - 2, 10, 7, '#6b5228');
      p.rect(cx - 3, cy - 1, 6, 6, '#1f160d');
      p.rect(cx - 5, cy - 3, 10, 2, '#f0c446');
      p.px(cx, cy - 2, '#2ec4b6'); // turquoise scarab seal
      // Miniature flanking obelisks
      p.rect(cx - 14, cy - 5, 2, 8, '#c9a059');
      p.px(cx - 14, cy - 6, '#ffe066');
      p.rect(cx + 12, cy - 5, 2, 8, '#a6813e');
      p.px(cx + 12, cy - 6, '#ffe066');
      p.outline('#2b1e0e');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_piramide_sol': {
      const p = new PixelPainter(54, 52);
      const cx = 27;
      const cy = 41;
      // Grand crimson-sandstone plaza
      p.isoDiamond(cx, cy + 2, 24, 11.5, '#a86b3d');
      // Monumental stepped Great Pyramid
      p.isoBox(cx, cy + 1, 22, 10.5, 6, '#c96f3a', '#a85228', '#7d391a', undefined, '#632b12', true);
      p.isoBox(cx, cy - 5, 18, 8.5, 6, '#d97e43', '#b85c2c', '#873d1b', undefined, '#6e3014', true);
      p.isoBox(cx, cy - 11, 14, 6.5, 6, '#e08f4c', '#c26730', '#91431e', undefined, undefined, true);
      p.isoBox(cx, cy - 17, 10, 5, 6, '#ebad5c', '#d17836', '#9e4c21');
      p.isoBox(cx, cy - 23, 6, 3, 5, '#f2c46b', '#d98f3d', '#ad5d28');
      // Blazing ruby-gold sun capstone
      p.poly([[cx, cy - 38], [cx - 6, cy - 28], [cx, cy - 25]], '#ffdf5e');
      p.poly([[cx, cy - 38], [cx + 6, cy - 28], [cx, cy - 25]], '#d46b1c');
      p.rect(cx - 1, cy - 34, 2, 3, '#ff4d2b');
      p.px(cx, cy - 38, '#fff7bd');
      // Grand obsidian-framed staircase & doorway
      p.rect(cx - 6, cy - 2, 12, 9, '#3d2521');
      p.rect(cx - 4, cy - 1, 8, 7, '#170f0e');
      p.rect(cx - 6, cy - 4, 12, 2, '#f0be46');
      p.rect(cx - 2, cy - 6, 4, 2, '#ff6a33'); // sun disk
      // Flanking tall obsidian braziers
      p.rect(cx - 11, cy - 3, 3, 7, '#2f2833');
      p.rect(cx - 11, cy - 6, 3, 3, '#ff8f2b');
      p.px(cx - 10, cy - 6, '#fff08a');
      p.rect(cx + 8, cy - 3, 3, 7, '#2f2833');
      p.rect(cx + 8, cy - 6, 3, 3, '#ff8f2b');
      p.px(cx + 9, cy - 6, '#fff08a');
      // Gold zigurat trims on corners
      p.px(cx - 18, cy - 5, '#f5c84c');
      p.px(cx + 17, cy - 5, '#f5c84c');
      p.px(cx - 14, cy - 11, '#f5c84c');
      p.px(cx + 13, cy - 11, '#f5c84c');
      p.outline('#24120c');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'mina_ouro': {
      const p = new PixelPainter(42, 36);
      const cx = 21;
      const cy = 26;
      // Rocky hillside base
      p.isoDiamond(cx, cy + 1, 16, 8, '#7a6f5e');
      p.poly([[cx - 15, cy - 1], [cx - 12, cy - 14], [cx - 2, cy - 20], [cx + 10, cy - 16], [cx + 15, cy - 2], [cx + 12, cy + 4], [cx - 10, cy + 5]], '#6e6559', '#574f45');
      p.poly([[cx - 12, cy - 14], [cx - 2, cy - 20], [cx + 9, cy - 16], [cx + 3, cy - 11]], '#8f8473');
      // Timber-supported mine tunnel entrance
      p.rect(cx - 6, cy - 10, 12, 11, '#211912');
      p.rect(cx - 8, cy - 11, 2, 12, '#6e4724');
      p.rect(cx + 6, cy - 11, 2, 12, '#573619');
      p.rect(cx - 9, cy - 13, 18, 3, '#82552b');
      // Iron rails emerging from tunnel
      p.line(cx - 2, cy + 1, cx + 6, cy + 6, '#99a3ad');
      p.line(cx + 2, cy + 0, cx + 10, cy + 5, '#99a3ad');
      // Wooden mine cart overflowing with glittering gold nuggets!
      p.rect(cx + 3, cy - 1, 8, 5, '#5e4024');
      p.rect(cx + 2, cy - 1, 10, 1, '#3d3935');
      p.rect(cx + 4, cy - 4, 6, 3, '#e8b735');
      p.px(cx + 5, cy - 4, '#fff29c');
      p.px(cx + 8, cy - 3, '#ffd24d');
      // Gold veins sparkling in rock wall + hanging lantern
      p.rect(cx - 12, cy - 6, 3, 2, '#f0be35');
      p.px(cx - 11, cy - 6, '#fff5b0');
      p.rect(cx + 9, cy - 10, 3, 2, '#f0be35');
      p.rect(cx - 8, cy - 6, 2, 3, '#ffcf54');
      // Pile of gold ore left side
      p.ellipse(cx - 10, cy + 3, 4, 2.5, '#d9a429');
      p.px(cx - 10, cy + 2, '#fff099');
      p.outline('#1c1712');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'mina_gemas': {
      const p = new PixelPainter(42, 36);
      const cx = 21;
      const cy = 26;
      // Dark slate crystal mountain base
      p.isoDiamond(cx, cy + 1, 16, 8, '#585c6b');
      p.poly([[cx - 15, cy - 1], [cx - 11, cy - 15], [cx, cy - 21], [cx + 11, cy - 15], [cx + 15, cy - 2], [cx + 11, cy + 5], [cx - 10, cy + 5]], '#4a4e5e', '#3a3d4a');
      p.poly([[cx - 11, cy - 15], [cx, cy - 21], [cx + 10, cy - 15], [cx + 1, cy - 11]], '#6a6f82');
      // Reinforced shaft entrance
      p.rect(cx - 6, cy - 10, 12, 11, '#191a24');
      p.rect(cx - 8, cy - 11, 2, 12, '#63534a');
      p.rect(cx + 6, cy - 11, 2, 12, '#4d3f38');
      p.rect(cx - 9, cy - 13, 18, 3, '#78665a');
      // Big jutting crystal clusters (emerald, sapphire, ruby)
      p.poly([[cx - 13, cy - 6], [cx - 11, cy - 16], [cx - 8, cy - 7]], '#2dd9a3');
      p.px(cx - 11, cy - 15, '#c4ffed');
      p.poly([[cx + 8, cy - 6], [cx + 12, cy - 16], [cx + 14, cy - 7]], '#e6496b');
      p.px(cx + 12, cy - 15, '#ffc2cf');
      p.poly([[cx - 3, cy - 17], [cx, cy - 25], [cx + 3, cy - 17]], '#42b8ff');
      p.px(cx, cy - 24, '#d9f3ff');
      // Iron rails + mine cart filled with jewels
      p.line(cx - 2, cy + 1, cx + 6, cy + 6, '#99a3ad');
      p.rect(cx + 2, cy - 1, 9, 5, '#4c4752');
      p.px(cx + 3, cy - 3, '#2dd9a3');
      p.px(cx + 5, cy - 4, '#e6496b');
      p.px(cx + 7, cy - 3, '#42b8ff');
      p.px(cx + 9, cy - 2, '#ffe459');
      // Scattered crystal shards
      p.rect(cx - 11, cy + 2, 3, 2, '#2dd9a3');
      p.px(cx - 9, cy + 3, '#e6496b');
      p.outline('#161621');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'canalizador_arcano': {
      const p = new PixelPainter(38, 46);
      const cx = 19;
      const cy = 35;
      // Circular stone & rune pedestal
      p.isoDiamond(cx, cy + 1, 15, 7.5, '#59506b');
      p.isoBox(cx, cy, 12, 6, 4, '#8d82a3', '#6b6080', '#4f4661');
      // Glowing cyan/violet arcane circle pixels
      p.isoDiamond(cx, cy - 4, 9, 4.5, '#2b1e42');
      p.isoDiamond(cx, cy - 4, 7, 3.5, '#7e4ff5');
      p.isoDiamond(cx, cy - 4, 4, 2, '#85f0ff');
      // Four small brass containment pylons
      for (const [ox, oy] of [[-9, -3], [9, -3], [-4, -7], [4, -7]]) {
        p.rect(cx + ox - 1, cy + oy - 8, 2, 9, '#d9aa43');
        p.px(cx + ox - 1, cy + oy - 9, '#85f0ff');
      }
      // Tall floating arcane crystal obelisk
      p.poly([[cx, cy - 35], [cx - 5, cy - 21], [cx, cy - 9]], '#7f42f5');
      p.poly([[cx, cy - 35], [cx + 5, cy - 21], [cx, cy - 9]], '#4f20b8');
      p.poly([[cx, cy - 31], [cx - 3, cy - 21], [cx, cy - 13]], '#78e8ff');
      p.px(cx - 1, cy - 26, '#ffffff');
      // Brass ring hugging crystal mid-section
      p.line(cx - 7, cy - 20, cx + 7, cy - 20, '#f0c44c');
      p.px(cx - 7, cy - 21, '#ffe985');
      p.px(cx + 7, cy - 21, '#ffe985');
      p.outline('#1c1429');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'ruina_mina_ouro': {
      const p = new PixelPainter(42, 38);
      const cx = 21;
      const cy = 27;
      // Dark ruined stone & dirt rubble base
      p.isoDiamond(cx, cy + 1, 16, 8, '#4a433d');
      p.poly(
        [
          [cx - 15, cy - 1],
          [cx - 13, cy - 12],
          [cx - 5, cy - 18],
          [cx + 3, cy - 14],
          [cx + 12, cy - 11],
          [cx + 15, cy - 1],
          [cx + 12, cy + 5],
          [cx - 11, cy + 5],
        ],
        '#4e4742',
        '#36312d'
      );
      p.poly([[cx - 13, cy - 12], [cx - 5, cy - 18], [cx + 3, cy - 14], [cx - 3, cy - 9]], '#695f56');
      // Collapsed dark gaping cavern entrance
      p.rect(cx - 7, cy - 10, 14, 12, '#120e0d');
      // Broken crooked timber beams
      p.line(cx - 8, cy - 11, cx - 4, cy + 1, '#543820');
      p.line(cx - 7, cy - 11, cx - 3, cy + 1, '#3d2816');
      p.line(cx + 8, cy - 11, cx + 6, cy + 1, '#4a311c');
      p.line(cx - 9, cy - 12, cx + 7, cy - 8, '#5c3c22');
      p.line(cx - 9, cy - 11, cx + 7, cy - 7, '#3d2614');
      // Tumbled boulders & cracked rail
      p.ellipse(cx - 9, cy + 2, 4, 2.5, '#665d54');
      p.ellipse(cx + 8, cy + 2, 4.5, 2.8, '#575049');
      p.ellipse(cx + 2, cy + 3, 3, 2, '#696159');
      p.line(cx - 2, cy + 2, cx + 4, cy + 6, '#5c6066');
      // Broken overturned cart fragment
      p.rect(cx - 13, cy - 3, 6, 4, '#47301b');
      p.px(cx - 11, cy - 2, '#6e5234');
      // Eerie glowing dungeon eyes inside the collapsed shaft
      p.px(cx - 2, cy - 5, '#ffaa3b');
      p.px(cx + 2, cy - 5, '#ffaa3b');
      p.px(cx - 1, cy - 2, '#c86cff');
      p.px(cx + 3, cy - 3, '#c86cff');
      p.outline('#120e0c');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'bosque_caido': {
      const p = new PixelPainter(42, 40);
      const cx = 21;
      const cy = 28;
      // Dead mossy soil base
      p.isoDiamond(cx, cy + 1, 16, 8, '#3f3d30');
      p.isoDiamond(cx, cy, 13, 6.5, '#2f3326');
      // Jagged dead tree stumps
      p.rect(cx - 12, cy - 8, 5, 10, '#47382b');
      p.rect(cx - 11, cy - 10, 3, 3, '#5c4938');
      p.rect(cx + 7, cy - 6, 5, 8, '#3d3025');
      p.px(cx + 9, cy - 8, '#594737');
      // Hollow twisted root dungeon arch
      p.poly(
        [
          [cx - 10, cy + 1],
          [cx - 12, cy - 9],
          [cx - 4, cy - 18],
          [cx + 4, cy - 17],
          [cx + 11, cy - 8],
          [cx + 9, cy + 1],
        ],
        '#382b23',
        '#241b16'
      );
      // Blackened cavern mouth beneath twisted roots
      p.rect(cx - 5, cy - 9, 10, 10, '#10140f');
      // Eerie sickly emerald/amber glow from inside
      p.px(cx - 2, cy - 5, '#86e85b');
      p.px(cx + 2, cy - 4, '#86e85b');
      p.px(cx, cy - 2, '#d8ff78');
      // Fallen dead trunk across front-left
      p.line(cx - 15, cy + 2, cx - 2, cy + 5, '#4d3b2c');
      p.line(cx - 15, cy + 1, cx - 2, cy + 4, '#664f3b');
      // Dead thorny brambles & violet corruption spores
      p.line(cx - 7, cy - 15, cx - 13, cy - 20, '#362721');
      p.line(cx + 4, cy - 16, cx + 11, cy - 22, '#362721');
      p.px(cx - 12, cy - 19, '#9f63d6');
      p.px(cx + 10, cy - 21, '#9f63d6');
      p.px(cx + 5, cy + 2, '#739e48');
      p.outline('#12100d');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'canalizador_corrompido': {
      const p = new PixelPainter(40, 44);
      const cx = 20;
      const cy = 33;
      // Cracked darkened stone pedestal
      p.isoDiamond(cx, cy + 1, 15, 7.5, '#3b2b3d');
      p.isoBox(cx, cy, 12, 6, 4, '#544159', '#3f3045', '#2a1f30');
      // Corrupted crimson/magenta fissure circle
      p.isoDiamond(cx, cy - 4, 9, 4.5, '#1a0c1f');
      p.isoDiamond(cx, cy - 4, 7, 3.5, '#992266');
      p.isoDiamond(cx, cy - 4, 4, 2, '#ff4fa3');
      // Bent broken brass pylons
      p.rect(cx - 10, cy - 9, 2, 7, '#7a5d2e');
      p.px(cx - 11, cy - 10, '#ff4fa3');
      p.rect(cx + 8, cy - 8, 2, 6, '#694e26');
      p.px(cx + 9, cy - 9, '#ff4fa3');
      // Tilted shattered obsidian crystal
      p.poly([[cx + 3, cy - 30], [cx - 4, cy - 18], [cx - 1, cy - 8]], '#4a1b4f');
      p.poly([[cx + 3, cy - 30], [cx + 8, cy - 18], [cx - 1, cy - 8]], '#2d0f33');
      // Unstable glowing magenta crack splitting the obelisk
      p.line(cx + 2, cy - 26, cx - 1, cy - 18, '#ff4fa3');
      p.line(cx - 1, cy - 18, cx + 2, cy - 12, '#ff4fa3');
      p.px(cx, cy - 19, '#ffd6ec');
      // Floating broken shards around pedestal
      p.rect(cx - 11, cy - 19, 3, 4, '#5e1f5e');
      p.px(cx - 10, cy - 18, '#ff4fa3');
      p.rect(cx + 10, cy - 22, 3, 3, '#4a184f');
      p.px(cx + 11, cy - 21, '#ff7bc2');
      // Fallen crystal debris
      p.rect(cx - 7, cy + 2, 3, 2, '#7d205a');
      p.rect(cx + 5, cy + 1, 4, 2, '#3d1545');
      p.outline('#140817');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'sede_cla': {
      const p = new PixelPainter(44, 48);
      const cx = 22;
      const cy = 36;
      // Stone courtyard terrace
      p.isoDiamond(cx, cy + 2, 17, 8.5, '#7a7267');
      p.isoDiamond(cx, cy + 1, 15, 7.5, '#b8ae9e');
      // Main keep stone base
      p.isoBox(cx, cy - 2, 12, 6, 12, '#d8ceb9', '#c2b69e', '#8c816d');
      // Timber beams
      p.rect(cx - 10, cy - 13, 2, 12, '#5e3d22');
      p.rect(cx + 8, cy - 13, 2, 12, '#4a2f1a');
      // Steep pitched roof
      p.poly([[cx, cy - 28], [cx - 14, cy - 13], [cx, cy - 8]], '#705842');
      p.poly([[cx, cy - 28], [cx + 14, cy - 13], [cx, cy - 8]], '#4e3c2d');
      p.line(cx, cy - 28, cx, cy - 8, '#8f7255');
      // Grand arched doorway
      p.rect(cx - 3, cy - 7, 6, 7, '#2d1c10');
      p.rect(cx - 2, cy - 8, 4, 2, '#2d1c10');
      // Golden roof crest & flagpole
      p.rect(cx - 1, cy - 39, 2, 12, '#e6c260');
      p.rect(cx - 2, cy - 41, 4, 2, '#ffe58a');
      // Flanking wall shields (blank stone/gold base tinted by clan overlay)
      p.rect(cx - 8, cy - 9, 3, 4, '#e2be64');
      p.rect(cx + 5, cy - 9, 3, 4, '#e2be64');
      p.outline('#1c1510');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'estandarte_cla': {
      const p = new PixelPainter(36, 46);
      const cx = 18;
      const cy = 36;
      // Stepped marble plinth
      p.isoBox(cx, cy, 10, 5, 4, '#d8d0c0', '#b5aa98', '#7e7567');
      p.isoBox(cx, cy - 4, 7, 3.5, 4, '#e6decb', '#c2b69f', '#8c816f');
      // Tall carved obelisk shaft
      p.poly([[cx, cy - 34], [cx - 4, cy - 8], [cx, cy - 6]], '#dfd5c0');
      p.poly([[cx, cy - 34], [cx + 4, cy - 8], [cx, cy - 6]], '#a69c88');
      // Gold rune bands
      p.rect(cx - 3, cy - 14, 6, 2, '#e6b835');
      p.rect(cx - 2, cy - 23, 4, 2, '#e6b835');
      // Glowing finial diamond
      p.poly([[cx, cy - 41], [cx - 4, cy - 36], [cx, cy - 31], [cx + 4, cy - 36]], '#ffdb6e');
      p.px(cx, cy - 36, '#fff8d4');
      p.outline('#1b140d');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'quartel_cla': {
      const p = new PixelPainter(44, 48);
      const cx = 22;
      const cy = 36;
      // Cobble war yard
      p.isoDiamond(cx, cy + 2, 17, 8.5, '#595047');
      p.isoBox(cx, cy - 1, 13, 6.5, 11, '#9c8e7c', '#7a6f61', '#544c42');
      // Battlement crenellations
      for (let bx = -11; bx <= 9; bx += 4) {
        p.rect(cx + bx, cy - 15, 2, 3, '#b8ab9a');
      }
      // Corner iron braziers
      p.rect(cx - 12, cy - 17, 3, 3, '#3b3732');
      p.rect(cx - 11, cy - 20, 2, 3, '#ff7b29');
      p.px(cx - 11, cy - 21, '#ffe066');
      p.rect(cx + 9, cy - 17, 3, 3, '#3b3732');
      p.rect(cx + 10, cy - 20, 2, 3, '#ff7b29');
      p.px(cx + 10, cy - 21, '#ffe066');
      // Central gabled war hall roof
      p.poly([[cx, cy - 29], [cx - 9, cy - 14], [cx, cy - 10]], '#8c2d2d');
      p.poly([[cx, cy - 29], [cx + 9, cy - 14], [cx, cy - 10]], '#5e1c1c');
      // Crossed broadswords crest
      p.line(cx - 4, cy - 19, cx + 4, cy - 13, '#d9dfe6');
      p.line(cx + 4, cy - 19, cx - 4, cy - 13, '#d9dfe6');
      p.rect(cx - 3, cy - 6, 6, 6, '#261810');
      p.outline('#1a120e');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'camara_tesouro_cla': {
      const p = new PixelPainter(46, 54);
      const cx = 23;
      const cy = 41;
      // Grand gilded marble platform
      p.isoDiamond(cx, cy + 2, 18, 9, '#8c7852');
      p.isoBox(cx, cy, 14, 7, 13, '#ede4d2', '#d4c6a8', '#9e8e6e');
      // Flanking gold domes
      p.isoBox(cx - 10, cy - 6, 4, 2, 10, '#f2e6cf', '#c9b894', '#8c7d60');
      p.ellipse(cx - 10, cy - 18, 4, 3, '#eab308');
      p.isoBox(cx + 10, cy - 6, 4, 2, 10, '#f2e6cf', '#c9b894', '#8c7d60');
      p.ellipse(cx + 10, cy - 18, 4, 3, '#ca8a04');
      // Towering golden central citadel dome
      p.isoBox(cx, cy - 13, 7, 3.5, 11, '#f7eedc', '#dbcaa5', '#a3916e');
      p.ellipse(cx, cy - 26, 7, 5, '#facc15');
      p.ellipse(cx + 2, cy - 26, 4, 4, '#ca8a04');
      p.rect(cx - 1, cy - 39, 2, 11, '#fef08a');
      p.poly([[cx, cy - 44], [cx - 3, cy - 39], [cx, cy - 36], [cx + 3, cy - 39]], '#fff7bf');
      // Vault arch doorway
      p.rect(cx - 3, cy - 7, 6, 7, '#38250e');
      p.rect(cx - 4, cy - 8, 8, 2, '#eab308');
      p.outline('#1c140a');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'torre_linguistica': {
      const p = new PixelPainter(44, 62);
      const cx = 22;
      const cy = 50;
      // Stepped carved slate base
      p.isoDiamond(cx, cy + 2, 16, 8, '#334155');
      p.isoBox(cx, cy, 12, 6, 6, '#64748b', '#475569', '#334155');
      // Tall cylindrical scholarly stone tower
      p.rect(cx - 8, cy - 32, 16, 29, '#94a3b8');
      p.rect(cx - 8, cy - 32, 6, 29, '#cbd5e1');
      p.rect(cx + 3, cy - 32, 5, 29, '#64748b');
      // Illuminated carved glyph bands wrapping the spire
      p.rect(cx - 8, cy - 12, 16, 2, '#0ea5e9');
      p.px(cx - 5, cy - 12, '#e0f2fe');
      p.px(cx + 1, cy - 12, '#fde047');
      p.rect(cx - 8, cy - 22, 16, 2, '#0ea5e9');
      p.px(cx - 2, cy - 22, '#e0f2fe');
      p.px(cx + 4, cy - 22, '#fde047');
      // Narrow archive lancet windows
      p.rect(cx - 2, cy - 29, 4, 5, '#0f172a');
      p.rect(cx - 1, cy - 28, 2, 3, '#7dd3fc');
      p.rect(cx - 3, cy - 7, 6, 7, '#1e293b');
      p.rect(cx - 2, cy - 6, 4, 2, '#38bdf8');
      // Upper balcony ring
      p.rect(cx - 10, cy - 35, 20, 4, '#475569');
      p.rect(cx - 10, cy - 36, 20, 1, '#e2e8f0');
      // Observatory dome in deep indigo & brass
      p.ellipse(cx, cy - 41, 9, 6, '#1e3a8a');
      p.ellipse(cx - 2, cy - 42, 5, 4, '#2563eb');
      p.rect(cx - 1, cy - 52, 2, 8, '#eab308');
      // Astrolabe glowing crystal finial
      p.poly([[cx, cy - 57], [cx - 3, cy - 53], [cx, cy - 49], [cx + 3, cy - 53]], '#7dd3fc');
      p.px(cx, cy - 53, '#ffffff');
      p.outline('#0f172a');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'boneco_neve': {
      const p = new PixelPainter(26, 32);
      const cx = 13;
      const cy = 26;
      // Soft snow mound base
      p.ellipse(cx, cy + 1, 7, 3, '#cbd5e1');
      p.ellipse(cx, cy, 6, 2, '#f8fafc');
      // Bottom snowball
      p.ellipse(cx, cy - 4, 6, 5, '#e2e8f0');
      p.ellipse(cx - 1, cy - 5, 4.5, 4, '#ffffff');
      // Middle snowball & coal buttons
      p.ellipse(cx, cy - 11, 5, 4, '#e2e8f0');
      p.ellipse(cx - 1, cy - 12, 3.8, 3, '#ffffff');
      p.px(cx, cy - 11, '#1e293b');
      p.px(cx, cy - 8, '#1e293b');
      // Twig arms
      p.line(cx - 4, cy - 12, cx - 10, cy - 16, '#78350f');
      p.line(cx - 8, cy - 15, cx - 9, cy - 18, '#78350f');
      p.line(cx + 4, cy - 12, cx + 10, cy - 15, '#78350f');
      p.line(cx + 8, cy - 14, cx + 10, cy - 18, '#78350f');
      // Cozy red scarf
      p.rect(cx - 4, cy - 15, 8, 2, '#dc2626');
      p.rect(cx + 2, cy - 14, 2, 5, '#ef4444');
      // Head
      p.ellipse(cx, cy - 19, 4, 3.8, '#e2e8f0');
      p.ellipse(cx - 1, cy - 20, 3, 2.8, '#ffffff');
      // Eyes & carrot nose
      p.px(cx - 2, cy - 20, '#0f172a');
      p.px(cx + 1, cy - 20, '#0f172a');
      p.rect(cx, cy - 19, 4, 1, '#f97316');
      p.px(cx + 3, cy - 19, '#ea580c');
      // Top hat
      p.rect(cx - 5, cy - 23, 10, 1, '#1e293b');
      p.rect(cx - 3, cy - 28, 6, 5, '#0f172a');
      p.rect(cx - 3, cy - 24, 6, 1, '#dc2626');
      p.outline('#1e293b');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'pinheiro_nevado': {
      const p = new PixelPainter(30, 40);
      const cx = 15;
      const cy = 34;
      p.ellipse(cx, cy + 1, 7, 2.5, '#cbd5e1');
      p.rect(cx - 2, cy - 7, 4, 8, '#5c3a21');
      // Layered dark evergreen pine boughs with fluffy snow caps
      const tiers = [
        { y: cy - 8, w: 11, h: 7 },
        { y: cy - 15, w: 9, h: 7 },
        { y: cy - 22, w: 7, h: 7 },
        { y: cy - 28, w: 4, h: 6 },
      ];
      for (const tier of tiers) {
        p.poly(
          [
            [cx, tier.y - tier.h],
            [cx - tier.w, tier.y],
            [cx + tier.w, tier.y],
          ],
          '#1e4d45'
        );
        p.poly(
          [
            [cx, tier.y - tier.h],
            [cx - tier.w + 1, tier.y - 2],
            [cx + tier.w - 3, tier.y - 2],
          ],
          '#2d6b5e'
        );
        // Fluffy snow cap hugging each bough
        p.poly(
          [
            [cx, tier.y - tier.h],
            [cx - Math.max(2, tier.w - 2), tier.y - 3],
            [cx + Math.max(2, tier.w - 2), tier.y - 3],
          ],
          '#f1f5f9'
        );
        p.px(cx, tier.y - tier.h + 1, '#ffffff');
      }
      p.outline('#0f2626');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'lanterna_gelo': {
      const p = new PixelPainter(22, 34);
      const cx = 11;
      const cy = 28;
      p.ellipse(cx, cy + 1, 5, 2, '#cbd5e1');
      // Sculpted frost stone pillar
      p.rect(cx - 2, cy - 15, 4, 15, '#94a3b8');
      p.rect(cx - 1, cy - 15, 2, 15, '#e0f2fe');
      // Base pedestal & curved lantern cage
      p.rect(cx - 4, cy - 2, 8, 2, '#64748b');
      p.rect(cx - 4, cy - 16, 8, 2, '#7dd3fc');
      p.rect(cx - 3, cy - 22, 6, 6, '#0ea5e9');
      p.rect(cx - 2, cy - 21, 4, 4, '#7dd3fc');
      p.rect(cx - 1, cy - 20, 2, 2, '#ffffff');
      // Pointed ice roof cap
      p.poly([[cx, cy - 28], [cx - 6, cy - 22], [cx + 6, cy - 22]], '#e0f2fe');
      p.poly([[cx, cy - 28], [cx, cy - 22], [cx + 6, cy - 22]], '#7dd3fc');
      p.outline('#0c2940');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'cristal_geada': {
      const p = new PixelPainter(30, 36);
      const cx = 15;
      const cy = 30;
      p.ellipse(cx, cy + 1, 9, 3.5, '#cbd5e1');
      p.ellipse(cx, cy, 7, 2.5, '#e0f2fe');
      // Left shard
      p.poly([[cx - 9, cy - 1], [cx - 11, cy - 14], [cx - 5, cy - 18], [cx - 3, cy - 1]], '#0284c7');
      p.poly([[cx - 9, cy - 1], [cx - 11, cy - 14], [cx - 6, cy - 16], [cx - 5, cy - 1]], '#7dd3fc');
      // Right shard
      p.poly([[cx + 3, cy - 1], [cx + 6, cy - 15], [cx + 11, cy - 10], [cx + 8, cy - 1]], '#0369a1');
      p.poly([[cx + 3, cy - 1], [cx + 6, cy - 15], [cx + 8, cy - 11], [cx + 6, cy - 1]], '#38bdf8');
      // Towering central frost crystal
      p.poly([[cx - 5, cy], [cx - 6, cy - 16], [cx, cy - 27], [cx + 6, cy - 16], [cx + 5, cy]], '#0ea5e9');
      p.poly([[cx - 5, cy], [cx - 6, cy - 16], [cx, cy - 27], [cx, cy]], '#bae6fd');
      p.line(cx - 2, cy - 21, cx - 2, cy - 8, '#ffffff');
      p.px(cx + 2, cy - 14, '#e0f2fe');
      p.outline('#082f49');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'iglu_decor': {
      const p = new PixelPainter(34, 28);
      const cx = 17;
      const cy = 22;
      p.ellipse(cx, cy + 1, 13, 5, '#cbd5e1');
      // Snow dome
      p.ellipse(cx, cy - 2, 12, 10, '#e2e8f0');
      p.ellipse(cx - 2, cy - 4, 9, 8, '#f8fafc');
      p.ellipse(cx - 3, cy - 7, 5, 4, '#ffffff');
      // Carved ice block seams
      p.line(cx - 10, cy - 5, cx + 10, cy - 5, '#94a3b8');
      p.line(cx - 8, cy - 9, cx + 8, cy - 9, '#94a3b8');
      p.line(cx - 4, cy - 12, cx - 4, cy - 5, '#cbd5e1');
      p.line(cx + 4, cy - 12, cx + 4, cy - 5, '#cbd5e1');
      // Tunnel entrance with warm cozy glow inside
      p.rect(cx - 4, cy - 6, 8, 8, '#e2e8f0');
      p.rect(cx - 3, cy - 5, 6, 7, '#0f172a');
      p.rect(cx - 2, cy - 3, 4, 5, '#f59e0b');
      p.rect(cx - 1, cy - 1, 2, 3, '#fef08a');
      p.outline('#334155');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'arco_gelo': {
      const p = new PixelPainter(40, 42);
      const cx = 20;
      const cy = 35;
      p.ellipse(cx - 11, cy + 1, 5, 2.5, '#cbd5e1');
      p.ellipse(cx + 11, cy + 1, 5, 2.5, '#cbd5e1');
      // Left and right sculpted glacier pillars
      p.rect(cx - 14, cy - 22, 6, 23, '#0284c7');
      p.rect(cx - 14, cy - 22, 3, 23, '#bae6fd');
      p.rect(cx + 8, cy - 22, 6, 23, '#0284c7');
      p.rect(cx + 8, cy - 22, 3, 23, '#bae6fd');
      // Pillar base caps
      p.rect(cx - 15, cy - 2, 8, 2, '#e0f2fe');
      p.rect(cx + 7, cy - 2, 8, 2, '#e0f2fe');
      // Clean hollow frozen archway crown
      p.poly(
        [
          [cx - 15, cy - 21],
          [cx - 11, cy - 30],
          [cx, cy - 35],
          [cx + 11, cy - 30],
          [cx + 15, cy - 21],
          [cx + 9, cy - 20],
          [cx + 5, cy - 26],
          [cx, cy - 28],
          [cx - 5, cy - 26],
          [cx - 9, cy - 20],
        ],
        '#38bdf8'
      );
      p.poly(
        [
          [cx - 15, cy - 21],
          [cx - 11, cy - 30],
          [cx, cy - 35],
          [cx + 11, cy - 30],
          [cx + 15, cy - 21],
          [cx + 10, cy - 24],
          [cx, cy - 30],
          [cx - 10, cy - 24],
        ],
        '#e0f2fe'
      );
      // Hanging sparkling icicles
      p.poly([[cx - 7, cy - 22], [cx - 6, cy - 14], [cx - 5, cy - 22]], '#7dd3fc');
      p.poly([[cx - 1, cy - 27], [cx, cy - 18], [cx + 1, cy - 27]], '#ffffff');
      p.poly([[cx + 5, cy - 22], [cx + 6, cy - 15], [cx + 7, cy - 22]], '#7dd3fc');
      // Spire crystal finial
      p.poly([[cx, cy - 41], [cx - 3, cy - 35], [cx, cy - 30], [cx + 3, cy - 35]], '#67e8f9');
      p.px(cx, cy - 35, '#ffffff');
      p.outline('#0c2940');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_cidadela_glaciar': {
      const p = new PixelPainter(48, 56);
      const cx = 24;
      const cy = 46;
      // Frosted rocky island base
      p.isoDiamond(cx, cy + 2, 20, 10, '#94a3b8');
      p.isoDiamond(cx, cy, 18, 9, '#e0f2fe');
      // Side ice bastions
      p.rect(cx - 16, cy - 22, 8, 22, '#38bdf8');
      p.rect(cx - 16, cy - 22, 3, 22, '#e0f2fe');
      p.poly([[cx - 17, cy - 22], [cx - 12, cy - 36], [cx - 7, cy - 22]], '#7dd3fc');
      p.rect(cx + 8, cy - 22, 8, 22, '#0284c7');
      p.rect(cx + 8, cy - 22, 3, 22, '#7dd3fc');
      p.poly([[cx + 7, cy - 22], [cx + 12, cy - 36], [cx + 17, cy - 22]], '#38bdf8');
      // Central frozen citadel keep
      p.rect(cx - 10, cy - 30, 20, 30, '#0ea5e9');
      p.rect(cx - 10, cy - 30, 7, 30, '#bae6fd');
      p.rect(cx + 4, cy - 30, 6, 30, '#0369a1');
      // Jagged glacier spires crowning the keep
      p.poly([[cx - 9, cy - 30], [cx - 5, cy - 46], [cx, cy - 30]], '#e0f2fe');
      p.poly([[cx - 2, cy - 30], [cx + 2, cy - 50], [cx + 6, cy - 30]], '#67e8f9');
      p.poly([[cx + 4, cy - 30], [cx + 8, cy - 43], [cx + 10, cy - 30]], '#bae6fd');
      // Glowing cyan dungeon portal
      p.rect(cx - 5, cy - 12, 10, 13, '#082f49');
      p.rect(cx - 3, cy - 10, 6, 11, '#0c4a6e');
      p.rect(cx - 2, cy - 7, 4, 8, '#38bdf8');
      p.px(cx, cy - 5, '#ffffff');
      // Frosted rune windows
      p.rect(cx - 6, cy - 24, 3, 4, '#e0f2fe');
      p.rect(cx + 3, cy - 24, 3, 4, '#e0f2fe');
      p.outline('#082f49');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'masmorra_abismo_permafrost': {
      const p = new PixelPainter(50, 58);
      const cx = 25;
      const cy = 48;
      // Dark arctic rift crater base
      p.isoDiamond(cx, cy + 2, 22, 11, '#0f172a');
      p.isoDiamond(cx, cy, 19, 9.5, '#1e3a8a');
      // Swirling permafrost abyss pit
      p.ellipse(cx, cy - 2, 13, 6.5, '#082f49');
      p.ellipse(cx, cy - 2, 9, 4.5, '#06b6d4');
      p.ellipse(cx, cy - 2, 5, 2.5, '#cffafe');
      // Towering jagged obsidian-ice fangs framing the abyss
      p.poly([[cx - 20, cy - 2], [cx - 17, cy - 34], [cx - 9, cy - 10]], '#0369a1');
      p.poly([[cx - 20, cy - 2], [cx - 17, cy - 34], [cx - 13, cy - 12]], '#bae6fd');
      p.poly([[cx + 20, cy - 2], [cx + 17, cy - 36], [cx + 9, cy - 10]], '#0c4a6e');
      p.poly([[cx + 20, cy - 2], [cx + 17, cy - 36], [cx + 14, cy - 14]], '#38bdf8');
      // Giant northern crown arch of ancient ice horns
      p.poly([[cx - 12, cy - 10], [cx - 8, cy - 48], [cx, cy - 28]], '#0ea5e9');
      p.poly([[cx + 12, cy - 10], [cx + 8, cy - 50], [cx, cy - 28]], '#0284c7');
      p.poly([[cx - 5, cy - 26], [cx, cy - 53], [cx + 5, cy - 26]], '#e0f2fe');
      // Floating glacial heart crystal inside the arch
      p.poly([[cx, cy - 34], [cx - 5, cy - 25], [cx, cy - 16], [cx + 5, cy - 25]], '#22d3ee');
      p.poly([[cx, cy - 32], [cx - 3, cy - 25], [cx, cy - 18], [cx + 3, cy - 25]], '#ecfeff');
      // Blazing icy runes
      p.px(cx - 13, cy - 18, '#67e8f9');
      p.px(cx + 13, cy - 20, '#67e8f9');
      p.px(cx, cy - 44, '#ffffff');
      p.outline('#020617');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'cacto': {
      const p = new PixelPainter(22, 28);
      const cx = 11;
      const cy = 22;
      // Sandy tuft base
      p.ellipse(cx, cy + 1, 5, 2, '#c9a35d');
      // Main ribbed saguaro trunk
      p.rect(cx - 2, cy - 15, 4, 16, '#3e8034');
      p.rect(cx - 1, cy - 16, 2, 16, '#58a848');
      p.px(cx - 1, cy - 17, '#ff6ea6'); // tiny pink desert blossom
      // Left arm
      p.rect(cx - 6, cy - 10, 4, 2, '#3e8034');
      p.rect(cx - 6, cy - 14, 2, 5, '#58a848');
      // Right arm
      p.rect(cx + 2, cy - 8, 4, 2, '#3e8034');
      p.rect(cx + 4, cy - 12, 2, 5, '#4c943e');
      p.outline('#1a2b17');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'palmeira': {
      const p = new PixelPainter(30, 38);
      const cx = 15;
      const cy = 31;
      // Warm sand mound
      p.ellipse(cx, cy + 1, 6, 2.5, '#c9a35d');
      // Curved segmented trunk
      for (let i = 0; i < 18; i++) {
        const tx = Math.round(cx - 2 + Math.sin(i * 0.14) * 3);
        const ty = cy - i;
        p.rect(tx, ty, 3, 2, i % 3 === 0 ? '#6e4c2a' : '#8f6538');
      }
      // Arching tropical palm fronds
      const topX = cx + 1;
      const topY = cy - 19;
      p.poly([[topX, topY], [topX - 11, topY - 4], [topX - 12, topY + 2], [topX - 3, topY + 1]], '#3f8a42');
      p.poly([[topX, topY], [topX + 11, topY - 4], [topX + 12, topY + 2], [topX + 3, topY + 1]], '#2d6e30');
      p.poly([[topX, topY], [topX - 8, topY - 10], [topX - 2, topY - 6]], '#5cb554');
      p.poly([[topX, topY], [topX + 8, topY - 10], [topX + 2, topY - 6]], '#4a9e44');
      p.poly([[topX, topY], [topX - 6, topY + 6], [topX - 1, topY + 2]], '#479440');
      p.poly([[topX, topY], [topX + 6, topY + 6], [topX + 1, topY + 2]], '#357830');
      // Coconuts
      p.px(topX - 1, topY + 2, '#5e3d1e');
      p.px(topX + 1, topY + 2, '#5e3d1e');
      p.outline('#182917');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'obelisco_deserto': {
      const p = new PixelPainter(26, 42);
      const cx = 13;
      const cy = 34;
      // Stepped sandstone pedestal
      p.isoBox(cx, cy + 1, 8, 4, 4, '#e0bf77', '#c79e54', '#9e7939');
      // Tapered sandstone pillar
      p.poly([[cx - 4, cy - 3], [cx - 2, cy - 26], [cx + 2, cy - 26], [cx + 4, cy - 3]], '#e3c37b', '#c9a359');
      p.line(cx + 1, cy - 3, cx + 1, cy - 26, '#a37e3c');
      // Carved golden hieroglyph dashes
      p.px(cx - 1, cy - 8, '#ffe066');
      p.px(cx - 1, cy - 12, '#2ec4b6');
      p.px(cx - 1, cy - 16, '#ffe066');
      p.px(cx - 1, cy - 20, '#d9532b');
      // Golden pyramidion tip
      p.poly([[cx, cy - 32], [cx - 3, cy - 26], [cx + 3, cy - 26]], '#ffe169');
      p.px(cx, cy - 32, '#fff9cc');
      p.outline('#291d0e');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'esfinge': {
      const p = new PixelPainter(38, 32);
      const cx = 19;
      const cy = 24;
      // Sandstone plinth
      p.isoBox(cx, cy + 1, 14, 7, 3, '#d4af63', '#b89049', '#916d33');
      // Extended lion paws
      p.rect(cx - 12, cy - 2, 10, 4, '#e0be75');
      p.rect(cx - 10, cy + 1, 10, 3, '#c9a257');
      // Seated lion body
      p.ellipse(cx + 4, cy - 5, 8, 5, '#d6b165');
      p.rect(cx - 4, cy - 8, 12, 6, '#e0be75');
      // Pharaoh head & striped golden nemes headdress
      p.rect(cx - 9, cy - 16, 8, 9, '#d9a43d');
      p.rect(cx - 8, cy - 14, 6, 2, '#2a5a9c'); // lapis stripes
      p.rect(cx - 8, cy - 10, 6, 1, '#2a5a9c');
      p.rect(cx - 7, cy - 14, 4, 5, '#c7974a'); // face
      p.px(cx - 7, cy - 13, '#1f160d');
      p.px(cx - 5, cy - 13, '#1f160d');
      p.px(cx - 5, cy - 16, '#ffe066'); // uraeus cobra
      p.outline('#2b1e0e');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'estalagem': {
      const p = new PixelPainter(44, 42);
      const cx = 22;
      const cy = 32;
      p.isoBox(cx, cy + 1, 14, 7, 13, '#d9c6a3', '#c4aa82', '#998260', '#5e4228');
      p.isoGable(cx, cy - 12, 15, 7.5, 11, '#9e4733', '#732f20', '#c45b40', '#542016', '#e0a94a');
      // Timber framing & warm upstairs windows
      p.rect(cx - 10, cy - 9, 2, 10, '#5e4228');
      p.rect(cx + 8, cy - 9, 2, 10, '#5e4228');
      p.rect(cx - 3, cy - 5, 6, 7, '#4d321b');
      p.rect(cx - 2, cy - 4, 4, 5, '#ffd06b'); // warm lit inn doorway
      p.rect(cx - 9, cy - 6, 4, 3, '#ffe082');
      p.rect(cx + 5, cy - 6, 4, 3, '#ffe082');
      // Hanging lantern sign
      p.line(cx - 12, cy - 5, cx - 15, cy - 5, '#3b2817');
      p.rect(cx - 16, cy - 4, 3, 4, '#ffce54');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'loja_reliquias': {
      const p = new PixelPainter(40, 38);
      const cx = 20;
      const cy = 28;
      p.isoBox(cx, cy + 1, 13, 6.5, 10, '#d8c9ab', '#bfae8c', '#8c7d61', '#3f6e7c');
      p.isoGable(cx, cy - 9, 14, 7, 10, '#297a8c', '#1c5766', '#3ea1b5', '#133d47', '#f0cf65');
      // Glowing cyan relic crystal & fishing rod outside
      p.rect(cx - 3, cy - 5, 6, 6, '#1f4552');
      p.px(cx, cy - 3, '#7af0ff');
      p.px(cx - 1, cy - 2, '#d4fbff');
      p.line(cx + 9, cy + 2, cx + 13, cy - 12, '#7d4d25'); // fishing rod
      p.line(cx + 13, cy - 12, cx + 13, cy - 4, '#dce8ed'); // line
      p.px(cx + 13, cy - 3, '#ff6e54'); // bobber
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'pedra_grande': {
      const p = new PixelPainter(34, 28);
      const cx = 17;
      const cy = 20;
      // Wide jagged mossy boulder
      p.ellipse(cx, cy - 3, 12, 7, '#676c70');
      p.ellipse(cx - 2, cy - 6, 9, 6, '#878e94');
      p.ellipse(cx - 3, cy - 8, 5, 3, '#a8b0b6');
      // Chiseled dark right facet & shadow cracks
      p.poly([[cx + 3, cy - 7], [cx + 11, cy - 2], [cx + 8, cy + 3], [cx + 1, cy + 2]], '#52575b');
      p.line(cx - 4, cy - 2, cx + 1, cy + 1, '#3b3f42');
      // Moss tufts
      p.rect(cx - 9, cy + 1, 3, 2, '#4d7c3f');
      p.rect(cx + 4, cy + 2, 3, 1, '#5d914b');
      p.px(cx - 7, cy - 9, '#6ba158');
      p.outline('#202224');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'buraco': {
      const p = new PixelPainter(36, 26);
      const cx = 18;
      const cy = 15;
      // Raised dirt/rock rim
      p.ellipse(cx, cy + 1, 14, 7.5, '#7a6349');
      p.ellipse(cx, cy, 12.5, 6.2, '#574432');
      // Deep stepped crater interior
      p.ellipse(cx, cy + 1, 10, 4.8, '#2b2017');
      p.ellipse(cx, cy + 2, 7, 3.2, '#120c08');
      // Loose pebbles on rim
      p.rect(cx - 12, cy - 2, 2, 1, '#9e978b');
      p.rect(cx + 9, cy + 3, 2, 1, '#8c857a');
      p.px(cx - 5, cy - 5, '#ab9679');
      p.px(cx + 6, cy - 4, '#ab9679');
      p.outline('#1e1610');
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'criadouro_caca': {
      const p = new PixelPainter(42, 36);
      const cx = 21;
      const cy = 26;
      // Fenced grassy pen
      p.isoBox(cx, cy + 1, 14, 7, 2, '#5c9142', '#477333', '#365726');
      // Wooden barn shed
      p.isoBox(cx - 3, cy - 2, 8, 4, 9, '#9e683a', '#7d4f28', '#5e391b');
      p.isoGable(cx - 3, cy - 11, 9, 4.5, 7, '#6e4926', '#4d3218', '#8a5d32', '#382410', '#d4b47c');
      // Fence posts
      p.rect(cx + 6, cy - 3, 2, 5, '#6e4a28');
      p.rect(cx + 11, cy - 1, 2, 5, '#6e4a28');
      p.line(cx + 6, cy - 1, cx + 12, cy + 1, '#946539');
      // Tiny white rabbit inside
      p.rect(cx + 3, cy - 1, 3, 2, '#f5efe6');
      p.px(cx + 4, cy - 2, '#f5efe6');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'viveiro_peixes': {
      const p = new PixelPainter(42, 34);
      const cx = 21;
      const cy = 24;
      // Stone rimmed hatchery pool
      p.isoBox(cx, cy + 1, 14, 7, 3, '#7e8782', '#616964', '#474d49');
      p.ellipse(cx, cy - 1, 11, 5.2, '#2d8da6');
      p.ellipse(cx - 1, cy - 1, 8, 3.6, '#4cb8cc');
      // Tiny shimmering fish
      p.rect(cx - 4, cy - 2, 3, 1, '#ff9f43');
      p.rect(cx + 2, cy, 3, 1, '#ffd066');
      // Small wooden dock hut
      p.isoBox(cx - 7, cy - 4, 5, 2.5, 6, '#a37142', '#7d532d', '#5c3b1e');
      p.isoGable(cx - 7, cy - 10, 6, 3, 5, '#2b6f85', '#1d4d5e', '#3c8fa8', '#143642', '#d4b47c');
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    case 'treino_forca':
    case 'treino_constituicao':
    case 'treino_destreza':
    case 'treino_inteligencia':
    case 'treino_carisma':
    case 'treino_sabedoria': {
      const cfg: Record<string, { roof: string; dark: string; lit: string; accent: string }> = {
        treino_forca: { roof: '#b53f32', dark: '#7d261d', lit: '#d95b4c', accent: '#ff9c6e' },
        treino_constituicao: { roof: '#9c6633', dark: '#6b431f', lit: '#c48349', accent: '#f2c179' },
        treino_destreza: { roof: '#3e8747', dark: '#295c2f', lit: '#59b063', accent: '#a8f0a3' },
        treino_inteligencia: { roof: '#2e62a8', dark: '#1e4273', lit: '#4a85d4', accent: '#8cc9ff' },
        treino_carisma: { roof: '#b87a28', dark: '#805218', lit: '#e09d42', accent: '#ffe082' },
        treino_sabedoria: { roof: '#5e4c94', dark: '#3e3166', lit: '#8069bf', accent: '#cbb8ff' },
      };
      const c = cfg[defId];
      const p = new PixelPainter(38, 38);
      const cx = 19;
      const cy = 28;
      p.isoBox(cx, cy + 1, 12, 6, 9, '#d6ccb5', '#b5aa93', '#8c826e', c.dark);
      p.isoGable(cx, cy - 8, 13, 6.5, 9, c.roof, c.dark, c.lit, c.dark, c.accent);
      // Attribute emblem banner
      p.rect(cx - 3, cy - 6, 6, 7, '#261a10');
      p.rect(cx - 2, cy - 5, 4, 5, c.accent);
      p.px(cx, cy - 3, '#fffdf2');
      // Small banner pole
      p.line(cx + 9, cy - 1, cx + 9, cy - 16, '#5e4228');
      p.rect(cx + 10, cy - 16, 4, 4, c.lit);
      p.outline();
      sp = p.toSprite(cx, cy);
      break;
    }

    default: {
      const p = new PixelPainter(24, 24);
      p.isoBox(12, 16, 8, 4, 8, '#c4b89c', '#9c8f76', '#736854');
      p.outline();
      sp = p.toSprite(12, 16);
    }
  }

  // Universal merge-tier evolution visual upgrade for all buildings (tier >= 2)
  if (tier >= 2) {
    const padX = 6;
    const padTop = 8;
    const padBottom = 4;
    const nw = sp.w + padX * 2;
    const nh = sp.h + padTop + padBottom;
    const c = document.createElement('canvas');
    c.width = nw;
    c.height = nh;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const rimColor = tier === 2 ? '#8ed0f0' : tier === 3 ? '#f4c150' : '#df8cff';
    const gemColor = tier === 2 ? '#e6f8ff' : tier === 3 ? '#fff6b8' : '#ffe3ff';
    const baseDark = tier === 2 ? '#2c4857' : tier === 3 ? '#594218' : '#4a2359';

    // Subtle reinforced pedestal aura under building footprint
    const ax = sp.anchorX + padX;
    const ay = sp.anchorY + padTop;
    ctx.save();
    ctx.globalAlpha = tier === 2 ? 0.35 : tier === 3 ? 0.45 : 0.55;
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.ellipse(ax, ay + 1, Math.max(12, Math.floor(sp.w * 0.42)), Math.max(5, Math.floor(sp.h * 0.17)), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw original handcrafted sprite
    ctx.drawImage(sp.canvas, padX, padTop);

    // Side upgrade banner poles (distinct silhouette at tier >= 2)
    const bannerH = tier >= 4 ? 13 : tier === 3 ? 11 : 9;
    ctx.fillStyle = '#241a10';
    ctx.fillRect(padX + 1, ay - bannerH - 2, 2, bannerH + 2);
    ctx.fillRect(nw - padX - 3, ay - bannerH - 2, 2, bannerH + 2);
    ctx.fillStyle = rimColor;
    ctx.fillRect(padX + 3, ay - bannerH - 1, 4, 4);
    ctx.fillRect(nw - padX - 7, ay - bannerH - 1, 4, 4);
    ctx.fillStyle = gemColor;
    ctx.fillRect(padX + 4, ay - bannerH, 2, 2);
    ctx.fillRect(nw - padX - 6, ay - bannerH, 2, 2);

    // Tier crown pips centered near top of roof
    const stars = tier - 1;
    const totalW = stars * 5 - 1;
    const sx0 = Math.round(ax - totalW / 2);
    const sy0 = Math.max(1, padTop - 5);
    for (let i = 0; i < stars; i++) {
      ctx.fillStyle = baseDark;
      ctx.fillRect(sx0 + i * 5 - 1, sy0 - 1, 5, 5);
      ctx.fillStyle = rimColor;
      ctx.fillRect(sx0 + i * 5, sy0, 3, 3);
      ctx.fillStyle = gemColor;
      ctx.fillRect(sx0 + i * 5 + 1, sy0 + 1, 1, 1);
    }

    sp = { canvas: c, w: nw, h: nh, anchorX: ax, anchorY: ay };
  }

  buildingCache.set(cacheKey, sp);
  return sp;
}

// =========================================================================
// UNIQUE PIXEL-ART CLASS + RACE + MOUNT SPRITES (11 bespoke hero classes!)
// =========================================================================
const heroCache = new Map<string, PixelSprite>();

export function getHeroSprite(
  advClass: AdventurerClass,
  race: Race,
  cloakColor: string,
  skinColor: string,
  hairColor: string,
  mountLevel: number
): PixelSprite {
  const key = `${advClass}|${race}|${cloakColor}|${skinColor}|${hairColor}|${mountLevel}`;
  const cached = heroCache.get(key);
  if (cached) return cached;

  const p = new PixelPainter(22, 26);
  const cx = 11;
  let by = 22;

  // Draw pixel Mount underneath if mounted!
  if (mountLevel > 0) {
    const mBody =
      mountLevel === 1 ? '#7d5634' : mountLevel === 2 ? '#59341d' : mountLevel === 3 ? '#dce3eb' : '#d9a848';
    const mDark =
      mountLevel === 1 ? '#573a21' : mountLevel === 2 ? '#3b2112' : mountLevel === 3 ? '#b0bac7' : '#9c7126';
    // Legs
    p.rect(cx - 4, by - 2, 2, 3, mDark);
    p.rect(cx + 2, by - 2, 2, 3, mDark);
    // Body
    p.rect(cx - 5, by - 6, 10, 4, mBody);
    // Neck & head
    p.rect(cx + 3, by - 9, 3, 4, mBody);
    p.rect(cx + 5, by - 9, 2, 2, mBody);
    // Griffin wings on Mount 4!
    if (mountLevel >= 4) {
      p.poly([[cx - 2, by - 6], [cx - 8, by - 12], [cx + 1, by - 9]], '#f2dec0');
      p.rect(cx + 5, by - 9, 2, 1, '#f2c14e'); // golden beak
    } else if (mountLevel === 2) {
      p.rect(cx - 4, by - 6, 8, 2, '#9ca6b0'); // steel barding
    }
    by -= 4;
  }

  // Boots
  p.rect(cx - 2, by - 2, 2, 2, '#3d2817');
  p.rect(cx + 1, by - 2, 2, 2, '#3d2817');

  // Class torso & cloak
  p.rect(cx - 3, by - 9, 6, 7, cloakColor);
  p.rect(cx - 1, by - 9, 2, 7, 'rgba(255,255,255,0.14)'); // subtle center sheen
  // Leather belt
  p.rect(cx - 3, by - 5, 6, 1, '#47301c');
  p.px(cx, by - 5, '#e0b84b');

  // Head
  p.rect(cx - 2, by - 13, 5, 4, skinColor);
  // Eyes
  p.px(cx - 1, by - 11, '#1a1410');
  p.px(cx + 1, by - 11, '#1a1410');

  // Subtle Race traits!
  if (race === 'Elfo') {
    p.px(cx - 3, by - 12, skinColor);
    p.px(cx + 3, by - 12, skinColor);
  } else if (race === 'Orc') {
    p.px(cx - 1, by - 10, '#f2ead8');
    p.px(cx + 1, by - 10, '#f2ead8');
  } else if (race === 'Tiefling') {
    p.px(cx - 2, by - 14, '#381e2c');
    p.px(cx + 2, by - 14, '#381e2c');
  } else if (race === 'Anão') {
    p.rect(cx - 2, by - 10, 5, 2, hairColor);
  } else if (race === 'Meio-Fera') {
    p.px(cx - 2, by - 14, hairColor);
    p.px(cx + 2, by - 14, hairColor);
  }

  // Unique Class headgear & signature weapon!
  switch (advClass) {
    case 'Guerreiro':
      // Steel crested helm + broadsword + kite shield
      p.rect(cx - 3, by - 15, 7, 3, '#b8c4cf');
      p.rect(cx, by - 16, 1, 2, '#c9382e'); // red plume
      p.line(cx + 4, by - 6, cx + 6, by - 15, '#e3edf5'); // sword!
      p.rect(cx + 3, by - 7, 3, 1, '#e0b84b');
      p.rect(cx - 5, by - 8, 3, 5, '#8c2d2d'); // shield!
      p.px(cx - 4, by - 6, '#f0c456');
      break;

    case 'Mago':
      // Tall pointed starry wizard hat + glowing crystal staff
      p.rect(cx - 4, by - 14, 9, 1, '#264b8c');
      p.poly([[cx - 3, by - 14], [cx, by - 20], [cx + 3, by - 14]], '#3461a8');
      p.px(cx, by - 16, '#ffe073');
      p.line(cx + 4, by - 2, cx + 4, by - 15, '#6e4522'); // staff
      p.rect(cx + 3, by - 17, 3, 2, '#6fd4ff'); // glowing crystal
      break;

    case 'Bardo':
      // Plumed beret + wooden pixel lute
      p.rect(cx - 3, by - 15, 6, 2, '#9e262e');
      p.px(cx + 3, by - 16, '#f5f0dc'); // white feather
      p.rect(cx - 5, by - 7, 3, 4, '#c78c3e'); // lute body
      p.line(cx - 3, by - 6, cx + 1, by - 10, '#6e4522');
      break;

    case 'Atirador':
      // Feathered ranger hood + curved bow + quiver
      p.rect(cx - 3, by - 15, 7, 3, '#3c6e3b');
      p.px(cx + 3, by - 16, '#f2d98d');
      p.line(cx + 5, by - 11, cx + 5, by - 3, '#7d4f28'); // bow
      p.line(cx + 4, by - 11, cx + 4, by - 3, '#e8e0cf'); // string
      p.rect(cx - 4, by - 10, 2, 4, '#5e3c1e'); // quiver
      break;

    case 'Sacerdote':
      // Radiant miter hood + golden sun-mace
      p.rect(cx - 3, by - 15, 7, 3, '#f2e4b8');
      p.px(cx, by - 15, '#d9a632');
      p.line(cx + 4, by - 4, cx + 4, by - 13, '#d4a33b');
      p.rect(cx + 3, by - 15, 3, 3, '#ffe475'); // glowing mace
      break;

    case 'Ladrão':
      // Shadow cowl + face scarf + twin curved daggers
      p.rect(cx - 3, by - 15, 7, 3, '#3b3545');
      p.rect(cx - 2, by - 10, 5, 1, '#292430'); // scarf
      p.line(cx + 4, by - 6, cx + 6, by - 10, '#cbd6e0');
      p.line(cx - 4, by - 6, cx - 6, by - 10, '#cbd6e0');
      break;

    case 'Caçador':
      // Pelt mantle + headband + long hunting spear
      p.rect(cx - 3, by - 14, 7, 2, '#6e4926');
      p.rect(cx - 4, by - 9, 8, 2, '#c4a87e'); // fur collar
      p.line(cx + 4, by - 1, cx + 5, by - 17, '#5c3c1e'); // spear
      p.px(cx + 5, by - 18, '#dce4eb');
      break;

    case 'Bruxo':
      // Horned purple cowl + skull pact staff
      p.rect(cx - 3, by - 15, 7, 3, '#4c265c');
      p.px(cx - 3, by - 16, '#26142e');
      p.px(cx + 3, by - 16, '#26142e');
      p.line(cx + 4, by - 2, cx + 4, by - 14, '#36233d');
      p.rect(cx + 3, by - 16, 3, 2, '#cc6eff'); // eldritch orb
      break;

    case 'Alquimista':
      // Brass-goggled hat + glowing emerald flask
      p.rect(cx - 3, by - 15, 7, 2, '#5c3c1e');
      p.px(cx - 1, by - 14, '#70e0ff'); // goggles
      p.px(cx + 1, by - 14, '#70e0ff');
      p.rect(cx + 3, by - 8, 3, 3, '#52f09c'); // potion flask
      p.px(cx + 4, by - 9, '#d9f2e6');
      break;

    case 'Mercenário':
      // Bandana + heavy notched greatsword over shoulder!
      p.rect(cx - 3, by - 14, 7, 2, '#7d3428');
      p.line(cx + 2, by - 8, cx + 7, by - 18, '#cbd6e0'); // greatsword
      p.line(cx + 3, by - 8, cx + 8, by - 18, '#9aa6b0');
      break;

    default:
      // Aprendiz (Sem Classe): simple hair, wooden practice stick, satchel
      p.rect(cx - 2, by - 14, 5, 2, hairColor);
      p.line(cx + 3, by - 3, cx + 5, by - 12, '#916337');
      p.rect(cx - 4, by - 6, 2, 3, '#855832');
      break;
  }

  p.outline('#1c140d');
  const sp = p.toSprite(cx, 23);
  heroCache.set(key, sp);
  return sp;
}

// =========================================================================
// BOAT SPRITE (wooden medieval rowboat for sailing heroes!)
// =========================================================================
let boatSpriteCache: PixelSprite | null = null;

export function getBoatSprite(): PixelSprite {
  if (boatSpriteCache) return boatSpriteCache;
  const p = new PixelPainter(28, 16);
  const cx = 14;
  const cy = 9;
  // Subtle foamy water wake ring
  p.ellipse(cx, cy + 2, 12, 4.5, '#8ee0ff');
  p.ellipse(cx, cy + 1, 10, 3.8, '#2d7aa1');
  // Wooden boat hull
  p.poly([[cx - 10, cy - 1], [cx + 10, cy - 1], [cx + 7, cy + 4], [cx - 7, cy + 4]], '#7d4d25');
  p.poly([[cx - 9, cy - 2], [cx + 9, cy - 2], [cx + 6, cy + 1], [cx - 6, cy + 1]], '#b07640');
  // Dark interior & bench seats
  p.poly([[cx - 7, cy - 1], [cx + 7, cy - 1], [cx + 5, cy + 1], [cx - 5, cy + 1]], '#472a12');
  p.rect(cx - 2, cy - 1, 4, 2, '#9e6734');
  // Crimson trim stripe & side oar
  p.line(cx - 8, cy + 2, cx + 8, cy + 2, '#b83b2e');
  p.line(cx + 1, cy, cx + 9, cy + 5, '#d6b27c');
  p.outline('#1d140c');
  boatSpriteCache = p.toSprite(cx, cy);
  return boatSpriteCache;
}

// =========================================================================
// WILDLIFE SPRITES (Coelho, Alce, Peixe — grow with renown!)
// =========================================================================
const animalCache = new Map<string, PixelSprite>();

export function getAnimalSprite(kind: 'coelho' | 'alce' | 'peixe', tier = 1): PixelSprite {
  const clampedTier = Math.max(1, Math.min(4, tier));
  const key = `${kind}_${clampedTier}`;
  const cached = animalCache.get(key);
  if (cached) return cached;

  let sp: PixelSprite;
  if (kind === 'coelho') {
    const p = new PixelPainter(14, 14);
    const cx = 7;
    const cy = 11;
    const body = clampedTier >= 4 ? '#ffe9b0' : clampedTier >= 3 ? '#dce8f5' : '#f2ede4';
    p.ellipse(cx, cy - 2, 3, 2.2, body);
    p.rect(cx + 1, cy - 5, 2, 2, body);
    // Long ears
    p.line(cx + 1, cy - 6, cx + 1, cy - 9, body);
    p.line(cx + 3, cy - 6, cx + 3, cy - 9, body);
    p.px(cx + 2, cy - 4, '#24180d'); // eye
    p.px(cx - 3, cy - 2, '#ffffff'); // tail puff
    p.outline('#261d14');
    sp = p.toSprite(cx, cy);
  } else if (kind === 'alce') {
    const p = new PixelPainter(22, 22);
    const cx = 11;
    const cy = 18;
    const coat = clampedTier >= 4 ? '#c9933a' : clampedTier >= 3 ? '#d9d4c7' : '#7d522f';
    const dark = clampedTier >= 4 ? '#8a6020' : clampedTier >= 3 ? '#9c9689' : '#4f321b';
    // Legs
    p.rect(cx - 4, cy - 4, 2, 5, dark);
    p.rect(cx + 2, cy - 4, 2, 5, dark);
    // Body & neck
    p.ellipse(cx, cy - 7, 6, 3.5, coat);
    p.rect(cx + 3, cy - 11, 3, 5, coat);
    p.rect(cx + 4, cy - 12, 4, 2, coat);
    // Antlers (bigger with renown!)
    p.line(cx + 4, cy - 12, cx + 1, cy - 17, '#e6d8be');
    p.line(cx + 5, cy - 12, cx + 8, cy - 17, '#e6d8be');
    if (clampedTier >= 2) {
      p.line(cx + 2, cy - 15, cx - 1, cy - 16, '#f2e8d5');
      p.line(cx + 7, cy - 15, cx + 9, cy - 16, '#f2e8d5');
    }
    p.px(cx + 6, cy - 11, '#1a120a');
    p.outline('#1e140c');
    sp = p.toSprite(cx, cy);
  } else {
    const p = new PixelPainter(14, 12);
    const cx = 7;
    const cy = 8;
    const scaleCol = clampedTier >= 4 ? '#ffcf4d' : clampedTier >= 3 ? '#6fe3ff' : '#ff8c42';
    p.ellipse(cx, cy - 2, 4, 2.2, scaleCol);
    p.poly([[cx - 4, cy - 2], [cx - 6, cy - 4], [cx - 6, cy]], scaleCol);
    p.px(cx + 2, cy - 3, '#10212b');
    p.outline('#102633');
    sp = p.toSprite(cx, cy);
  }

  animalCache.set(key, sp);
  return sp;
}

// =========================================================================
// UPGRADABLE MONSTER SPRITES (Slime, Lobo, Goblin, Serpente Marinha)
// =========================================================================
const monsterCache = new Map<string, PixelSprite>();

export function getMonsterSprite(
  kind: MonsterKind,
  weaponLevel = 1,
  armorLevel = 1
): PixelSprite {
  const wTier = Math.min(3, Math.max(1, Math.floor(weaponLevel)));
  const aTier = Math.min(3, Math.max(1, Math.floor(armorLevel)));
  weaponLevel = wTier;
  armorLevel = aTier;
  const key = `${kind}|${wTier}|${aTier}`;
  const cached = monsterCache.get(key);
  if (cached) return cached;

  let p = new PixelPainter(28, 28);
  let cx = 14;
  let cy = 22;

  switch (kind) {
    case 'slime': {
      const bodyCol = armorLevel >= 3 ? '#3b8f7a' : armorLevel === 2 ? '#4aa84f' : '#65cc43';
      const hiCol = armorLevel >= 3 ? '#7cf0d3' : armorLevel === 2 ? '#8ae36b' : '#a8ff6e';
      const loCol = armorLevel >= 3 ? '#245e4f' : armorLevel === 2 ? '#2e7532' : '#3a8f28';
      // Gelatinous puddle base & dome
      p.ellipse(cx, cy + 1, 9, 3.5, loCol);
      p.ellipse(cx, cy - 3, 8, 6.5, bodyCol);
      p.ellipse(cx - 1, cy - 6, 5.5, 3.5, hiCol);
      // Shiny specular highlight & bubbles
      p.rect(cx - 4, cy - 8, 2, 2, '#ebffd9');
      p.px(cx + 4, cy - 5, hiCol);
      p.px(cx + 2, cy - 1, loCol);
      // Fierce eyes
      p.rect(cx - 4, cy - 3, 2, 2, '#1d2415');
      p.rect(cx + 2, cy - 3, 2, 2, '#1d2415');
      p.px(cx - 3, cy - 3, weaponLevel >= 2 ? '#ff6640' : '#ffe866');
      p.px(cx + 3, cy - 3, weaponLevel >= 2 ? '#ff6640' : '#ffe866');
      // Armor crown/spikes on upgrades
      if (armorLevel >= 2) {
        p.rect(cx - 2, cy - 11, 4, 2, armorLevel >= 3 ? '#d9b54a' : '#8d99a6');
      }
      if (weaponLevel >= 2) {
        // Acid spikes jutting out!
        p.line(cx - 8, cy - 4, cx - 11, cy - 8, '#c6ff54');
        p.line(cx + 8, cy - 4, cx + 11, cy - 8, '#c6ff54');
      }
      if (weaponLevel >= 3) {
        p.line(cx, cy - 10, cx, cy - 14, '#e2ff75');
      }
      p.outline('#162413');
      break;
    }

    case 'lobo': {
      const fur = armorLevel >= 3 ? '#3b3c4a' : armorLevel === 2 ? '#595d6b' : '#737882';
      const dark = armorLevel >= 3 ? '#22232b' : armorLevel === 2 ? '#393c47' : '#4a4e57';
      const chest = '#c4c7cc';
      // Tail
      p.line(cx - 6, cy - 6, cx - 10, cy - 10, dark);
      p.px(cx - 10, cy - 11, fur);
      // Legs
      p.rect(cx - 5, cy - 3, 2, 4, dark);
      p.rect(cx - 2, cy - 3, 2, 4, fur);
      p.rect(cx + 2, cy - 3, 2, 4, dark);
      p.rect(cx + 5, cy - 3, 2, 4, fur);
      // Body & thick bristled ruff
      p.rect(cx - 6, cy - 8, 12, 6, fur);
      p.rect(cx + 1, cy - 9, 6, 7, chest);
      // Head, pointed ears, snout & amber eyes
      p.rect(cx + 4, cy - 14, 6, 6, fur);
      p.rect(cx + 9, cy - 12, 3, 3, dark); // snout
      p.px(cx + 10, cy - 10, '#f5f0e6'); // fang
      p.poly([[cx + 4, cy - 14], [cx + 5, cy - 18], [cx + 7, cy - 14]], dark);
      p.poly([[cx + 7, cy - 14], [cx + 9, cy - 18], [cx + 10, cy - 14]], fur);
      p.px(cx + 7, cy - 12, weaponLevel >= 2 ? '#ff4a3d' : '#ffbf36');
      // War armor plates & sharpened collar spikes on upgrades!
      if (armorLevel >= 2) {
        p.rect(cx - 4, cy - 8, 7, 3, armorLevel >= 3 ? '#d9a93d' : '#96a1ad');
      }
      if (weaponLevel >= 2) {
        p.rect(cx + 2, cy - 10, 4, 1, weaponLevel >= 3 ? '#ff8559' : '#d5dde6');
        p.px(cx + 3, cy - 11, '#eef3f7');
      }
      p.outline('#18161a');
      break;
    }

    case 'goblin': {
      const skin = '#659e3b';
      const skinLo = '#447026';
      const tunic = armorLevel >= 3 ? '#8c2d26' : armorLevel === 2 ? '#5c6670' : '#6e4b2c';
      // Feet
      p.rect(cx - 3, cy - 2, 2, 3, skinLo);
      p.rect(cx + 1, cy - 2, 2, 3, skinLo);
      // Tunic / armor torso
      p.rect(cx - 4, cy - 9, 8, 7, tunic);
      if (armorLevel >= 2) {
        p.rect(cx - 4, cy - 9, 8, 3, armorLevel >= 3 ? '#d9aa3e' : '#9aa4b0');
      }
      // Hunched head & long pointed goblin ears
      p.rect(cx - 3, cy - 14, 7, 5, skin);
      p.line(cx - 3, cy - 12, cx - 7, cy - 13, skin);
      p.line(cx + 4, cy - 12, cx + 8, cy - 13, skin);
      // Eyes & grimace
      p.px(cx - 1, cy - 12, '#ff6242');
      p.px(cx + 2, cy - 12, '#ff6242');
      p.px(cx, cy - 10, '#f2e8cf');
      // Helmet on armor upgrades
      if (armorLevel >= 2) {
        p.rect(cx - 4, cy - 16, 9, 3, armorLevel >= 3 ? '#3b3740' : '#8d969e');
        if (armorLevel >= 3) p.rect(cx, cy - 18, 2, 2, '#d93d32');
      }
      // Visible Weapon upgrade (club -> iron axe -> flaming warblade)!
      if (weaponLevel === 1) {
        p.line(cx + 5, cy - 4, cx + 8, cy - 12, '#7d4f28');
        p.rect(cx + 7, cy - 13, 3, 4, '#5e391b');
      } else if (weaponLevel === 2) {
        p.line(cx + 5, cy - 4, cx + 8, cy - 14, '#5e3b1e');
        p.rect(cx + 7, cy - 15, 4, 4, '#cbd4de');
      } else {
        p.line(cx + 5, cy - 4, cx + 9, cy - 17, '#ff7733');
        p.line(cx + 6, cy - 4, cx + 10, cy - 17, '#ffe066');
      }
      // Shield on armor >= 2
      if (armorLevel >= 2) {
        p.rect(cx - 7, cy - 9, 4, 6, armorLevel >= 3 ? '#b5382c' : '#6e4b2c');
        p.px(cx - 5, cy - 7, '#f2c95c');
      }
      p.outline('#1a1f14');
      break;
    }

    case 'serpente': {
      const scales = armorLevel >= 3 ? '#1e5b8c' : armorLevel === 2 ? '#217c8a' : '#2c999c';
      const hi = armorLevel >= 3 ? '#6bc2ff' : armorLevel === 2 ? '#61e3d8' : '#7ef2da';
      const crest = weaponLevel >= 3 ? '#ff6d3d' : weaponLevel === 2 ? '#ffd257' : '#e05348';
      // Foamy splash base on water
      p.ellipse(cx, cy + 1, 10, 4, '#8de4ff');
      p.ellipse(cx, cy + 1, 7, 2.5, '#2b779e');
      // Coiled sinuous sea-serpent body
      p.poly([
        [cx - 6, cy + 1],
        [cx - 7, cy - 6],
        [cx - 2, cy - 11],
        [cx + 3, cy - 17],
        [cx + 7, cy - 14],
        [cx + 2, cy - 8],
        [cx - 2, cy - 4],
        [cx - 1, cy + 1],
      ], scales, hi);
      // Lower tail coil arching out of water
      p.poly([[cx + 3, cy + 1], [cx + 8, cy - 5], [cx + 11, cy + 1]], scales, hi);
      // Dorsal crest fins
      p.rect(cx - 5, cy - 11, 2, 4, crest);
      p.rect(cx, cy - 18, 2, 4, crest);
      p.rect(cx + 3, cy - 20, 2, 3, crest);
      // Horned dragon-serpent head & glowing yellow eye
      p.rect(cx + 2, cy - 18, 7, 5, scales);
      p.px(cx + 6, cy - 16, '#ffe459');
      p.rect(cx + 8, cy - 16, 2, 2, '#f5f0dc'); // fang
      if (armorLevel >= 3) {
        p.rect(cx + 1, cy - 14, 5, 2, '#e3b84b');
      }
      p.outline('#112029');
      break;
    }

    case 'necromante': {
      const robe = armorLevel >= 3 ? '#1f162b' : armorLevel === 2 ? '#2c1f40' : '#312c3d';
      const trim = armorLevel >= 3 ? '#d4a644' : armorLevel === 2 ? '#8f52d6' : '#5f4b78';
      const glow = weaponLevel >= 3 ? '#5cffad' : weaponLevel === 2 ? '#c27dff' : '#7ef0b7';
      // Spectral mist pool beneath hem
      p.ellipse(cx, cy + 1, 7, 2.5, '#3b2452');
      // Tattered dark cloak & hem
      p.poly([
        [cx - 5, cy + 1],
        [cx - 6, cy - 5],
        [cx - 4, cy - 11],
        [cx + 4, cy - 11],
        [cx + 6, cy - 5],
        [cx + 5, cy + 1],
      ], robe);
      p.rect(cx - 1, cy - 10, 2, 10, trim);
      p.rect(cx - 4, cy, 2, 2, robe);
      p.rect(cx + 2, cy, 2, 2, robe);
      // Skeletal / armored pauldrons
      if (armorLevel >= 2) {
        p.rect(cx - 7, cy - 12, 4, 3, armorLevel >= 3 ? '#d9b54a' : '#cfc9bc');
        p.rect(cx + 3, cy - 12, 4, 3, armorLevel >= 3 ? '#d9b54a' : '#cfc9bc');
      }
      // Deep shadow hood & glowing eyes
      p.poly([
        [cx - 5, cy - 11],
        [cx - 4, cy - 18],
        [cx, cy - 20],
        [cx + 4, cy - 18],
        [cx + 5, cy - 11],
      ], robe, trim);
      p.rect(cx - 3, cy - 16, 6, 4, '#0f0c14');
      p.px(cx - 2, cy - 14, glow);
      p.px(cx + 1, cy - 14, glow);
      // Floating soul wisp beside shoulder
      p.rect(cx - 9, cy - 15, 2, 2, glow);
      p.px(cx - 9, cy - 16, '#e8fff4');
      // Bone staff & pulsing soul orb
      p.line(cx + 6, cy + 1, cx + 8, cy - 16, '#d9d2c3');
      p.rect(cx + 6, cy - 19, 4, 4, trim);
      p.rect(cx + 7, cy - 18, 2, 2, glow);
      if (weaponLevel >= 2) {
        p.px(cx + 6, cy - 20, '#ffffff');
        p.px(cx + 10, cy - 18, glow);
      }
      if (weaponLevel >= 3) {
        p.rect(cx + 6, cy - 21, 1, 2, glow);
        p.px(cx + 10, cy - 15, glow);
        p.px(cx - 10, cy - 12, '#c27dff');
      }
      p.outline('#120c1a');
      break;
    }

    case 'dragao': {
      p = new PixelPainter(36, 34);
      cx = 18;
      cy = 27;
      const scale = armorLevel >= 3 ? '#6b1c1f' : armorLevel === 2 ? '#9c2520' : '#c73428';
      const scaleLo = armorLevel >= 3 ? '#3b1116' : armorLevel === 2 ? '#611615' : '#821c16';
      const belly = armorLevel >= 3 ? '#e8bd4c' : '#d69745';
      const wingMem = armorLevel >= 3 ? '#8c342e' : '#a84735';
      const wingBone = armorLevel >= 3 ? '#291e26' : '#4a1b16';
      const horn = '#f2e8cf';
      // Swept-back left & right bat wings
      p.poly([
        [cx - 3, cy - 12],
        [cx - 13, cy - 23],
        [cx - 15, cy - 14],
        [cx - 11, cy - 15],
        [cx - 8, cy - 9],
      ], wingMem, wingBone);
      p.line(cx - 3, cy - 12, cx - 13, cy - 23, wingBone);
      p.poly([
        [cx + 1, cy - 13],
        [cx - 3, cy - 24],
        [cx + 6, cy - 21],
        [cx + 5, cy - 14],
      ], wingMem, wingBone);
      p.line(cx + 1, cy - 13, cx - 3, cy - 24, wingBone);
      // Curving spiked tail
      p.poly([
        [cx - 5, cy - 5],
        [cx - 12, cy - 3],
        [cx - 15, cy - 8],
        [cx - 13, cy - 9],
        [cx - 10, cy - 5],
        [cx - 4, cy - 7],
      ], scaleLo);
      p.rect(cx - 16, cy - 10, 2, 2, horn);
      // Sturdy legs & claws
      p.rect(cx - 6, cy - 4, 4, 5, scaleLo);
      p.rect(cx + 1, cy - 4, 4, 5, scale);
      p.rect(cx - 6, cy + 1, 5, 1, horn);
      p.rect(cx + 1, cy + 1, 5, 1, horn);
      // Broad muscular torso & armored belly plates
      p.ellipse(cx - 1, cy - 8, 7.5, 5.5, scale);
      p.rect(cx - 1, cy - 10, 6, 6, belly);
      p.px(cx, cy - 8, scaleLo);
      p.px(cx + 2, cy - 6, scaleLo);
      // Sinuous neck, horned skull & jaw
      p.poly([
        [cx + 2, cy - 10],
        [cx + 6, cy - 17],
        [cx + 10, cy - 16],
        [cx + 6, cy - 9],
      ], scale, belly);
      p.rect(cx + 5, cy - 19, 8, 5, scale);
      p.rect(cx + 11, cy - 17, 4, 3, scaleLo); // snout
      p.px(cx + 13, cy - 14, '#f5f0dc'); // fang
      // Crown horns & glowing amber eye
      p.line(cx + 5, cy - 19, cx + 2, cy - 23, horn);
      p.line(cx + 8, cy - 19, cx + 7, cy - 23, horn);
      p.px(cx + 9, cy - 18, weaponLevel >= 2 ? '#ffef6b' : '#ffb830');
      // Dorsal crest spikes
      p.px(cx - 4, cy - 14, horn);
      p.px(cx - 1, cy - 14, horn);
      // Fire ember breath (bigger on weapon upgrades!)
      if (weaponLevel >= 2) {
        p.rect(cx + 14, cy - 16, 2, 2, '#ff6e2b');
        p.px(cx + 15, cy - 16, '#ffe459');
      }
      if (weaponLevel >= 3) {
        p.rect(cx + 15, cy - 18, 2, 3, '#ff4d24');
        p.px(cx + 16, cy - 17, '#fff280');
      }
      if (armorLevel >= 3) {
        p.rect(cx - 4, cy - 11, 5, 2, '#e8bd4c');
      }
      p.outline('#1c0d0c');
      break;
    }

    case 'esqueleto': {
      const bone = '#e6dfd1';
      const boneShade = '#b8ad99';
      const blade = weaponLevel >= 3 ? '#ff9d47' : weaponLevel === 2 ? '#e3ecf5' : '#9ca5ad';
      const armor = armorLevel >= 3 ? '#d9a93d' : armorLevel === 2 ? '#87939e' : '#5e4b3c';
      // Bony legs
      p.rect(cx - 3, cy - 4, 2, 5, boneShade);
      p.rect(cx + 1, cy - 4, 2, 5, bone);
      // Spine & ribcage
      p.rect(cx - 3, cy - 10, 6, 6, armorLevel >= 2 ? armor : '#2b2623');
      if (armorLevel === 1) {
        p.line(cx - 3, cy - 9, cx + 2, cy - 9, bone);
        p.line(cx - 3, cy - 7, cx + 2, cy - 7, bone);
        p.line(cx, cy - 10, cx, cy - 4, boneShade);
      } else {
        p.px(cx, cy - 8, armorLevel >= 3 ? '#ffe07d' : '#c7d2db');
      }
      // Skull & glowing eye sockets
      p.rect(cx - 3, cy - 16, 6, 6, bone);
      p.rect(cx - 2, cy - 12, 4, 2, boneShade); // jaw
      p.px(cx - 2, cy - 14, '#1b1614');
      p.px(cx + 1, cy - 14, '#1b1614');
      p.px(cx - 2, cy - 14, weaponLevel >= 2 ? '#ff5c45' : '#8ef5e3');
      p.px(cx + 1, cy - 14, weaponLevel >= 2 ? '#ff5c45' : '#8ef5e3');
      // Helmet crest on armor upgrades
      if (armorLevel >= 2) {
        p.rect(cx - 4, cy - 18, 8, 2, armor);
        if (armorLevel >= 3) p.rect(cx - 1, cy - 20, 2, 2, '#f7d86c');
      }
      // Round shield (left)
      p.ellipse(cx - 6, cy - 8, 3, 4, armor);
      p.px(cx - 6, cy - 8, bone);
      // Sword (right)
      p.line(cx + 4, cy - 7, cx + 9, cy - 15, blade);
      p.rect(cx + 4, cy - 8, 3, 1, '#5e4328');
      p.outline('#1a1614');
      break;
    }

    case 'orc': {
      p = new PixelPainter(30, 29);
      cx = 15;
      cy = 23;
      const skin = '#4f7d33';
      const skinHi = '#6ba145';
      const skinLo = '#345421';
      const armor = armorLevel >= 3 ? '#a63129' : armorLevel === 2 ? '#788491' : '#5e4229';
      const trim = armorLevel >= 3 ? '#e8bd4c' : '#a8b3bd';
      const axeCol = weaponLevel >= 3 ? '#ff7a38' : weaponLevel === 2 ? '#d9e6f2' : '#8c969e';
      // Heavy boots
      p.rect(cx - 5, cy - 3, 4, 4, '#36261a');
      p.rect(cx + 1, cy - 3, 4, 4, '#36261a');
      // Broad Orc torso & pauldrons
      p.rect(cx - 6, cy - 12, 12, 9, armor);
      p.rect(cx - 5, cy - 11, 10, 2, trim);
      p.rect(cx - 8, cy - 13, 4, 5, skinLo);
      p.rect(cx + 4, cy - 13, 4, 5, skin);
      if (armorLevel >= 2) {
        p.rect(cx - 8, cy - 14, 4, 3, trim);
        p.rect(cx + 4, cy - 14, 4, 3, trim);
      }
      // Muscular Orc head, brow & tusks
      p.rect(cx - 4, cy - 18, 8, 6, skin);
      p.rect(cx - 3, cy - 19, 6, 2, skinHi);
      p.rect(cx - 3, cy - 14, 6, 2, skinLo); // heavy jaw
      p.px(cx - 2, cy - 14, '#f2ebd9'); // left tusk
      p.px(cx + 2, cy - 14, '#f2ebd9'); // right tusk
      p.px(cx - 2, cy - 16, '#ff4d36'); // fierce eyes
      p.px(cx + 1, cy - 16, '#ff4d36');
      // War helmet horn on armor 3
      if (armorLevel >= 3) {
        p.rect(cx - 5, cy - 20, 10, 2, '#472a1d');
        p.px(cx - 5, cy - 22, '#f2ebd9');
        p.px(cx + 4, cy - 22, '#f2ebd9');
      }
      // Giant battle axe / cleaver
      p.line(cx + 7, cy - 2, cx + 11, cy - 18, '#54351d');
      p.rect(cx + 9, cy - 20, 5, 7, axeCol);
      p.rect(cx + 12, cy - 19, 2, 5, weaponLevel >= 3 ? '#ffe066' : '#f0f5fa');
      p.outline('#141a12');
      break;
    }

    case 'golem': {
      p = new PixelPainter(32, 30);
      cx = 16;
      cy = 24;
      const stone = armorLevel >= 3 ? '#5f6878' : armorLevel === 2 ? '#787e85' : '#80796e';
      const stoneHi = armorLevel >= 3 ? '#8c99b0' : armorLevel === 2 ? '#a5acb5' : '#a8a092';
      const stoneLo = '#47433d';
      const rune = weaponLevel >= 3 ? '#ff6242' : weaponLevel === 2 ? '#c46bff' : '#ffb838';
      // Thick stone pillar legs
      p.rect(cx - 7, cy - 5, 5, 6, stoneLo);
      p.rect(cx + 2, cy - 5, 5, 6, stone);
      // Huge boulder torso
      p.ellipse(cx, cy - 11, 9, 7, stone);
      p.ellipse(cx - 2, cy - 14, 6, 4, stoneHi);
      // Moss patches
      p.rect(cx - 8, cy - 16, 4, 2, '#5c943e');
      p.rect(cx + 4, cy - 15, 3, 2, '#4a7a30');
      // Glowing rune core in chest
      p.rect(cx - 2, cy - 12, 4, 4, '#241d29');
      p.rect(cx - 1, cy - 11, 2, 2, rune);
      p.px(cx, cy - 11, '#fff3b8');
      // Massive stone fists
      p.rect(cx - 13, cy - 10, 5, 8, stoneLo);
      p.rect(cx - 12, cy - 9, 3, 2, rune);
      p.rect(cx + 8, cy - 10, 5, 8, stone);
      p.rect(cx + 9, cy - 9, 3, 2, rune);
      // Flat monolith head tucked into shoulders
      p.rect(cx - 4, cy - 20, 8, 5, stoneHi);
      p.rect(cx - 3, cy - 18, 6, 1, '#1e1c1a');
      p.px(cx - 2, cy - 18, rune);
      p.px(cx + 1, cy - 18, rune);
      // Floating crystal crown on armor upgrade
      if (armorLevel >= 2) {
        p.rect(cx - 1, cy - 24, 2, 3, armorLevel >= 3 ? '#ffd954' : rune);
      }
      p.outline('#1c1b18');
      break;
    }

    case 'kraken': {
      p = new PixelPainter(34, 32);
      cx = 17;
      cy = 24;
      const body = armorLevel >= 3 ? '#6b2861' : armorLevel === 2 ? '#296e7a' : '#3a4f7d';
      const hi = armorLevel >= 3 ? '#a84798' : armorLevel === 2 ? '#45a8b8' : '#617eb8';
      const lo = '#1f253d';
      const sucker = '#e3b8d9';
      // Foamy splash ring
      p.ellipse(cx, cy + 1, 13, 3.5, '#7cc9eb');
      p.ellipse(cx, cy + 1, 10, 2, '#d8f4ff');
      // Sweeping coiled tentacles
      p.line(cx - 8, cy - 2, cx - 14, cy - 9, body);
      p.line(cx - 14, cy - 9, cx - 11, cy - 14, hi);
      p.px(cx - 12, cy - 8, sucker);
      p.line(cx + 8, cy - 2, cx + 14, cy - 8, body);
      p.line(cx + 14, cy - 8, cx + 12, cy - 14, hi);
      p.px(cx + 12, cy - 7, sucker);
      p.line(cx - 5, cy - 1, cx - 9, cy - 6, lo);
      p.line(cx + 5, cy - 1, cx + 9, cy - 6, lo);
      // Bulbous mantle head
      p.ellipse(cx, cy - 9, 8, 9, body);
      p.ellipse(cx - 1, cy - 14, 5, 6, hi);
      // Lateral mantle fins
      p.poly([[cx - 6, cy - 14], [cx - 11, cy - 17], [cx - 6, cy - 10]], hi);
      p.poly([[cx + 6, cy - 14], [cx + 11, cy - 17], [cx + 6, cy - 10]], hi);
      // Glowing abyssal eyes
      p.rect(cx - 4, cy - 8, 3, 2, '#1a141f');
      p.rect(cx + 2, cy - 8, 3, 2, '#1a141f');
      p.px(cx - 3, cy - 8, weaponLevel >= 2 ? '#ff5938' : '#ffe459');
      p.px(cx + 3, cy - 8, weaponLevel >= 2 ? '#ff5938' : '#ffe459');
      // Coral spikes / golden crown on upgrades
      if (weaponLevel >= 2) {
        p.line(cx - 14, cy - 11, cx - 16, cy - 15, '#ff8e59');
        p.line(cx + 14, cy - 11, cx + 16, cy - 15, '#ff8e59');
      }
      if (armorLevel >= 2) {
        p.rect(cx - 3, cy - 22, 6, 3, armorLevel >= 3 ? '#f0c446' : '#85e0ed');
      }
      p.outline('#121524');
      break;
    }

    case 'mumia': {
      const wrap = '#e6d8b8';
      const wrapLo = '#b5a27e';
      const gold = '#e8b93a';
      const eye = weaponLevel >= 2 ? '#ff5938' : '#3dffbd';
      // Tattered legs
      p.rect(cx - 3, cy - 4, 2, 5, wrapLo);
      p.rect(cx + 1, cy - 4, 2, 5, wrap);
      // Bandaged torso & dangling linen strips
      p.rect(cx - 4, cy - 12, 8, 8, wrap);
      p.line(cx - 4, cy - 10, cx + 3, cy - 9, wrapLo);
      p.line(cx - 4, cy - 7, cx + 3, cy - 8, wrapLo);
      p.rect(cx - 6, cy - 10, 2, 5, wrapLo); // trailing bandage
      // Golden funerary collar & crown on upgrades
      p.rect(cx - 4, cy - 12, 8, 2, armorLevel >= 2 ? gold : '#2a8580');
      // Wrapped head & glowing eyes
      p.rect(cx - 3, cy - 18, 6, 6, wrap);
      p.line(cx - 3, cy - 16, cx + 2, cy - 16, '#261e16');
      p.px(cx - 2, cy - 16, eye);
      p.px(cx + 1, cy - 16, eye);
      if (armorLevel >= 2) {
        p.rect(cx - 4, cy - 20, 8, 2, gold);
        p.px(cx, cy - 21, '#2ec4b6');
      }
      // Curved khopesh blade
      if (weaponLevel >= 1) {
        p.line(cx + 5, cy - 8, cx + 9, cy - 14, weaponLevel >= 3 ? '#ff8b38' : gold);
        p.px(cx + 8, cy - 15, '#fff4b8');
      }
      p.outline('#1c160e');
      break;
    }

    case 'escorpiao': {
      p = new PixelPainter(30, 28);
      cx = 15;
      cy = 22;
      const shell = armorLevel >= 3 ? '#4d231f' : armorLevel === 2 ? '#8f431d' : '#b86c25';
      const hi = armorLevel >= 3 ? '#9c4338' : armorLevel === 2 ? '#cc6c2b' : '#e09a43';
      const venom = weaponLevel >= 3 ? '#ff42ff' : '#7cff4f';
      // Six chitin legs
      for (const lx of [-5, -1, 3]) {
        p.line(cx + lx, cy - 4, cx + lx - 2, cy + 1, '#4f2c12');
        p.line(cx + lx, cy - 4, cx + lx + 2, cy + 1, '#4f2c12');
      }
      // Segmented scorpion torso
      p.ellipse(cx - 1, cy - 5, 7, 4, shell);
      p.ellipse(cx - 1, cy - 6, 5, 2, hi);
      // Twin massive front pincers
      p.line(cx + 5, cy - 6, cx + 10, cy - 9, hi);
      p.rect(cx + 9, cy - 12, 4, 4, shell);
      p.px(cx + 12, cy - 11, '#1a120d');
      p.line(cx + 3, cy - 3, cx + 9, cy - 4, hi);
      p.rect(cx + 8, cy - 6, 4, 3, shell);
      // Arched segmented tail & glowing venom stinger!
      p.rect(cx - 10, cy - 8, 4, 3, shell);
      p.rect(cx - 11, cy - 13, 3, 5, hi);
      p.rect(cx - 9, cy - 17, 5, 3, shell);
      p.rect(cx - 4, cy - 18, 4, 3, hi);
      p.px(cx, cy - 17, venom);
      p.px(cx + 1, cy - 16, '#ffffff');
      // Glowing eyes
      p.px(cx + 4, cy - 6, '#ffe459');
      p.outline('#1c110a');
      break;
    }

    case 'verme_deserto': {
      p = new PixelPainter(34, 32);
      cx = 17;
      cy = 24;
      const body = armorLevel >= 3 ? '#7d4a30' : armorLevel === 2 ? '#a66e38' : '#c99357';
      const hi = armorLevel >= 3 ? '#ba7a52' : '#e8be80';
      const ring = '#6e4522';
      // Erupted desert sand mound ring
      p.ellipse(cx, cy + 1, 13, 4, '#c79c52');
      p.ellipse(cx, cy + 1, 10, 2.5, '#7a5828');
      // Coiled emerging segmented worm body
      p.ellipse(cx - 4, cy - 2, 7, 5, body);
      p.ellipse(cx - 1, cy - 7, 6.5, 5, hi);
      p.line(cx - 7, cy - 6, cx + 5, cy - 5, ring);
      p.ellipse(cx + 2, cy - 12, 6, 5, body);
      p.line(cx - 3, cy - 11, cx + 8, cy - 10, ring);
      // Huge gaping circular maw facing front-right!
      p.ellipse(cx + 4, cy - 17, 7, 6, hi);
      p.ellipse(cx + 5, cy - 17, 5, 4.5, '#2b0f14');
      p.ellipse(cx + 5, cy - 17, 3, 2.5, '#591620');
      // Ring of jagged ivory teeth
      p.px(cx + 1, cy - 18, '#f5eedc');
      p.px(cx + 3, cy - 21, '#f5eedc');
      p.px(cx + 7, cy - 21, '#f5eedc');
      p.px(cx + 9, cy - 18, '#f5eedc');
      p.px(cx + 7, cy - 13, '#f5eedc');
      p.px(cx + 3, cy - 13, '#f5eedc');
      // Dorsal spikes on upgrades
      if (weaponLevel >= 2) {
        p.px(cx - 5, cy - 13, '#ffe066');
        p.px(cx - 8, cy - 8, '#ffe066');
      }
      p.outline('#24150a');
      break;
    }

    case 'colosso_areia': {
      // 2-TILE CALAMITY BOSS: Colossal Sandstone & Gold Titan!
      p = new PixelPainter(48, 44);
      cx = 24;
      cy = 35;
      const stone = armorLevel >= 3 ? '#c7973c' : '#d6b269';
      const stoneHi = '#f5dc99';
      const stoneLo = '#7a5928';
      const core = weaponLevel >= 3 ? '#ff4d24' : '#ffbf30';
      // Swirling sandstorm vortex base spanning wide across 2 tiles
      p.ellipse(cx, cy + 2, 20, 6, '#b88c42');
      p.ellipse(cx, cy + 1, 16, 4, '#e6c57a');
      p.ellipse(cx, cy, 11, 2.5, '#fff0c4');
      // Monumental sandstone torso & shoulders
      p.poly([[cx - 12, cy - 4], [cx - 15, cy - 24], [cx + 15, cy - 24], [cx + 12, cy - 4]], stone, stoneLo);
      p.rect(cx - 16, cy - 26, 32, 6, stoneHi);
      // Obsidian & gold armor shoulder plates
      p.rect(cx - 18, cy - 28, 10, 7, '#302620');
      p.rect(cx + 8, cy - 28, 10, 7, '#302620');
      p.rect(cx - 17, cy - 27, 8, 2, '#f0c446');
      p.rect(cx + 9, cy - 27, 8, 2, '#f0c446');
      // Glowing molten sun core in chest
      p.ellipse(cx, cy - 15, 5, 5, '#2b1b12');
      p.ellipse(cx, cy - 15, 3.5, 3.5, core);
      p.px(cx - 1, cy - 16, '#fff7bd');
      // Enormous floating stone fists
      p.rect(cx - 22, cy - 14, 8, 11, stone);
      p.rect(cx - 21, cy - 12, 6, 2, '#f0c446');
      p.rect(cx + 14, cy - 14, 8, 11, stone);
      p.rect(cx + 15, cy - 12, 6, 2, '#f0c446');
      // Pharaoh monolith head with golden sun-crown
      p.rect(cx - 6, cy - 34, 12, 9, stoneHi);
      p.rect(cx - 4, cy - 31, 8, 2, '#1f160e');
      p.px(cx - 3, cy - 31, core);
      p.px(cx + 2, cy - 31, core);
      // Solar halo crown spikes
      p.poly([[cx, cy - 43], [cx - 3, cy - 34], [cx + 3, cy - 34]], '#ffe066');
      p.poly([[cx - 9, cy - 38], [cx - 6, cy - 34], [cx - 3, cy - 34]], '#d99e26');
      p.poly([[cx + 9, cy - 38], [cx + 6, cy - 34], [cx + 3, cy - 34]], '#d99e26');
      p.outline('#211509');
      break;
    }

    case 'leviata': {
      // 2-TILE CALAMITY BOSS: Colossal Abyssal Sea Dragon!
      p = new PixelPainter(50, 44);
      cx = 25;
      cy = 34;
      const scale = armorLevel >= 3 ? '#1a5a8a' : '#1b6d82';
      const scaleHi = '#32b8c9';
      const scaleLo = '#0f2d42';
      const glow = weaponLevel >= 3 ? '#ff6eff' : '#6ef7ff';
      // Huge foaming tidal wave splash
      p.ellipse(cx, cy + 2, 22, 6, '#27729e');
      p.ellipse(cx, cy + 1, 18, 4, '#8adcf5');
      p.ellipse(cx - 12, cy - 1, 6, 3, '#e3f9ff');
      p.ellipse(cx + 12, cy - 1, 6, 3, '#e3f9ff');
      // Towering coiled sea-serpent arch
      p.poly([[cx - 19, cy + 0], [cx - 16, cy - 14], [cx - 7, cy - 16], [cx - 9, cy + 0]], scale, scaleLo);
      p.ellipse(cx - 11, cy - 14, 7, 5, scaleHi);
      // Giant central dorsal crest fins
      p.poly([[cx - 16, cy - 17], [cx - 21, cy - 26], [cx - 10, cy - 19]], '#2e9eb8');
      p.poly([[cx - 9, cy - 18], [cx - 11, cy - 29], [cx - 4, cy - 20]], '#5ce1f0');
      // Sinuous neck rising into horned abyssal head
      p.poly([[cx - 2, cy - 2], [cx + 4, cy - 24], [cx + 14, cy - 22], [cx + 9, cy + 0]], scale, scaleLo);
      p.rect(cx + 2, cy - 29, 15, 9, scale);
      p.rect(cx + 14, cy - 27, 8, 5, scaleHi); // armored snout
      p.rect(cx + 15, cy - 22, 6, 2, '#f0f7ff'); // razor fangs
      // Bioluminescent abyssal core spots & eye
      p.px(cx - 12, cy - 13, glow);
      p.px(cx + 1, cy - 14, glow);
      p.px(cx + 5, cy - 8, glow);
      p.rect(cx + 10, cy - 27, 3, 2, '#120e1c');
      p.px(cx + 11, cy - 27, glow);
      // Sweeping storm horns
      p.line(cx + 4, cy - 29, cx - 2, cy - 38, '#c7e9ff');
      p.line(cx + 9, cy - 29, cx + 6, cy - 39, '#c7e9ff');
      p.outline('#0a1524');
      break;
    }

    case 'behemoth': {
      // 2-TILE CALAMITY BOSS: Void Obsidian Titan!
      p = new PixelPainter(50, 46);
      cx = 25;
      cy = 36;
      const body = '#241c33';
      const plate = '#3c2e54';
      const rift = weaponLevel >= 3 ? '#ff4da6' : '#b24bf3';
      const horn = '#f0e2ff';
      // Void ground crack aura
      p.ellipse(cx, cy + 2, 21, 6, '#140c21');
      p.ellipse(cx, cy + 1, 16, 4, '#591b87');
      // Pillar obsidian legs
      p.rect(cx - 13, cy - 7, 8, 10, body);
      p.rect(cx + 5, cy - 7, 8, 10, body);
      p.rect(cx - 12, cy - 4, 2, 6, rift);
      p.rect(cx + 10, cy - 4, 2, 6, rift);
      // Colossal armored chest & shoulder spikes
      p.ellipse(cx, cy - 17, 15, 11, body);
      p.rect(cx - 17, cy - 27, 10, 9, plate);
      p.rect(cx + 7, cy - 27, 10, 9, plate);
      p.poly([[cx - 17, cy - 27], [cx - 23, cy - 35], [cx - 11, cy - 27]], horn);
      p.poly([[cx + 17, cy - 27], [cx + 23, cy - 35], [cx + 11, cy - 27]], horn);
      // Blazing violet rift core inside ribcage
      p.ellipse(cx, cy - 17, 6, 5, '#12081c');
      p.ellipse(cx, cy - 17, 4, 3.5, rift);
      p.px(cx, cy - 17, '#ffffff');
      // Enormous clawed void fists
      p.rect(cx - 23, cy - 13, 8, 11, plate);
      p.rect(cx - 22, cy - 2, 2, 3, horn);
      p.rect(cx - 19, cy - 2, 2, 3, horn);
      p.rect(cx + 15, cy - 13, 8, 11, plate);
      p.rect(cx + 16, cy - 2, 2, 3, horn);
      p.rect(cx + 19, cy - 2, 2, 3, horn);
      // Floating dark halo & horned skull
      p.ellipse(cx, cy - 39, 10, 2.5, rift);
      p.ellipse(cx, cy - 39, 7, 1.5, '#12081c');
      p.rect(cx - 6, cy - 33, 12, 9, plate);
      p.rect(cx - 4, cy - 30, 8, 2, '#0d0614');
      p.px(cx - 3, cy - 30, '#ff85d8');
      p.px(cx + 2, cy - 30, '#ff85d8');
      p.line(cx - 5, cy - 33, cx - 10, cy - 41, horn);
      p.line(cx + 5, cy - 33, cx + 10, cy - 41, horn);
      p.outline('#0c0612');
      break;
    }

    case 'lobo_tundra': {
      p = new PixelPainter(30, 26);
      cx = 15;
      cy = 20;
      const fur = '#e2e8f0';
      const shade = '#94a3b8';
      const frost = '#38bdf8';
      // Legs
      p.rect(cx - 8, cy - 5, 3, 6, shade);
      p.rect(cx - 3, cy - 5, 3, 6, fur);
      p.rect(cx + 3, cy - 5, 3, 6, shade);
      p.rect(cx + 7, cy - 5, 3, 6, fur);
      // Bushy frost-tipped tail
      p.poly([[cx - 10, cy - 10], [cx - 14, cy - 14], [cx - 12, cy - 6]], fur);
      p.px(cx - 13, cy - 13, frost);
      // Sleek body & thick snow mane
      p.ellipse(cx, cy - 9, 9, 5, fur);
      p.ellipse(cx + 4, cy - 12, 6, 5, '#f8fafc');
      p.ellipse(cx + 1, cy - 11, 5, 2, '#cbd5e1');
      // Wolf head & pointed ears
      p.ellipse(cx + 9, cy - 14, 5, 4, '#ffffff');
      p.poly([[cx + 6, cy - 17], [cx + 8, cy - 22], [cx + 10, cy - 17]], fur);
      p.poly([[cx + 10, cy - 17], [cx + 12, cy - 21], [cx + 13, cy - 16]], shade);
      // Snout & icy glowing eye
      p.rect(cx + 12, cy - 14, 3, 2, '#e2e8f0');
      p.px(cx + 14, cy - 14, '#0f172a');
      p.px(cx + 10, cy - 15, frost);
      p.outline('#1e293b');
      break;
    }

    case 'yeti_ancestral': {
      p = new PixelPainter(38, 40);
      cx = 19;
      cy = 33;
      const fur = '#f1f5f9';
      const furShade = '#cbd5e1';
      const skin = '#334155';
      const ice = '#38bdf8';
      // Huge snow-packed feet
      p.rect(cx - 10, cy - 6, 7, 7, furShade);
      p.rect(cx + 3, cy - 6, 7, 7, furShade);
      // Hulking shaggy torso
      p.ellipse(cx, cy - 15, 11, 10, fur);
      p.ellipse(cx - 1, cy - 17, 8, 7, '#ffffff');
      // Massive gorilla-like arms
      p.rect(cx - 15, cy - 22, 6, 17, fur);
      p.rect(cx - 15, cy - 7, 6, 4, skin);
      p.rect(cx + 9, cy - 22, 6, 17, furShade);
      p.rect(cx + 9, cy - 7, 6, 4, skin);
      // Ice shards protruding from shoulders
      p.poly([[cx - 11, cy - 23], [cx - 14, cy - 31], [cx - 6, cy - 24]], ice);
      p.poly([[cx + 11, cy - 23], [cx + 14, cy - 31], [cx + 6, cy - 24]], ice);
      // Fierce horned face
      p.ellipse(cx, cy - 26, 7, 6, fur);
      p.rect(cx - 4, cy - 27, 8, 5, skin);
      p.px(cx - 2, cy - 26, '#7dd3fc');
      p.px(cx + 2, cy - 26, '#7dd3fc');
      p.rect(cx - 3, cy - 23, 6, 1, '#e2e8f0');
      // Curved bull horns
      p.line(cx - 5, cy - 30, cx - 10, cy - 35, '#94a3b8');
      p.line(cx + 5, cy - 30, cx + 10, cy - 35, '#94a3b8');
      p.outline('#0f172a');
      break;
    }

    case 'golem_geada': {
      p = new PixelPainter(40, 42);
      cx = 20;
      cy = 34;
      const ice = '#38bdf8';
      const darkIce = '#0369a1';
      const bright = '#e0f2fe';
      // Pillar frost legs
      p.rect(cx - 9, cy - 8, 6, 9, darkIce);
      p.rect(cx + 3, cy - 8, 6, 9, darkIce);
      // Massive crystalline chest
      p.poly([[cx - 11, cy - 22], [cx + 11, cy - 22], [cx + 9, cy - 8], [cx - 9, cy - 8]], ice);
      p.poly([[cx - 11, cy - 22], [cx, cy - 22], [cx - 2, cy - 8], [cx - 9, cy - 8]], '#7dd3fc');
      // Glowing core rune
      p.poly([[cx, cy - 19], [cx - 3, cy - 15], [cx, cy - 11], [cx + 3, cy - 15]], bright);
      p.px(cx, cy - 15, '#ffffff');
      // Jagged glacier shoulders
      p.poly([[cx - 18, cy - 19], [cx - 14, cy - 31], [cx - 8, cy - 22]], bright);
      p.poly([[cx + 18, cy - 19], [cx + 14, cy - 31], [cx + 8, cy - 22]], '#7dd3fc');
      // Heavy frost fists
      p.rect(cx - 17, cy - 14, 7, 10, darkIce);
      p.rect(cx + 10, cy - 14, 7, 10, darkIce);
      // Angular ice-helm head
      p.poly([[cx - 5, cy - 30], [cx + 5, cy - 30], [cx + 4, cy - 22], [cx - 4, cy - 22]], bright);
      p.rect(cx - 3, cy - 27, 6, 2, '#082f49');
      p.px(cx - 2, cy - 27, '#ffffff');
      p.px(cx + 2, cy - 27, '#ffffff');
      p.outline('#082f49');
      break;
    }

    case 'dragao_glacial': {
      // 2-TILE CALAMITY BOSS: Frost Wyrm of Eternal Winter!
      p = new PixelPainter(54, 48);
      cx = 27;
      cy = 38;
      const body = '#0284c7';
      const light = '#bae6fd';
      const wing = '#38bdf8';
      const core = weaponLevel >= 3 ? '#ffffff' : '#67e8f9';
      // Frost aura beneath wings
      p.ellipse(cx, cy + 2, 22, 6, '#0c4a6e');
      p.ellipse(cx, cy + 1, 16, 4, '#38bdf8');
      // Wide crystalline dragon wings
      p.poly([[cx - 4, cy - 22], [cx - 24, cy - 36], [cx - 21, cy - 14], [cx - 8, cy - 14]], wing);
      p.poly([[cx - 4, cy - 22], [cx - 24, cy - 36], [cx - 16, cy - 22]], light);
      p.poly([[cx + 4, cy - 22], [cx + 24, cy - 36], [cx + 21, cy - 14], [cx + 8, cy - 14]], wing);
      p.poly([[cx + 4, cy - 22], [cx + 24, cy - 36], [cx + 16, cy - 22]], light);
      // Coiled frost wyrm body & clawed legs
      p.rect(cx - 11, cy - 8, 6, 9, body);
      p.rect(cx + 5, cy - 8, 6, 9, body);
      p.ellipse(cx, cy - 16, 11, 10, body);
      p.ellipse(cx, cy - 15, 7, 7, light);
      p.ellipse(cx, cy - 16, 3.5, 3, core);
      // Spiked tail sweeping behind
      p.poly([[cx - 10, cy - 10], [cx - 23, cy - 5], [cx - 19, cy - 12]], light);
      // Long crested dragon neck & horned head
      p.rect(cx - 4, cy - 31, 8, 12, body);
      p.ellipse(cx + 2, cy - 33, 8, 5, light);
      p.poly([[cx - 3, cy - 36], [cx - 10, cy - 44], [cx + 1, cy - 37]], '#e0f2fe');
      p.poly([[cx + 3, cy - 36], [cx + 10, cy - 44], [cx + 6, cy - 36]], '#e0f2fe');
      // Blazing glacier breath & eyes
      p.px(cx + 5, cy - 34, '#082f49');
      p.px(cx + 6, cy - 34, '#ffffff');
      p.poly([[cx + 9, cy - 32], [cx + 16, cy - 30], [cx + 12, cy - 27]], core);
      p.outline('#082f49');
      break;
    }
  }

  const sp = p.toSprite(cx, cy);
  monsterCache.set(key, sp);
  return sp;
}
