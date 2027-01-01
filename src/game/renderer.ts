import {
  BUILDINGS,
  FLOOR_THEME_MAP,
  GATE_THEME_MAP,
  GRID_SIZE,
  MONSTER_DEFS,
  PATH_THEME_MAP,
  SEA_RING_WIDTH,
  TILE_H,
  TILE_W,
  TURTLE_SHELL_GRID_SIZE,
} from './catalog';
import { drawClanEmblemOnCanvas } from './clanEmblems';
import {
  canMoveBuildingTo,
  canMoveVisitorTo,
  canPlaceBuilding,
  canPlaceMonster,
  getBuildingDisplayName,
  getBuildingResourceExtracted,
  getBuildingResourceLimit,
  getClanById,
  getSectorCost,
  hasAdjacentPath,
  isSectorAvailable,
} from './engine';
import {
  getAnimalSprite,
  getBoatSprite,
  getBuildingSprite,
  getHeroSprite,
  getMonsterSprite,
  getTerrainSprite,
  PixelSprite,
} from './pixelSprites';
import {
  BuildingInstance,
  FloorThemeId,
  GameState,
  GiantTurtle,
  GiantTurtleVariant,
  HeldEntity,
  MonsterKind,
  MonsterSpawnConfig,
  MonsterUnit,
  PathThemeId,
  SelectedEntity,
  ToolMode,
  Visitor,
} from './types';

export type MapRotation = 0 | 1 | 2 | 3;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  rotation?: MapRotation;
}

export interface RenderContextOptions {
  tool: ToolMode;
  selectedBuildId: string | null;
  pendingClanId?: string | null;
  selectedMonsterKind: MonsterKind | null;
  selectedFloor?: FloorThemeId;
  selectedPath?: PathThemeId;
  monsterSpawnConfig?: MonsterSpawnConfig;
  selectedEntity: SelectedEntity;
  hoverTile: { x: number; y: number } | null;
  hoverVisitorId: string | null;
  hoverMonsterId: string | null;
  hoverBuildingId: string | null;
  hoverTurtleId?: string | null;
  heldEntity: HeldEntity;
}

const PIXEL_SCALE = 2; // Crisp 2x pixel-art chunky pixels on screen!
const ROT_CENTER = (GRID_SIZE - 1) / 2;

export function rotateGridCoords(
  gx: number,
  gy: number,
  rotation: MapRotation = 0
): { rx: number; ry: number } {
  const dx = gx - ROT_CENTER;
  const dy = gy - ROT_CENTER;
  switch (rotation) {
    case 1:
      return { rx: ROT_CENTER - dy, ry: ROT_CENTER + dx };
    case 2:
      return { rx: ROT_CENTER - dx, ry: ROT_CENTER - dy };
    case 3:
      return { rx: ROT_CENTER + dy, ry: ROT_CENTER - dx };
    default:
      return { rx: gx, ry: gy };
  }
}

export function unrotateGridCoords(
  rx: number,
  ry: number,
  rotation: MapRotation = 0
): { gx: number; gy: number } {
  const dx = rx - ROT_CENTER;
  const dy = ry - ROT_CENTER;
  switch (rotation) {
    case 1:
      return { gx: ROT_CENTER + dy, gy: ROT_CENTER - dx };
    case 2:
      return { gx: ROT_CENTER - dx, gy: ROT_CENTER - dy };
    case 3:
      return { gx: ROT_CENTER - dy, gy: ROT_CENTER + dx };
    default:
      return { gx: rx, gy: ry };
  }
}

export function gridToIso(
  gx: number,
  gy: number,
  rotation: MapRotation = 0
): { sx: number; sy: number } {
  const { rx, ry } = rotateGridCoords(gx, gy, rotation);
  return {
    sx: (rx - ry) * (TILE_W / 2),
    sy: (rx + ry) * (TILE_H / 2),
  };
}

export function isoToGrid(
  sx: number,
  sy: number,
  rotation: MapRotation = 0
): { gx: number; gy: number } {
  const rx = (sx / (TILE_W / 2) + sy / (TILE_H / 2)) / 2;
  const ry = (sy / (TILE_H / 2) - sx / (TILE_W / 2)) / 2;
  return unrotateGridCoords(rx, ry, rotation);
}

export function screenToGrid(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  cam: Camera
): { x: number; y: number } {
  const px = (clientX - rect.left - rect.width / 2) / cam.zoom + cam.x;
  const py = (clientY - rect.top - rect.height / 2) / cam.zoom + cam.y;
  const { gx, gy } = isoToGrid(px, py, cam.rotation || 0);
  return { x: Math.floor(gx + 0.5), y: Math.floor(gy + 0.5) };
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  sp: PixelSprite,
  sx: number,
  sy: number,
  scale = PIXEL_SCALE,
  flipX = false
) {
  const dw = sp.w * scale;
  const dh = sp.h * scale;
  const dx = Math.round(sx - sp.anchorX * scale);
  const dy = Math.round(sy - sp.anchorY * scale);

  if (flipX) {
    ctx.save();
    ctx.translate(Math.round(sx), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(sp.canvas, Math.round(-sp.anchorX * scale), dy, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
  }
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w = TILE_W,
  h = TILE_H
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function isBuracoAtGrid(state: GameState, gx: number, gy: number): boolean {
  const x = Math.round(gx);
  const y = Math.round(gy);
  const t = state.tiles[y]?.[x];
  if (!t?.buildingId) return false;
  const b = state.buildings.find((bb) => bb.id === t.buildingId);
  return b?.defId === 'buraco';
}

/**
 * Draws a pit/chasm tile that seamlessly merges with adjacent `buraco` tiles in rotated isometric space.
 */
function drawConnectedBuracoTile(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  gx: number,
  gy: number,
  sx: number,
  sy: number,
  rot: MapRotation,
  locked: boolean
) {
  const { rx, ry } = rotateGridCoords(gx, gy, rot);
  const nNE = unrotateGridCoords(rx, ry - 1, rot);
  const nSE = unrotateGridCoords(rx + 1, ry, rot);
  const nSW = unrotateGridCoords(rx, ry + 1, rot);
  const nNW = unrotateGridCoords(rx - 1, ry, rot);

  const hasNE = isBuracoAtGrid(state, nNE.gx, nNE.gy);
  const hasSE = isBuracoAtGrid(state, nSE.gx, nSE.gy);
  const hasSW = isBuracoAtGrid(state, nSW.gx, nSW.gy);
  const hasNW = isBuracoAtGrid(state, nNW.gx, nNW.gy);

  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  // Slightly expand vertices past shared edges so adjacent abyss polygons fuse with zero seams!
  const inset = 5;
  const top = { x: sx, y: sy - hh + (hasNE || hasNW ? -1 : inset * 0.55) };
  const right = { x: sx + hw + (hasNE || hasSE ? 1 : -inset), y: sy };
  const bottom = { x: sx, y: sy + hh + (hasSE || hasSW ? 1 : -inset * 0.55) };
  const left = { x: sx - hw + (hasNW || hasSW ? -1 : inset), y: sy };

  const rimColor = locked ? '#524435' : '#7f674c';
  const rimDark = locked ? '#3b3026' : '#5c4734';
  const wallLeft = locked ? '#2b221b' : '#402f21';
  const wallRight = locked ? '#221a14' : '#302318';
  const abyss = locked ? '#110c09' : '#140d09';
  const floorHighlight = locked ? '#19120d' : '#1e150e';

  // Full tile base fill along connected edges so diagonal/T/L junctions never show grass slivers
  ctx.fillStyle = rimDark;
  ctx.beginPath();
  ctx.moveTo(sx, sy - hh + (hasNE || hasNW ? -1 : 0));
  ctx.lineTo(sx + hw + (hasNE || hasSE ? 1 : 0), sy);
  ctx.lineTo(sx, sy + hh + (hasSE || hasSW ? 1 : 0));
  ctx.lineTo(sx - hw + (hasNW || hasSW ? -1 : 0), sy);
  ctx.closePath();
  ctx.fill();

  // Compute inner abyss diamond pulled inward ONLY along exposed edges
  const iN = { x: sx, y: sy - hh + (hasNE || hasNW ? -1 : 5) };
  const iE = { x: sx + hw + (hasNE || hasSE ? 1 : -9), y: sy };
  const iS = { x: sx, y: sy + hh + (hasSE || hasSW ? 1 : -4.5) };
  const iW = { x: sx - hw + (hasNW || hasSW ? -1 : 9), y: sy };

  // Extend shared edge triangles cleanly out to the tile seam so two adjacent pits become one mass
  if (hasNE) {
    ctx.fillStyle = abyss;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - hh - 1);
    ctx.lineTo(sx + hw + 1, sy);
    ctx.closePath();
    ctx.fill();
  }
  if (hasSE) {
    ctx.fillStyle = abyss;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + hw + 1, sy);
    ctx.lineTo(sx, sy + hh + 1);
    ctx.closePath();
    ctx.fill();
  }
  if (hasSW) {
    ctx.fillStyle = abyss;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy + hh + 1);
    ctx.lineTo(sx - hw - 1, sy);
    ctx.closePath();
    ctx.fill();
  }
  if (hasNW) {
    ctx.fillStyle = abyss;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - hw - 1, sy);
    ctx.lineTo(sx, sy - hh - 1);
    ctx.closePath();
    ctx.fill();
  }

  // Deep central abyss polygon
  ctx.fillStyle = abyss;
  ctx.beginPath();
  ctx.moveTo(iN.x, iN.y);
  ctx.lineTo(iE.x, iE.y);
  ctx.lineTo(iS.x, iS.y);
  ctx.lineTo(iW.x, iW.y);
  ctx.closePath();
  ctx.fill();

  // Subtle recessed dark chasm floor sheen
  if ((gx + gy) % 2 === 0) {
    ctx.fillStyle = floorHighlight;
    ctx.fillRect(Math.round(sx - 5), Math.round(sy + 1), 10, 4);
  }

  // Exposed rock lip & stepped inner cliff walls ONLY on edges NOT touching another buraco
  if (!hasNW) {
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.moveTo(sx - hw, sy);
    ctx.lineTo(sx, sy - hh);
    ctx.lineTo(iN.x, iN.y);
    ctx.lineTo(iW.x, iW.y);
    ctx.closePath();
    ctx.fill();
    // Inner shadowed cliff face dropping down into the pit
    ctx.fillStyle = wallLeft;
    ctx.beginPath();
    ctx.moveTo(iW.x, iW.y);
    ctx.lineTo(iN.x, iN.y);
    ctx.lineTo(iN.x, iN.y + 7);
    ctx.lineTo(iW.x + 5, iW.y + 3.5);
    ctx.closePath();
    ctx.fill();
  }
  if (!hasNE) {
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.moveTo(sx, sy - hh);
    ctx.lineTo(sx + hw, sy);
    ctx.lineTo(iE.x, iE.y);
    ctx.lineTo(iN.x, iN.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = wallRight;
    ctx.beginPath();
    ctx.moveTo(iN.x, iN.y);
    ctx.lineTo(iE.x, iE.y);
    ctx.lineTo(iE.x - 5, iE.y + 3.5);
    ctx.lineTo(iN.x, iN.y + 7);
    ctx.closePath();
    ctx.fill();
  }
  if (!hasSW) {
    ctx.fillStyle = rimDark;
    ctx.beginPath();
    ctx.moveTo(sx - hw, sy);
    ctx.lineTo(iW.x, iW.y);
    ctx.lineTo(iS.x, iS.y);
    ctx.lineTo(sx, sy + hh);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9a8468';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(iW.x, iW.y);
    ctx.lineTo(iS.x, iS.y);
    ctx.stroke();
  }
  if (!hasSE) {
    ctx.fillStyle = rimDark;
    ctx.beginPath();
    ctx.moveTo(sx + hw, sy);
    ctx.lineTo(sx, sy + hh);
    ctx.lineTo(iS.x, iS.y);
    ctx.lineTo(iE.x, iE.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8b755b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(iS.x, iS.y);
    ctx.lineTo(iE.x, iE.y);
    ctx.stroke();
  }

  // Subtle pebbles along exposed outer rims for organic rocky look
  const hash = (gx * 31 + gy * 17) & 15;
  ctx.fillStyle = locked ? '#6b5e50' : '#a69884';
  if (!hasNW && hash % 2 === 0) ctx.fillRect(Math.round(left.x + 8), Math.round(top.y + 5), 3, 2);
  if (!hasNE && hash % 3 === 0) ctx.fillRect(Math.round(right.x - 10), Math.round(top.y + 6), 3, 2);
  if (!hasSW && hash % 4 === 1) ctx.fillRect(Math.round(left.x + 10), Math.round(bottom.y - 5), 2, 2);
  if (!hasSE && hash % 5 === 2) ctx.fillRect(Math.round(right.x - 12), Math.round(bottom.y - 5), 3, 2);
}

function drawBuildingAnimatedOverlay(
  ctx: CanvasRenderingContext2D,
  b: BuildingInstance,
  state: GameState,
  t: number,
  rot: MapRotation
) {
  const { sx, sy } = gridToIso(b.x, b.y, rot);
  const def = BUILDINGS[b.defId];
  const frame = Math.floor(t * 7);

  if (b.defId === 'portao_real') {
    const th = GATE_THEME_MAP[b.gateTheme || 'royal'] || GATE_THEME_MAP.royal;
    const style = b.gateStyle || 'castle';
    const flicker = (frame % 2) * 2;
    if (style === 'triumph') {
      // Twin pedestal braziers + glowing crown orb
      ctx.fillStyle = th.torch;
      ctx.fillRect(Math.round(sx - 50), Math.round(sy - 26 - flicker), 6, 6 + flicker);
      ctx.fillRect(Math.round(sx + 44), Math.round(sy - 26 - flicker), 6, 6 + flicker);
      ctx.fillStyle = th.torchCore;
      ctx.fillRect(Math.round(sx - 48), Math.round(sy - 24), 2, 4);
      ctx.fillRect(Math.round(sx + 46), Math.round(sy - 24), 2, 4);
      if (Math.floor(t * 4) % 2 === 0) {
        ctx.fillStyle = th.fxColor;
        ctx.fillRect(Math.round(sx - 2), Math.round(sy - 102), 4, 4);
      }
    } else {
      // Grand flanking archway torches
      const ty = style === 'citadel' ? sy - 16 : sy - 18;
      ctx.fillStyle = th.torch;
      ctx.fillRect(Math.round(sx - 20), Math.round(ty - flicker), 4, 6 + flicker);
      ctx.fillRect(Math.round(sx + 16), Math.round(ty - flicker), 4, 6 + flicker);
      ctx.fillStyle = th.torchCore;
      ctx.fillRect(Math.round(sx - 19), Math.round(ty + 1), 2, 3);
      ctx.fillRect(Math.round(sx + 17), Math.round(ty + 1), 2, 3);
      if (style === 'citadel' && Math.floor(t * 3) % 2 === 0) {
        ctx.fillStyle = th.torchCore;
        ctx.fillRect(Math.round(sx - 2), Math.round(sy - 60), 4, 4);
      }
    }
    if (b.gateTheme === 'mystic' || b.gateTheme === 'glacial') {
      const bob = Math.round(Math.sin(t * 2.8) * 3);
      ctx.fillStyle = th.fxColor;
      ctx.fillRect(Math.round(sx - 34), Math.round(sy - 72 + bob), 3, 3);
      ctx.fillRect(Math.round(sx + 31), Math.round(sy - 72 - bob), 3, 3);
    }
  } else if (b.defId === 'fogueira') {
    // Crackling chunky pixel campfire flame!
    const flicker = (frame % 3) * 2;
    ctx.fillStyle = '#ff6d1f';
    ctx.fillRect(Math.round(sx - 6), Math.round(sy - 12 - flicker * 0.5), 12, 10 + flicker * 0.5);
    ctx.fillRect(Math.round(sx - 4), Math.round(sy - 18 - flicker), 8, 8);
    ctx.fillStyle = '#ffae33';
    ctx.fillRect(Math.round(sx - 4), Math.round(sy - 10), 8, 8);
    ctx.fillStyle = '#fff08a';
    ctx.fillRect(Math.round(sx - 2), Math.round(sy - 8 - (frame % 2) * 2), 4, 6);
  } else if (b.defId === 'biblioteca_magia') {
    // Floating bobbing pixel arcane crystal above spire
    const bob = Math.round(Math.sin(t * 3.5) * 4);
    const cy = Math.round(sy - 82 + bob);
    ctx.fillStyle = '#1c3b73';
    ctx.fillRect(sx - 6, cy - 8, 12, 16);
    ctx.fillStyle = '#4fb3ff';
    ctx.fillRect(sx - 4, cy - 6, 8, 12);
    ctx.fillStyle = '#d6f5ff';
    ctx.fillRect(sx - 2, cy - 4, 4, 4);
  } else if (b.defId === 'templo_solaris') {
    // Pulsing pixel sun rays atop dome
    if (Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = '#fff3ad';
      ctx.fillRect(sx - 2, sy - 60, 4, 4);
      ctx.fillRect(sx - 12, sy - 50, 4, 4);
      ctx.fillRect(sx + 8, sy - 50, 4, 4);
    }
  } else if (b.defId === 'altar_fenix') {
    const f = (frame % 2) * 2;
    ctx.fillStyle = '#ffae33';
    ctx.fillRect(sx - 2, sy - 60 - f, 4, 6);
    ctx.fillStyle = '#fff099';
    ctx.fillRect(sx - 2, sy - 52, 4, 4);
  } else if (b.defId === 'masmorra_lodo') {
    // Bubbling pixel slime drops!
    const bx = Math.round(Math.sin(t * 2.4 + b.x) * 14);
    const by = Math.round(Math.abs(Math.sin(t * 3.8 + b.y)) * 4);
    ctx.fillStyle = '#a8ff66';
    ctx.fillRect(sx + bx - 2, sy + 2 - by, 4, 4);
    ctx.fillStyle = '#d47cff';
    ctx.fillRect(sx - bx - 2, sy + 4 - (frame % 2) * 2, 4, 4);
  } else if (b.defId === 'ferraria') {
    // Subtle forge glow flicker
    if (frame % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 210, 90, 0.55)';
      ctx.fillRect(sx - 14, sy - 8, 6, 4);
    }
  } else if (b.defId === 'taberna') {
    // Warm tavern lantern flicker + gentle chimney smoke puffs
    const pulse = (frame % 3) * 0.1;
    ctx.fillStyle = `rgba(255, 200, 90, ${0.42 + pulse})`;
    ctx.fillRect(sx - 12, sy - 6, 6, 6);
    const puff = Math.floor(t * 2.5 + b.x) % 4;
    ctx.fillStyle = 'rgba(220, 212, 198, 0.45)';
    ctx.fillRect(sx + 10 + (puff % 2) * 2, sy - 50 - puff * 4, 4, 4);
    ctx.fillStyle = 'rgba(205, 198, 185, 0.25)';
    ctx.fillRect(sx + 12 + (puff % 2), sy - 56 - puff * 4, 4, 4);
  } else if (b.defId === 'masmorra_dragao') {
    // Breathing crimson dragon eyes
    if (Math.floor(t * 2.5) % 2 === 0) {
      ctx.fillStyle = '#ffe073';
      ctx.fillRect(sx - 10, sy - 40, 4, 2);
      ctx.fillRect(sx + 6, sy - 40, 4, 2);
    }
  } else if (b.defId === 'masmorra_piramide_areia') {
    // Shimmering golden capstone glint
    if (Math.floor(t * 2.8 + b.x) % 3 === 0) {
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(sx - 2, sy - 64, 4, 4);
      ctx.fillRect(sx - 6, sy - 58, 2, 2);
      ctx.fillRect(sx + 4, sy - 58, 2, 2);
    }
  } else if (b.defId === 'masmorra_piramide_sol') {
    // Flickering grand pyramid braziers + glowing solar apex
    const f = (frame % 2) * 2;
    ctx.fillStyle = '#ff992b';
    ctx.fillRect(sx - 22, sy - 14 - f, 4, 5);
    ctx.fillRect(sx + 18, sy - 14 - f, 4, 5);
    ctx.fillStyle = '#fff299';
    ctx.fillRect(sx - 21, sy - 12, 2, 2);
    ctx.fillRect(sx + 19, sy - 12, 2, 2);
    if (Math.floor(t * 3 + b.y) % 2 === 0) {
      ctx.fillStyle = '#ffef8a';
      ctx.fillRect(sx - 2, sy - 79, 4, 4);
    }
  } else if (b.defId === 'mina_ouro') {
    // Glittering gold ore glint
    if (b.isOpen && Math.floor(t * 3.5 + b.x) % 2 === 0) {
      ctx.fillStyle = '#fff4a3';
      ctx.fillRect(sx + 10, sy - 8, 3, 3);
      ctx.fillRect(sx - 20, sy + 2, 2, 2);
    }
  } else if (b.defId === 'mina_gemas') {
    // Sparkling emerald, ruby and sapphire crystal glints
    if (b.isOpen) {
      const ph = Math.floor(t * 3.5 + b.x + b.y) % 3;
      ctx.fillStyle = ph === 0 ? '#9effee' : ph === 1 ? '#ffb3c4' : '#b8e8ff';
      ctx.fillRect(ph === 0 ? sx - 22 : ph === 1 ? sx + 22 : sx - 1, ph === 2 ? sy - 50 : sy - 30, 3, 3);
    }
  } else if (b.defId === 'canalizador_arcano') {
    // Bobbing glowing essence orb above obelisk
    const bob = Math.round(Math.sin(t * 3.8 + b.x) * 4);
    const cy = Math.round(sy - 72 + bob);
    ctx.fillStyle = b.isOpen ? '#9c5cff' : '#4a435c';
    ctx.fillRect(sx - 5, cy - 5, 10, 10);
    if (b.isOpen) {
      ctx.fillStyle = '#8ef5ff';
      ctx.fillRect(sx - 2, cy - 2, 4, 4);
      ctx.fillStyle = 'rgba(142, 245, 255, 0.5)';
      ctx.fillRect(sx - 1, cy + 8, 2, 16);
    }
  } else if (b.defId === 'ruina_mina_ouro') {
    if (Math.floor(t * 2.4 + b.x) % 2 === 0) {
      ctx.fillStyle = '#ffae3d';
      ctx.fillRect(sx - 4, sy - 10, 2, 2);
      ctx.fillRect(sx + 2, sy - 10, 2, 2);
    }
  } else if (b.defId === 'bosque_caido') {
    const oy = Math.round(Math.sin(t * 2.1 + b.x) * 3);
    ctx.fillStyle = '#a3e65c';
    ctx.fillRect(sx - 10, sy - 22 + oy, 2, 2);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(sx + 8, sy - 26 - oy, 2, 2);
  } else if (b.defId === 'canalizador_corrompido') {
    const bob = Math.round(Math.sin(t * 5.2 + b.x) * 3);
    ctx.fillStyle = Math.floor(t * 4 + b.x) % 2 === 0 ? '#ff4fa3' : '#ffd1e8';
    ctx.fillRect(sx + 2, sy - 58 + bob, 4, 4);
    ctx.fillStyle = 'rgba(255, 79, 163, 0.45)';
    ctx.fillRect(sx - 1, sy - 42, 2, 12);
  } else if (b.defId === 'cemiterio') {
    const deadCount = state.visitors.filter((v) => !v.alive).length;
    if (deadCount > 0) {
      for (let i = 0; i < Math.min(4, deadCount); i++) {
        const ox = Math.round(Math.sin(t * 1.4 + i * 1.7) * 14);
        const oy = Math.round(-18 - Math.cos(t * 2 + i) * 6);
        ctx.fillStyle = '#9ef0ff';
        ctx.fillRect(sx + ox - 2, sy + oy - 2, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx + ox - 1, sy + oy - 1, 2, 2);
      }
    }
  }

  // Crisp pixel floor tag above dungeons (e.g. 2A .. 8A)
  if (def?.category === 'dungeon' && def.floors) {
    const topY =
      b.defId === 'masmorra_dragao'
        ? sy - 88
        : b.defId === 'masmorra_piramide_sol'
        ? sy - 92
        : b.defId === 'masmorra_piramide_areia'
        ? sy - 76
        : b.defId === 'masmorra_lodo'
        ? sy - 62
        : b.defId === 'masmorra_orcs'
        ? sy - 58
        : b.defId === 'masmorra_kobolds'
        ? sy - 58
        : b.defId === 'masmorra_ruinas'
        ? sy - 44
        : sy - 40;
    const rx = Math.round(sx - 11);
    const ry = Math.round(topY);
    ctx.fillStyle = '#1b140e';
    ctx.fillRect(rx, ry, 22, 12);
    ctx.fillStyle = def.accentColor;
    ctx.fillRect(rx, ry, 22, 2);
    ctx.fillRect(rx, ry + 10, 22, 2);
    ctx.fillStyle = '#f8ecd4';
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${def.floors}A`, sx, ry + 8.5);
  }

  // Blinking reminder badge for closed buildings (extra bright if closed by monster event!)
  if (def && !b.isOpen && !def.isSpecial && def.category !== 'decor') {
    const blinkOn = Math.sin(t * (b.closedByEvent ? 8.5 : 5.5) + b.x) > 0;
    const label = b.closedByEvent ? 'REABRIR!' : 'FECHADO';
    const bw = b.closedByEvent ? 52 : 44;
    const bob = blinkOn ? -2 : 0;
    const rx = Math.round(sx - bw / 2);
    const ry = Math.round(sy - 36 + bob);
    ctx.fillStyle = blinkOn ? '#b8251c' : '#5e1714';
    ctx.fillRect(rx, ry, bw, 13);
    ctx.strokeStyle = blinkOn ? '#ffe066' : '#ff6b54';
    ctx.lineWidth = blinkOn ? 2 : 1;
    ctx.strokeRect(rx, ry, bw, 13);
    ctx.fillStyle = blinkOn ? '#fff8d6' : '#ffcdc2';
    ctx.font = '700 7.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, sx, ry + 9);
    // Pulsing warning icon above badge
    if (b.closedByEvent && blinkOn) {
      ctx.fillStyle = '#ffd954';
      ctx.fillRect(Math.round(sx - 5), ry - 11, 10, 10);
      ctx.fillStyle = '#5e100d';
      ctx.font = '900 9px sans-serif';
      ctx.fillText('!', sx, ry - 3);
    }
  }

  // On-map warning badge when finite resource reserve reaches 50% or less
  if (def && def.resourceLimit && def.resourceLimit > 0 && b.isOpen && !b.isConvertedRuins) {
    const limit = getBuildingResourceLimit(def, Math.max(1, Math.min(4, b.mergeTier || 1)));
    if (limit > 0) {
      const extracted = Math.min(limit, getBuildingResourceExtracted(b, def));
      const remaining = Math.max(0, limit - extracted);
      const ratio = remaining / limit;
      if (ratio <= 0.5) {
        const isCrit = ratio <= 0.25;
        const pct = Math.max(0, Math.round(ratio * 100));
        const pulse = Math.sin(t * (isCrit ? 7.5 : 3.8) + b.x) > 0;
        const bob = Math.round(Math.sin(t * (isCrit ? 5.2 : 2.8) + b.y) * 2);
        const topOffset = b.defId === 'canalizador_arcano' ? 92 : b.defId === 'mina_ouro' ? 66 : 62;
        const bw = 42;
        const bh = 16;
        const rx = Math.round(sx - bw / 2);
        const ry = Math.round(sy - topOffset + bob);

        // Dark frame with amber/crimson border
        ctx.fillStyle = isCrit ? (pulse ? '#6e1120' : '#3a0d15') : '#291c09';
        ctx.fillRect(rx, ry, bw, bh);
        ctx.strokeStyle = isCrit ? (pulse ? '#ff7b89' : '#e11d48') : (pulse ? '#fde047' : '#d97706');
        ctx.lineWidth = isCrit && pulse ? 2 : 1;
        ctx.strokeRect(rx, ry, bw, bh);

        // Mini warning dot/triangle icon on left
        ctx.fillStyle = isCrit ? '#ff6b7a' : '#fbbf24';
        ctx.fillRect(rx + 4, ry + 3, 7, 7);
        ctx.fillStyle = '#1b1106';
        ctx.font = '900 7px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('!', rx + 7.5, ry + 9);

        // Percentage label
        ctx.fillStyle = isCrit ? '#ffe4e6' : '#fef3c7';
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${pct}%`, rx + bw - 3, ry + 9.5);

        // Tiny reserve bar at bottom edge
        const barX = rx + 2;
        const barY = ry + bh - 4;
        const barW = bw - 4;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(barX, barY, barW, 2);
        ctx.fillStyle = isCrit ? '#fb7185' : '#f59e0b';
        ctx.fillRect(barX, barY, Math.max(1, Math.round(barW * ratio)), 2);
      }
    }
  }

  // Waving clan banner & animal emblem on conquered dungeons and clan buildings
  if (b.clanId && state.clans && state.clans.length > 0) {
    const clan = getClanById(state, b.clanId);
    if (clan) {
      const isClanBld = !!def?.isClanBuilding;
      const poleX = Math.round(sx + (isClanBld ? 0 : 18));
      const baseTopY =
        b.defId === 'sede_cla'
          ? sy - 68
          : b.defId === 'camara_tesouro_cla'
          ? sy - 80
          : b.defId === 'estandarte_cla'
          ? sy - 74
          : b.defId === 'quartel_cla'
          ? sy - 58
          : b.defId === 'masmorra_dragao'
          ? sy - 76
          : b.defId === 'masmorra_piramide_sol'
          ? sy - 80
          : b.defId === 'masmorra_piramide_areia'
          ? sy - 66
          : sy - 46;
      const wave = Math.round(Math.sin(t * 4.2 + b.x + b.y) * 1.5);
      // Wooden/gold flagpole
      ctx.fillStyle = '#3b2412';
      ctx.fillRect(poleX - 1, baseTopY - 18, 2, 22);
      ctx.fillStyle = '#ffe58a';
      ctx.fillRect(poleX - 2, baseTopY - 20, 4, 2);
      // Pennant banner background in clan color
      const fx = poleX + 1;
      const fy = baseTopY - 17;
      ctx.fillStyle = '#1b1109';
      ctx.fillRect(fx - 1, fy - 1, 20, 15);
      ctx.fillStyle = clan.color;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 18, fy + wave);
      ctx.lineTo(fx + 15, fy + 6 + wave);
      ctx.lineTo(fx + 18, fy + 13 + wave);
      ctx.lineTo(fx, fy + 13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,210,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Animal emblem inside banner
      drawClanEmblemOnCanvas(ctx, clan.emblem, fx + 7.5, fy + 6.5 + wave * 0.4, 9.5, '#fff7e3');
    }
  }
}

function drawVisitor(
  ctx: CanvasRenderingContext2D,
  v: Visitor,
  t: number,
  isSelected: boolean,
  isSameParty: boolean,
  rot: MapRotation
) {
  if (!v.alive || v.state === 'IN_BUILDING' || v.state === 'ON_QUEST') return;
  const { sx, sy } = gridToIso(v.x, v.y, rot);
  const bob =
    v.path.length > 0
      ? Math.round(Math.abs(Math.sin(v.walkPhase)) * 3) * 2
      : 0;

  // Pixel ground shadow
  ctx.fillStyle = 'rgba(18, 22, 12, 0.36)';
  const sw = v.mountLevel > 0 ? 18 : 12;
  ctx.fillRect(Math.round(sx - sw / 2), Math.round(sy - 2), sw, 6);

  // Subtle gold ring for Living Legends!
  if (v.tier === 'Lenda Viva') {
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1, 12, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (isSelected || isSameParty) {
    ctx.strokeStyle = isSelected ? '#ffffff' : '#f4c95d';
    ctx.lineWidth = isSelected ? 2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Unique handcrafted pixel sprite per Class + Race + Mount!
  if (v.inBoat) {
    const floatBob = Math.round(Math.sin(t * 3 + v.x) * 2);
    drawSprite(ctx, getBoatSprite(), sx, sy + floatBob, PIXEL_SCALE, v.facing < 0);
    const riderSp = getHeroSprite(
      v.advClass,
      v.race,
      v.cloakColor,
      v.skinColor,
      v.hairColor,
      0
    );
    drawSprite(ctx, riderSp, sx, sy + floatBob - 6, PIXEL_SCALE, v.facing < 0);
  } else {
    const sprite = getHeroSprite(
      v.advClass,
      v.race,
      v.cloakColor,
      v.skinColor,
      v.hairColor,
      v.mountLevel
    );
    drawSprite(ctx, sprite, sx, sy - bob, PIXEL_SCALE, v.facing < 0);
  }

  // Crisp pixel golden star marker for Favorited heroes!
  if (v.isFavorite) {
    const starX = Math.round(sx + 10);
    const starY = Math.round(sy - bob - (v.mountLevel > 0 ? 44 : 36));
    ctx.fillStyle = '#24180d';
    ctx.fillRect(starX - 4, starY - 1, 8, 3);
    ctx.fillRect(starX - 1, starY - 4, 3, 8);
    ctx.fillStyle = '#ffd94a';
    ctx.fillRect(starX - 3, starY, 6, 1);
    ctx.fillRect(starX, starY - 3, 1, 6);
    ctx.fillStyle = '#fff8c4';
    ctx.fillRect(starX, starY, 1, 1);
  }

  // Floating pixel crown shimmer for Living Legends
  if (v.tier === 'Lenda Viva' && Math.floor(t * 4) % 2 === 0) {
    ctx.fillStyle = '#ffe675';
    ctx.fillRect(Math.round(sx - 4), Math.round(sy - bob - 48), 2, 2);
    ctx.fillRect(Math.round(sx + 2), Math.round(sy - bob - 50), 2, 2);
  }

  // Pixel thought / action icon bubble
  if (v.thoughtIcon && v.thoughtIconTimer > 0) {
    const by = Math.round(sy - bob - (v.mountLevel > 0 ? 58 : 50));
    const bx = Math.round(sx - 7);
    ctx.fillStyle = '#231810';
    ctx.fillRect(bx - 1, by - 1, 16, 14);
    ctx.fillStyle = '#f5e8ca';
    ctx.fillRect(bx, by, 14, 12);
    ctx.fillRect(Math.round(sx - 2), by + 12, 4, 2);
    ctx.font = '700 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph =
      v.thoughtIcon === 'sword'
        ? '⚔'
        : v.thoughtIcon === 'camp'
        ? '🔥'
        : v.thoughtIcon === 'temple'
        ? '✦'
        : v.thoughtIcon === 'shop'
        ? '◈'
        : v.thoughtIcon === 'victory'
        ? '★'
        : v.thoughtIcon === 'crown'
        ? '♛'
        : v.thoughtIcon === 'coin'
        ? '$'
        : '▲';
    ctx.fillStyle =
      v.thoughtIcon === 'camp' ? '#c9531c' : v.thoughtIcon === 'temple' ? '#b88218' : '#261a10';
    ctx.fillText(glyph, sx, by + 6.5);
    ctx.textBaseline = 'alphabetic';
  }
}

function drawMonster(
  ctx: CanvasRenderingContext2D,
  m: MonsterUnit,
  t: number,
  isSelected: boolean,
  rot: MapRotation
) {
  if (m.respawnTimer > 0) return;
  const isWide = (m.footprint || 1) === 2;
  const isCal = !!m.isCalamity;
  const p1 = gridToIso(m.x, m.y, rot);
  const p2 = isWide ? gridToIso(m.x + 1, m.y, rot) : p1;
  const sx = isWide ? (p1.sx + p2.sx) / 2 : p1.sx;
  const sy = isWide ? (p1.sy + p2.sy) / 2 : p1.sy;
  const bob = Math.round(Math.sin(t * (isCal ? 2.6 : 3.8) + m.patrolPhase) * (m.isAquatic ? 2.5 : isCal ? 2 : 1.5));

  // Dual-tile footprint marker for 2-tile Calamity monsters!
  if (isWide) {
    const pulse = 0.55 + Math.sin(t * 5) * 0.25;
    drawDiamond(ctx, p1.sx, p1.sy, TILE_W - 4, TILE_H - 2);
    ctx.fillStyle = `rgba(168, 59, 245, ${isSelected ? 0.35 : 0.16 * pulse})`;
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#ffffff' : isCal ? '#d980ff' : '#ff5242';
    ctx.lineWidth = isSelected ? 2.4 : 1.8;
    ctx.stroke();

    drawDiamond(ctx, p2.sx, p2.sy, TILE_W - 4, TILE_H - 2);
    ctx.fillStyle = `rgba(168, 59, 245, ${isSelected ? 0.35 : 0.16 * pulse})`;
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#ffffff' : m.customTint || (isCal ? '#d980ff' : '#ff5242');
    ctx.lineWidth = isSelected ? 2.4 : 1.8;
    ctx.stroke();
  } else if (m.isEvent || isSelected || m.customTint) {
    const rx = m.kind === 'dragao' ? 24 : 18;
    const ry = m.kind === 'dragao' ? 12 : 9;
    ctx.strokeStyle = isSelected ? '#ffffff' : m.customTint || '#ff5242';
    ctx.lineWidth = isSelected ? 2.4 : 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const sp = getMonsterSprite(m.kind, m.weaponLevel, m.armorLevel);
  // Render multiple tightly clustered sprites when packSize > 1 (capped visually at 6 for clarity/FPS)
  const offsets: Array<[number, number]> =
    m.packSize <= 1 || isCal
      ? [[0, 0]]
      : m.packSize === 2
      ? [
          [-10, -4],
          [10, 4],
        ]
      : m.packSize === 3
      ? [
          [-12, -3],
          [12, -3],
          [0, 6],
        ]
      : m.packSize === 4
      ? [
          [-13, -5],
          [13, -5],
          [-9, 6],
          [9, 6],
        ]
      : m.packSize === 5
      ? [
          [0, -7],
          [-14, -2],
          [14, -2],
          [-10, 7],
          [10, 7],
        ]
      : [
          [-10, -8],
          [10, -8],
          [-16, 1],
          [16, 1],
          [-9, 8],
          [9, 8],
        ];

  const isFlying = !!m.canFly;
  const flyLift = isFlying ? 18 + Math.sin(t * 4.2 + m.x) * 4 : 0;

  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy] = offsets[i];
    if (!m.isAquatic) {
      const sw = isCal ? 46 : m.kind === 'dragao' ? 24 : 16;
      const sh = isCal ? 10 : 5;
      ctx.fillStyle = isFlying
        ? 'rgba(14, 18, 28, 0.24)'
        : isCal
        ? 'rgba(14, 6, 20, 0.45)'
        : 'rgba(18, 12, 12, 0.34)';
      const sScale = isFlying ? 0.78 : 1;
      ctx.fillRect(
        Math.round(sx + ox - (sw * sScale) / 2),
        Math.round(sy + oy - 2),
        Math.round(sw * sScale),
        Math.max(3, Math.round(sh * sScale))
      );
    }
    drawSprite(
      ctx,
      sp,
      sx + ox,
      sy + oy - flyLift - (i % 2 === 0 ? bob : -bob),
      PIXEL_SCALE,
      m.facing < 0
    );
  }

  // Crisp square pixel tag above monster (Calamity / Event / Flying badge + Level)
  const tagY = Math.round(sy - flyLift - (isCal ? 88 : 46));
  const label = isCal
    ? `CALAMIDADE Nv.${m.level}`
    : m.isEvent
    ? `EVENTO Nv.${m.level}`
    : `Nv.${m.level}${m.packSize > 1 ? ` ×${m.packSize}` : ''}`;
  const tagW = Math.max(isCal ? 96 : m.isEvent ? 68 : 42, Math.round(label.length * 5.6 + 10));
  ctx.fillStyle = isCal ? '#361354' : m.isEvent ? '#6e1915' : '#241a12';
  ctx.fillRect(Math.round(sx - tagW / 2), tagY, tagW, 13);
  ctx.strokeStyle = isCal ? '#f0a6ff' : m.isEvent ? '#ff7c66' : '#a8844c';
  ctx.lineWidth = isCal ? 1.5 : 1;
  ctx.strokeRect(Math.round(sx - tagW / 2), tagY, tagW, 13);
  ctx.fillStyle = isCal ? '#fff2d9' : '#fff0d4';
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, sx, tagY + 9);

  // Visible HP bar for Calamity bosses so players feel the epic raid battle!
  if (isCal || m.hp < m.maxHp) {
    const bw = isCal ? 68 : 34;
    const bh = isCal ? 5 : 3;
    const bx = Math.round(sx - bw / 2);
    const by = tagY + 15;
    const pct = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
    ctx.fillStyle = '#180d14';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = isCal ? '#d94fff' : '#ff5c45';
    ctx.fillRect(bx, by, Math.round(bw * pct), bh);
  }
}

const SHELL_TILE_W = 58;
const SHELL_TILE_H = 29;
const SHELL_TERRACE_OFFSET_Y = -28;

function getTurtleShellCellOffset(slotIndex: number): { dx: number; dy: number; col: number; row: number } {
  const n = TURTLE_SHELL_GRID_SIZE;
  const col = slotIndex % n;
  const row = Math.floor(slotIndex / n);
  const cx = col - (n - 1) / 2;
  const cy = row - (n - 1) / 2;
  return {
    col,
    row,
    dx: (cx - cy) * (SHELL_TILE_W / 2),
    dy: (cx + cy) * (SHELL_TILE_H / 2) + SHELL_TERRACE_OFFSET_Y,
  };
}

function drawTurtleHorn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tipX: number,
  tipY: number,
  baseW: number,
  fill: string,
  highlight: string
) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#0d191a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x - baseW * 0.5, y);
  ctx.quadraticCurveTo((x + tipX) * 0.5, (y + tipY) * 0.5 - 4, tipX, tipY);
  ctx.quadraticCurveTo((x + tipX) * 0.5 + baseW * 0.2, (y + tipY) * 0.5 + 4, x + baseW * 0.5, y + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = highlight;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - baseW * 0.15, y);
  ctx.lineTo(tipX * 0.72 + x * 0.28, tipY * 0.72 + y * 0.28);
  ctx.stroke();
}

interface TurtlePalette {
  body: string;
  bodyDark: string;
  flipper: string;
  flipperLight: string;
  head: string;
  headRidge: string;
  beak: string;
  horn: string;
  hornHi: string;
  claw: string;
  clawHi: string;
  shellBase: string;
  shellRim: string;
  shellRimAwake: string;
  shellTop: string;
  shellTopAwake: string;
  scute: string;
  scuteDark: string;
  scuteAwake: string;
  vein: string;
  eyeSleep: string;
  eyeSleepGlow: string;
  moss: string;
  mossHi: string;
  kelp: string;
  spike: string;
  spikeHi: string;
  auraInner: string;
  auraMid: string;
  terraceA: string;
  terraceB: string;
}

const TURTLE_PALETTES: Record<GiantTurtleVariant, TurtlePalette> = {
  glacial: {
    body: '#1e3a5f',
    bodyDark: '#122640',
    flipper: '#254a73',
    flipperLight: '#3b6ea5',
    head: '#2a5580',
    headRidge: '#5c8fc2',
    beak: '#a8b8c8',
    horn: '#7dd3fc',
    hornHi: '#e0f2fe',
    claw: '#cbd5e1',
    clawHi: '#f8fafc',
    shellBase: '#0f2036',
    shellRim: '#214a70',
    shellRimAwake: '#2d689c',
    shellTop: '#1c3e63',
    shellTopAwake: '#255a8a',
    scute: '#2c5b8c',
    scuteDark: '#1f446b',
    scuteAwake: '#3b7cb8',
    vein: 'rgba(186, 230, 253, 0.55)',
    eyeSleep: '#bae6fd',
    eyeSleepGlow: '#38bdf8',
    moss: '#93c5fd',
    mossHi: '#e0f2fe',
    kelp: '#60a5fa',
    spike: '#0284c7',
    spikeHi: '#bae6fd',
    auraInner: 'rgba(125, 211, 252, 0.34)',
    auraMid: 'rgba(56, 189, 248, 0.18)',
    terraceA: '#7a8ea3',
    terraceB: '#6a7f96',
  },
  obsidian: {
    body: '#2c2326',
    bodyDark: '#1b1417',
    flipper: '#382c30',
    flipperLight: '#524045',
    head: '#3b2d30',
    headRidge: '#5c464a',
    beak: '#6b5e57',
    horn: '#1f181a',
    hornHi: '#8a554c',
    claw: '#a3897a',
    clawHi: '#d6c3b6',
    shellBase: '#120d0e',
    shellRim: '#382628',
    shellRimAwake: '#54312d',
    shellTop: '#261d1f',
    shellTopAwake: '#3b2421',
    scute: '#3a2b2d',
    scuteDark: '#2b2022',
    scuteAwake: '#59332d',
    vein: 'rgba(251, 146, 60, 0.65)',
    eyeSleep: '#fdba74',
    eyeSleepGlow: '#f97316',
    moss: '#9a3412',
    mossHi: '#fb923c',
    kelp: '#44403c',
    spike: '#1c1917',
    spikeHi: '#b45309',
    auraInner: 'rgba(251, 146, 60, 0.32)',
    auraMid: 'rgba(220, 38, 38, 0.16)',
    terraceA: '#6b6260',
    terraceB: '#5c5452',
  },
  jade: {
    body: '#1e3e37',
    bodyDark: '#19322f',
    flipper: '#244b43',
    flipperLight: '#336658',
    head: '#254d44',
    headRidge: '#366859',
    beak: '#6c6957',
    horn: '#474f4c',
    hornHi: '#98a69e',
    claw: '#9c9376',
    clawHi: '#e0d5b5',
    shellBase: '#0e1f1e',
    shellRim: '#1f423b',
    shellRimAwake: '#27594b',
    shellTop: '#1a3833',
    shellTopAwake: '#204e42',
    scute: '#265249',
    scuteDark: '#1f403a',
    scuteAwake: '#31735f',
    vein: 'rgba(103, 232, 249, 0.38)',
    eyeSleep: '#67e8f9',
    eyeSleepGlow: '#22d3ee',
    moss: '#3b7d4e',
    mossHi: '#5fa862',
    kelp: '#2f6e52',
    spike: '#263835',
    spikeHi: '#527067',
    auraInner: 'rgba(56, 189, 248, 0.30)',
    auraMid: 'rgba(16, 185, 129, 0.16)',
    terraceA: '#7c826e',
    terraceB: '#6f7562',
  },
  coral: {
    body: '#4a2a42',
    bodyDark: '#301b2b',
    flipper: '#5e3552',
    flipperLight: '#854e73',
    head: '#633756',
    headRidge: '#a86588',
    beak: '#e2c7b8',
    horn: '#e11d48',
    hornHi: '#fda4af',
    claw: '#f3e8e2',
    clawHi: '#ffffff',
    shellBase: '#241321',
    shellRim: '#6e324a',
    shellRimAwake: '#8c3c56',
    shellTop: '#4c263e',
    shellTopAwake: '#662f4d',
    scute: '#733856',
    scuteDark: '#52283e',
    scuteAwake: '#9c456c',
    vein: 'rgba(253, 164, 175, 0.5)',
    eyeSleep: '#fde047',
    eyeSleepGlow: '#f59e0b',
    moss: '#fb7185',
    mossHi: '#fecdd3',
    kelp: '#0d9488',
    spike: '#be123c',
    spikeHi: '#fda4af',
    auraInner: 'rgba(251, 113, 133, 0.32)',
    auraMid: 'rgba(45, 212, 191, 0.16)',
    terraceA: '#8c767c',
    terraceB: '#7a656c',
  },
};

function drawColossalTurtle(
  ctx: CanvasRenderingContext2D,
  turtle: GiantTurtle,
  t: number,
  seaUnlocked: boolean,
  hasTower: boolean,
  isHovered: boolean,
  rot: MapRotation
) {
  if (turtle.status === 'gone') return;
  const variant: GiantTurtleVariant = turtle.variant || 'jade';
  const pal = TURTLE_PALETTES[variant] || TURTLE_PALETTES.jade;
  const tScale = turtle.scale ?? 1.0;

  const { sx, sy } = gridToIso(turtle.x, turtle.y, rot);
  const sink = turtle.status === 'sinking' ? turtle.sinkingProgress : 0;
  const bob = Math.sin(t * 0.65 + turtle.glyphSeed) * 6.5;
  const swim = Math.sin(t * 0.9 + turtle.glyphSeed * 0.7);
  const breathe = Math.sin(t * 0.45 + turtle.glyphSeed) * 2.5;
  const cx = Math.round(sx);
  const cy = Math.round(sy + bob + sink * 55);
  const dir = turtle.facing >= 0 ? 1 : -1;
  const awake = turtle.status === 'awakened';

  ctx.save();
  if (sink > 0) {
    ctx.globalAlpha = Math.max(0, 1 - sink);
  }

  // Deep swirling leviathan wake ripples (scaled to each turtle's size)
  for (let w = 0; w < 2; w++) {
    const pulse = (t * 0.28 + turtle.glyphSeed * 0.13 + w * 0.5) % 1;
    ctx.save();
    ctx.strokeStyle = awake
      ? `rgba(103, 232, 249, ${0.42 * (1 - pulse)})`
      : `rgba(186, 230, 253, ${0.28 * (1 - pulse)})`;
    ctx.lineWidth = sink > 0 ? 5 : 3.2;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy + 26 * tScale - sink * 30,
      (250 + pulse * 85 + sink * 45) * tScale,
      (118 + pulse * 38 + sink * 22) * tScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  if (isHovered && turtle.status !== 'sinking') {
    ctx.save();
    if (hasTower) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16 * tScale, 275 * tScale, 132 * tScale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20 * tScale, 268 * tScale, 128 * tScale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ancient sea-magic glow beneath the awakened leviathan
  if (awake) {
    const aura = ctx.createRadialGradient(cx, cy + 6, 40 * tScale, cx, cy + 6, 305 * tScale);
    aura.addColorStop(0, pal.auraInner);
    aura.addColorStop(0.55, pal.auraMid);
    aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 18 * tScale, 310 * tScale, 152 * tScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir * tScale, tScale);

  // Colossal dark abyssal shadow below the creature
  ctx.fillStyle = 'rgba(4, 15, 24, 0.56)';
  ctx.beginPath();
  ctx.ellipse(0, 34, 255, 114, 0, 0, Math.PI * 2);
  ctx.fill();

  // === Spiked Ancestral Tail ===
  ctx.save();
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = '#091516';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-205, 14);
  ctx.quadraticCurveTo(-260, 26 + swim * 8, -318, 12 + swim * 14);
  ctx.quadraticCurveTo(-270, 52 + swim * 6, -205, 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawTurtleHorn(ctx, -236, 22 + swim * 3, -244, 0 + swim * 5, 16, pal.spike, pal.spikeHi);
  drawTurtleHorn(ctx, -268, 22 + swim * 7, -280, -2 + swim * 10, 14, pal.spike, pal.spikeHi);
  drawTurtleHorn(ctx, -296, 18 + swim * 11, -314, -1 + swim * 14, 12, pal.spike, pal.spikeHi);
  ctx.restore();

  // === Back Armored Paddle Flippers ===
  ctx.save();
  ctx.translate(-156, 66);
  ctx.rotate(-0.42 + swim * 0.14);
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = '#091516';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(-18, 12, 68, 30, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawTurtleHorn(ctx, -68, 22, -96, 36, 12, pal.claw, pal.clawHi);
  drawTurtleHorn(ctx, -78, 8, -104, 14, 12, pal.claw, pal.clawHi);
  ctx.fillStyle = pal.flipperLight;
  ctx.fillRect(-38, -2, 34, 9);
  ctx.restore();

  ctx.save();
  ctx.translate(-148, -56);
  ctx.rotate(0.45 - swim * 0.12);
  ctx.fillStyle = pal.bodyDark;
  ctx.strokeStyle = '#091516';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(-14, -8, 60, 26, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawTurtleHorn(ctx, -62, -16, -88, -28, 11, pal.claw, pal.clawHi);
  ctx.restore();

  // === Front Colossal Armored Flippers with Barnacles & Claws ===
  ctx.save();
  ctx.translate(108, 76);
  ctx.rotate(0.32 + swim * 0.16);
  ctx.fillStyle = pal.flipper;
  ctx.strokeStyle = '#091516';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(38, 12, 86, 34, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.flipperLight;
  ctx.beginPath();
  ctx.ellipse(18, 4, 24, 13, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(54, 12, 20, 11, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = variant === 'coral' ? '#fde68a' : '#9ea69c';
  ctx.beginPath();
  ctx.arc(8, 22, 6, 0, Math.PI * 2);
  ctx.arc(24, 27, 4.5, 0, Math.PI * 2);
  ctx.arc(48, -2, 5, 0, Math.PI * 2);
  ctx.fill();
  drawTurtleHorn(ctx, 102, 4, 138, -2, 16, pal.claw, pal.clawHi);
  drawTurtleHorn(ctx, 108, 18, 142, 24, 16, pal.claw, pal.clawHi);
  drawTurtleHorn(ctx, 96, 30, 124, 42, 14, pal.claw, pal.clawHi);
  ctx.restore();

  ctx.save();
  ctx.translate(106, -64);
  ctx.rotate(-0.42 - swim * 0.12);
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = '#091516';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(32, -8, 76, 30, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawTurtleHorn(ctx, 92, -16, 124, -24, 14, pal.claw, pal.clawHi);
  drawTurtleHorn(ctx, 96, -2, 126, -2, 13, pal.claw, pal.clawHi);
  ctx.restore();

  // === Monumental Horned Dragon-Turtle Head (variant-specific silhouette!) ===
  const headBob = Math.sin(t * 0.6 + turtle.glyphSeed) * 4.5;
  ctx.save();
  ctx.translate(216, 6 + headBob);

  ctx.fillStyle = pal.body;
  ctx.strokeStyle = '#091516';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-26, -34);
  ctx.lineTo(26, -28);
  ctx.lineTo(30, 32);
  ctx.lineTo(-26, 36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (variant === 'glacial') {
    // Tall crystalline crown horns
    drawTurtleHorn(ctx, 12, -24, -44, -84, 24, pal.horn, pal.hornHi);
    drawTurtleHorn(ctx, 28, -18, -16, -68, 20, pal.spike, pal.hornHi);
    drawTurtleHorn(ctx, 42, -16, 22, -52, 15, pal.horn, pal.hornHi);
  } else if (variant === 'coral') {
    // Branching reef coral antlers
    drawTurtleHorn(ctx, 16, -22, -28, -72, 18, pal.horn, pal.hornHi);
    drawTurtleHorn(ctx, -4, -44, -4, -82, 11, pal.horn, pal.hornHi);
    drawTurtleHorn(ctx, 32, -14, 10, -56, 16, '#0d9488', '#99f6e4');
  } else if (variant === 'obsidian') {
    // Heavy demonic swept-back magma horns
    drawTurtleHorn(ctx, 16, -22, -48, -74, 26, pal.horn, pal.hornHi);
    drawTurtleHorn(ctx, 36, -12, -10, -48, 20, pal.horn, '#fb923c');
    drawTurtleHorn(ctx, 14, 24, -28, 60, 16, pal.horn, pal.hornHi);
  } else {
    // Jade ancient dragon-turtle horns
    drawTurtleHorn(ctx, 18, -22, -32, -68, 22, pal.horn, pal.hornHi);
    drawTurtleHorn(ctx, 32, -14, -10, -52, 18, pal.horn, pal.hornHi);
    drawTurtleHorn(ctx, 14, 24, -20, 56, 14, pal.horn, pal.hornHi);
  }

  // Heavy craggy skull
  ctx.fillStyle = pal.head;
  ctx.beginPath();
  ctx.ellipse(42, 0, 56, 34, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Armored forehead ridge
  ctx.fillStyle = pal.headRidge;
  ctx.beginPath();
  ctx.moveTo(6, -16);
  ctx.lineTo(74, -22);
  ctx.lineTo(86, -4);
  ctx.lineTo(20, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hooked leviathan beak & jagged lower jaw
  ctx.fillStyle = pal.beak;
  ctx.beginPath();
  ctx.moveTo(76, -8);
  ctx.lineTo(114, 2);
  ctx.lineTo(96, 18);
  ctx.lineTo(72, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower jaw fang spikes
  ctx.fillStyle = '#e2dcd0';
  ctx.beginPath();
  ctx.moveTo(76, 13);
  ctx.lineTo(84, 5);
  ctx.lineTo(90, 14);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(60, 15);
  ctx.lineTo(66, 7);
  ctx.lineTo(72, 15);
  ctx.closePath();
  ctx.fill();

  // Hanging tendrils from chin
  const sway = Math.sin(t * 1.4 + turtle.glyphSeed) * 6;
  ctx.strokeStyle = pal.kelp;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(46, 26);
  ctx.quadraticCurveTo(42 + sway, 46, 34 + sway * 1.2, 62);
  ctx.moveTo(60, 22);
  ctx.quadraticCurveTo(60 - sway * 0.6, 40, 56 + sway, 52);
  ctx.stroke();

  // Glowing ancient eye socket
  ctx.fillStyle = '#091516';
  ctx.beginPath();
  ctx.ellipse(54, -8, 12, 7.5, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = awake ? '#fef08a' : pal.eyeSleep;
  ctx.shadowColor = awake ? '#facc15' : pal.eyeSleepGlow;
  ctx.shadowBlur = awake ? 18 : 10;
  ctx.beginPath();
  ctx.ellipse(56, -8, 7.5, 4.5, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(58, -10, 3, 4);

  // Nostril glow/foam
  ctx.fillStyle = variant === 'obsidian' ? '#fdba74' : '#99f6e4';
  ctx.fillRect(92, -3, 4, 3);
  ctx.restore();

  // === Colossal Craggy Ancient Shell Dome ===
  const shellRy = 128 + breathe;
  const rimSpikes: Array<{ x: number; y: number; tx: number; ty: number; w: number }> = [
    { x: -206, y: -34, tx: -242, ty: -62, w: 28 },
    { x: -168, y: -88, tx: -196, ty: -128, w: 30 },
    { x: -96, y: -116, tx: -112, ty: -162, w: 32 },
    { x: -12, y: -124, tx: -12, ty: -172, w: 34 },
    { x: 76, y: -116, tx: 90, ty: -160, w: 32 },
    { x: 158, y: -86, tx: 184, ty: -122, w: 28 },
    { x: -196, y: 52, tx: -230, ty: 78, w: 26 },
    { x: -120, y: 98, tx: -140, ty: 132, w: 28 },
    { x: 120, y: 96, tx: 142, ty: 128, w: 26 },
    { x: 186, y: 54, tx: 214, ty: 78, w: 24 },
  ];
  for (const sp of rimSpikes) {
    drawTurtleHorn(ctx, sp.x, sp.y, sp.tx, sp.ty, sp.w, pal.spike, pal.spikeHi);
  }

  // Deep armored basalt shell underside
  ctx.fillStyle = pal.shellBase;
  ctx.strokeStyle = '#060d0e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 6, 228, shellRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Craggy outer rim
  ctx.fillStyle = awake ? pal.shellRimAwake : pal.shellRim;
  ctx.beginPath();
  ctx.ellipse(0, -4, 218, shellRy - 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main upper craggy stone carapace
  ctx.fillStyle = awake ? pal.shellTopAwake : pal.shellTop;
  ctx.beginPath();
  ctx.ellipse(0, -16, 200, shellRy - 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Massive carved hexagonal ancient scute plates + variant fissure runes
  const scutes: Array<{ x: number; y: number; rx: number; ry: number; c: string }> = [
    { x: 0, y: -64, rx: 56, ry: 32, c: awake ? pal.scuteAwake : pal.scute },
    { x: -84, y: -52, rx: 48, ry: 28, c: pal.scute },
    { x: 84, y: -52, rx: 48, ry: 28, c: pal.scute },
    { x: -124, y: 10, rx: 46, ry: 26, c: pal.scuteDark },
    { x: 124, y: 10, rx: 46, ry: 26, c: pal.scuteDark },
    { x: -56, y: 26, rx: 50, ry: 26, c: awake ? pal.scuteAwake : pal.scute },
    { x: 56, y: 26, rx: 50, ry: 26, c: awake ? pal.scuteAwake : pal.scute },
  ];
  for (const sc of scutes) {
    ctx.fillStyle = sc.c;
    ctx.strokeStyle = awake || variant === 'obsidian' || variant === 'glacial' ? pal.vein : '#0f2120';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(sc.x, sc.y, sc.rx, sc.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(Math.round(sc.x - sc.rx * 0.45), Math.round(sc.y - sc.ry * 0.46), Math.round(sc.rx * 0.8), 5);
    ctx.strokeStyle = variant === 'obsidian' ? 'rgba(251, 146, 60, 0.65)' : 'rgba(7, 17, 18, 0.55)';
    ctx.lineWidth = variant === 'obsidian' ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(sc.x - sc.rx * 0.35, sc.y - 2);
    ctx.lineTo(sc.x - sc.rx * 0.05, sc.y + sc.ry * 0.25);
    ctx.lineTo(sc.x + sc.rx * 0.28, sc.y + sc.ry * 0.1);
    ctx.stroke();
  }

  // Variant surface patches
  const mossSpots = [
    [-162, -26, 36, 16],
    [138, -32, 42, 18],
    [-148, 42, 32, 14],
    [118, 56, 38, 15],
  ];
  for (const [mx, my, mw, mh] of mossSpots) {
    ctx.fillStyle = pal.moss;
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = pal.mossHi;
    ctx.fillRect(mx + 4, my, mw - 10, mh * 0.45);
  }

  // Distinct sleeping crown sprite per turtle subspecies!
  if (!awake) {
    if (variant === 'glacial') {
      // Towering jagged glacier ice spires
      drawTurtleHorn(ctx, -40, -48, -56, -126, 30, '#0ea5e9', '#e0f2fe');
      drawTurtleHorn(ctx, 8, -56, 12, -142, 36, '#38bdf8', '#ffffff');
      drawTurtleHorn(ctx, 56, -44, 72, -112, 26, '#0284c7', '#bae6fd');
    } else if (variant === 'obsidian') {
      // Smoking volcanic caldera rim & glowing lava pool
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(0, -46, 56, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.ellipse(0, -46, 34, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(0, -46, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      drawTurtleHorn(ctx, -56, -42, -74, -108, 28, '#292524', '#ea580c');
      drawTurtleHorn(ctx, 56, -42, 74, -104, 28, '#292524', '#f97316');
    } else if (variant === 'coral') {
      // Vibrant branching coral reef crown
      drawTurtleHorn(ctx, -38, -42, -62, -112, 22, '#f43f5e', '#fecdd3');
      drawTurtleHorn(ctx, -8, -48, -4, -126, 24, '#14b8a6', '#99f6e4');
      drawTurtleHorn(ctx, 34, -44, 58, -106, 22, '#fb7185', '#ffe4e6');
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-18, -32, 9, 0, Math.PI * 2);
      ctx.arc(24, -26, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Jade moss monoliths & glowing runes
      ctx.fillStyle = '#3c4c47';
      ctx.fillRect(-38, -76, 18, 34);
      ctx.fillRect(14, -84, 22, 42);
      ctx.fillStyle = '#58a865';
      ctx.fillRect(-46, -86, 34, 16);
      ctx.fillRect(6, -98, 40, 20);
      ctx.fillStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.fillRect(-32, -62, 6, 4);
      ctx.fillRect(22, -68, 6, 4);
    }
  }

  // Misty veil if outer sea isn't unlocked yet (strictly atmospheric — zero hints/text!)
  if (!seaUnlocked && !awake) {
    ctx.fillStyle = 'rgba(10, 28, 44, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, -4, 246, shellRy + 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // === Awakened 6x6 Isometric Living Stone Terrace + Depth-Sorted Buildings ===
  if (awake) {
    const n = TURTLE_SHELL_GRID_SIZE;
    const halfGridW = n * (SHELL_TILE_W / 2);
    const halfGridH = n * (SHELL_TILE_H / 2);
    const terraceScale = Math.max(0.86, tScale * 0.94);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(terraceScale, terraceScale);

    // Thick carved cliff rim under the 6x6 diamond platform
    ctx.fillStyle = '#3f3a33';
    ctx.beginPath();
    ctx.moveTo(0, SHELL_TERRACE_OFFSET_Y - halfGridH + 14);
    ctx.lineTo(halfGridW, SHELL_TERRACE_OFFSET_Y + 14);
    ctx.lineTo(0, SHELL_TERRACE_OFFSET_Y + halfGridH + 18);
    ctx.lineTo(-halfGridW, SHELL_TERRACE_OFFSET_Y + 14);
    ctx.closePath();
    ctx.fill();

    // Base stone plateau surface
    ctx.fillStyle = '#6f6b60';
    ctx.beginPath();
    ctx.moveTo(0, SHELL_TERRACE_OFFSET_Y - halfGridH);
    ctx.lineTo(halfGridW, SHELL_TERRACE_OFFSET_Y);
    ctx.lineTo(0, SHELL_TERRACE_OFFSET_Y + halfGridH);
    ctx.lineTo(-halfGridW, SHELL_TERRACE_OFFSET_Y);
    ctx.closePath();
    ctx.fill();

    // Draw all 36 (6x6) isometric cells
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const idx = row * n + col;
        const { dx, dy } = getTurtleShellCellOffset(idx);
        ctx.fillStyle = (row + col) % 2 === 0 ? pal.terraceA : pal.terraceB;
        ctx.beginPath();
        ctx.moveTo(dx, dy - SHELL_TILE_H / 2);
        ctx.lineTo(dx + SHELL_TILE_W / 2, dy);
        ctx.lineTo(dx, dy + SHELL_TILE_H / 2);
        ctx.lineTo(dx - SHELL_TILE_W / 2, dy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.24)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Glowing arcane outer frame around the 6x6 terrace
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, SHELL_TERRACE_OFFSET_Y - halfGridH);
    ctx.lineTo(halfGridW, SHELL_TERRACE_OFFSET_Y);
    ctx.lineTo(0, SHELL_TERRACE_OFFSET_Y + halfGridH);
    ctx.lineTo(-halfGridW, SHELL_TERRACE_OFFSET_Y);
    ctx.closePath();
    ctx.stroke();

    // Draw all occupied buildings sorted back-to-front by row+col
    const sortedSlots = [...turtle.slots].sort((a, b) => {
      const ca = getTurtleShellCellOffset(a.slotIndex);
      const cb = getTurtleShellCellOffset(b.slotIndex);
      return ca.row + ca.col - (cb.row + cb.col);
    });
    for (const slot of sortedSlots) {
      const cell = getTurtleShellCellOffset(slot.slotIndex);
      const sp = getBuildingSprite(slot.buildingDefId, 1);
      drawSprite(ctx, sp, cell.dx, cell.dy + 6, PIXEL_SCALE * 0.85);
    }

    ctx.restore();
  }

  ctx.restore();
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: GameState,
  cam: Camera,
  opts: RenderContextOptions
) {
  const t = state.timeElapsed || performance.now() / 1000;
  const waterFrame = Math.floor(t * 2.2) % 2;

  // Enforce razor-sharp nearest-neighbor pixel art scaling!
  ctx.imageSmoothingEnabled = false;

  // Deep uncharted ocean backdrop surrounding the island
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#0f2433');
  bg.addColorStop(0.5, '#0b1b28');
  bg.addColorStop(1, '#07121c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(Math.round(width / 2), Math.round(height / 2));
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  // Keep smoothing off after transform
  ctx.imageSmoothingEnabled = false;

  const selectedVisitorId =
    opts.selectedEntity?.type === 'visitor' ? opts.selectedEntity.id : null;
  const selectedVisitor = selectedVisitorId
    ? state.visitors.find((v) => v.id === selectedVisitorId)
    : null;
  const selectedPartyId = selectedVisitor?.partyId || null;

  // Compute visible world-space bounding box for fast frustum culling on 48x48 map
  const halfW = width / (2 * cam.zoom);
  const halfH = height / (2 * cam.zoom);
  const visLeft = cam.x - halfW - TILE_W * 1.5;
  const visRight = cam.x + halfW + TILE_W * 1.5;
  const visTop = cam.y - halfH - TILE_H * 4;
  const visBottom = cam.y + halfH + TILE_H * 4;

  const rot: MapRotation = cam.rotation || 0;

  // 0. Extensive outer ocean ring surrounding the entire 48x48 island
  const seaMin = -SEA_RING_WIDTH;
  const seaMax = GRID_SIZE + SEA_RING_WIDTH - 1;
  const seaUnlocked = !!state.seaUnlocked;
  for (let ry = seaMin; ry <= seaMax; ry++) {
    for (let rx = seaMin; rx <= seaMax; rx++) {
      // Skip the inner island square (drawn next)
      if (rx >= 0 && rx < GRID_SIZE && ry >= 0 && ry < GRID_SIZE) continue;
      const sx = (rx - ry) * (TILE_W / 2);
      const sy = (rx + ry) * (TILE_H / 2);
      if (sx < visLeft || sx > visRight || sy < visTop || sy > visBottom) continue;

      const sp = getTerrainSprite(`water_${(waterFrame + Math.abs(rx + ry)) % 2}`);
      drawSprite(ctx, sp, sx, sy, PIXEL_SCALE);

      // Subtle foam hugging the coastline of the inner island
      const nearCoast =
        rx >= -1 && rx <= GRID_SIZE && ry >= -1 && ry <= GRID_SIZE;
      if (nearCoast) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
        ctx.beginPath();
        ctx.moveTo(sx, sy - TILE_H / 2 + 2);
        ctx.lineTo(sx + TILE_W / 2 - 4, sy);
        ctx.lineTo(sx, sy + TILE_H / 2 - 2);
        ctx.lineTo(sx - TILE_W / 2 + 4, sy);
        ctx.closePath();
        ctx.fill();
      } else if (!seaUnlocked) {
        // Darker misty tint over the locked outer sea ring
        ctx.fillStyle = 'rgba(7, 20, 34, 0.42)';
        ctx.beginPath();
        ctx.moveTo(sx, sy - TILE_H / 2);
        ctx.lineTo(sx + TILE_W / 2, sy);
        ctx.lineTo(sx, sy + TILE_H / 2);
        ctx.lineTo(sx - TILE_W / 2, sy);
        ctx.closePath();
        ctx.fill();
      }

      // Outer ocean horizon edge border
      if (rx === seaMax) {
        ctx.fillStyle = '#082032';
        ctx.beginPath();
        ctx.moveTo(sx + TILE_W / 2, sy);
        ctx.lineTo(sx, sy + TILE_H / 2);
        ctx.lineTo(sx, sy + TILE_H / 2 + 16);
        ctx.lineTo(sx + TILE_W / 2, sy + 16);
        ctx.closePath();
        ctx.fill();
      }
      if (ry === seaMax) {
        ctx.fillStyle = '#051724';
        ctx.beginPath();
        ctx.moveTo(sx - TILE_W / 2, sy);
        ctx.lineTo(sx, sy + TILE_H / 2);
        ctx.lineTo(sx, sy + TILE_H / 2 + 16);
        ctx.lineTo(sx - TILE_W / 2, sy + 16);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 1. Draw crisp pixel-art terrain tiles in rotated back-to-front order
  for (let ry = 0; ry < GRID_SIZE; ry++) {
    for (let rx = 0; rx < GRID_SIZE; rx++) {
      const { gx, gy } = unrotateGridCoords(rx, ry, rot);
      const x = Math.round(gx);
      const y = Math.round(gy);
      const tile = state.tiles[y]?.[x];
      if (!tile) continue;
      const sx = (rx - ry) * (TILE_W / 2);
      const sy = (rx + ry) * (TILE_H / 2);
      if (sx < visLeft || sx > visRight || sy < visTop || sy > visBottom) continue;

      let kind: string;
      if (tile.isBridge) {
        kind = 'bridge';
      } else if (tile.hasPath) {
        kind = tile.pathStyle && tile.pathStyle !== 'stone' ? `path_${tile.pathStyle}` : 'path';
      } else if (tile.terrain === 'water') {
        kind = `water_${(waterFrame + x + y) % 2}`;
      } else if (
        tile.terrain === 'sand' ||
        tile.terrain === 'snow' ||
        tile.terrain === 'swamp' ||
        tile.terrain === 'dirt' ||
        tile.terrain === 'ash' ||
        tile.terrain === 'mystic' ||
        tile.terrain === 'jungle'
      ) {
        const variantSuffix =
          tile.terrain === 'sand'
            ? 'dune'
            : tile.terrain === 'snow'
            ? 'drift'
            : tile.terrain === 'swamp'
            ? 'pool'
            : tile.terrain === 'dirt'
            ? 'pebble'
            : tile.terrain === 'ash'
            ? 'ember'
            : tile.terrain === 'jungle'
            ? 'fern'
            : 'crystal';
        if (!tile.unlocked) {
          kind = `${tile.terrain}_locked`;
        } else if (tile.flowerVariant === 1) {
          kind = `${tile.terrain}_${variantSuffix}`;
        } else {
          kind = `${tile.terrain}_${(x + y) % 2 === 0 ? 0 : 1}`;
        }
      } else if (!tile.unlocked) {
        kind = 'grass_3';
      } else if (tile.flowerVariant === 1) {
        kind = 'grass_flower1';
      } else if (tile.flowerVariant === 2) {
        kind = 'grass_flower2';
      } else {
        const shade = (x + y) % 2 === 0 ? 0 : tile.terrain === 'meadow' ? 2 : 1;
        kind = `grass_${shade}`;
      }

      const tileSp = getTerrainSprite(kind);
      drawSprite(ctx, tileSp, sx, sy, PIXEL_SCALE);

      // Layered pixel earth/rock floating cliff edge along rotated south-facing boundaries
      const floorTheme = FLOOR_THEME_MAP[tile.terrain] || FLOOR_THEME_MAP.grass;
      if (rx === GRID_SIZE - 1) {
        ctx.fillStyle = floorTheme.cliffRight;
        ctx.beginPath();
        ctx.moveTo(sx + TILE_W / 2, sy);
        ctx.lineTo(sx, sy + TILE_H / 2);
        ctx.lineTo(sx, sy + TILE_H / 2 + 24);
        ctx.lineTo(sx + TILE_W / 2, sy + 24);
        ctx.closePath();
        ctx.fill();
      }
      if (ry === GRID_SIZE - 1) {
        ctx.fillStyle = floorTheme.cliffLeft;
        ctx.beginPath();
        ctx.moveTo(sx - TILE_W / 2, sy);
        ctx.lineTo(sx, sy + TILE_H / 2);
        ctx.lineTo(sx, sy + TILE_H / 2 + 24);
        ctx.lineTo(sx - TILE_W / 2, sy + 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = floorTheme.cliffRim;
        ctx.fillRect(Math.round(sx - TILE_W / 2), Math.round(sy), 6, 4);
      }

      // Crisp pixel timber fence border around unlocked park (relative to rotated view)
      if (tile.unlocked) {
        const nSW = unrotateGridCoords(rx, ry + 1, rot);
        const nSE = unrotateGridCoords(rx + 1, ry, rot);
        const nNW = unrotateGridCoords(rx - 1, ry, rot);
        const nNE = unrotateGridCoords(rx, ry - 1, rot);
        const swTile = state.tiles[Math.round(nSW.gy)]?.[Math.round(nSW.gx)];
        const seTile = state.tiles[Math.round(nSE.gy)]?.[Math.round(nSE.gx)];
        const nwTile = state.tiles[Math.round(nNW.gy)]?.[Math.round(nNW.gx)];
        const neTile = state.tiles[Math.round(nNE.gy)]?.[Math.round(nNE.gx)];
        ctx.strokeStyle = '#6b4927';
        ctx.lineWidth = 3;
        if (swTile && !swTile.unlocked) {
          ctx.beginPath();
          ctx.moveTo(sx - TILE_W / 2, sy);
          ctx.lineTo(sx, sy + TILE_H / 2);
          ctx.stroke();
        }
        if (seTile && !seTile.unlocked) {
          ctx.beginPath();
          ctx.moveTo(sx + TILE_W / 2, sy);
          ctx.lineTo(sx, sy + TILE_H / 2);
          ctx.stroke();
        }
        if (nwTile && !nwTile.unlocked) {
          ctx.beginPath();
          ctx.moveTo(sx - TILE_W / 2, sy);
          ctx.lineTo(sx, sy - TILE_H / 2);
          ctx.stroke();
        }
        if (neTile && !neTile.unlocked) {
          ctx.beginPath();
          ctx.moveTo(sx + TILE_W / 2, sy);
          ctx.lineTo(sx, sy - TILE_H / 2);
          ctx.stroke();
        }
      }
    }
  }

  // 1b. "Visão dos Clãs" territorial overlay connecting each clan's base & conquered dungeons
  if (state.showClanOverlay && state.clans && state.clans.length > 0) {
    const clanAnchors = state.buildings
      .filter((b) => b.clanId && getClanById(state, b.clanId))
      .map((b) => ({
        b,
        clan: getClanById(state, b.clanId)!,
        radius: b.defId === 'sede_cla' || b.defId === 'estandarte_cla' ? 4.4 : 3.2,
      }));

    if (clanAnchors.length > 0) {
      // Soft Voronoi-style colored territory tint on unlocked tiles
      for (let ry = 0; ry < GRID_SIZE; ry++) {
        for (let rx = 0; rx < GRID_SIZE; rx++) {
          const { gx, gy } = unrotateGridCoords(rx, ry, rot);
          const x = Math.round(gx);
          const y = Math.round(gy);
          const tile = state.tiles[y]?.[x];
          if (!tile || !tile.unlocked) continue;
          const sx = (rx - ry) * (TILE_W / 2);
          const sy = (rx + ry) * (TILE_H / 2);
          if (sx < visLeft || sx > visRight || sy < visTop || sy > visBottom) continue;

          let bestDist = Infinity;
          let ownerColor: string | null = null;
          let isCenterTile = false;
          for (const a of clanAnchors) {
            const d = Math.hypot(x - a.b.x, y - a.b.y);
            if (d <= a.radius && d < bestDist) {
              bestDist = d;
              ownerColor = a.clan.color;
              isCenterTile = d < 0.5;
            }
          }
          if (ownerColor) {
            ctx.save();
            drawDiamond(ctx, sx, sy, TILE_W - 2, TILE_H - 1);
            ctx.fillStyle = ownerColor;
            ctx.globalAlpha = isCenterTile ? 0.52 : 0.24;
            ctx.fill();
            ctx.globalAlpha = isCenterTile ? 0.9 : 0.45;
            ctx.strokeStyle = ownerColor;
            ctx.lineWidth = isCenterTile ? 2 : 0.8;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Draw glowing link corridors connecting each clan's base (or first anchor) to its conquered areas
      for (const clan of state.clans) {
        const owned = clanAnchors.filter((a) => a.clan.id === clan.id).map((a) => a.b);
        if (owned.length < 2) continue;
        const hub = owned.find((b) => b.defId === 'sede_cla') || owned[0];
        const hubPos = gridToIso(hub.x, hub.y, rot);
        ctx.save();
        ctx.strokeStyle = clan.color;
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.35;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -t * 16;
        for (const target of owned) {
          if (target.id === hub.id) continue;
          const tPos = gridToIso(target.x, target.y, rot);
          ctx.beginPath();
          ctx.moveTo(hubPos.sx, hubPos.sy);
          ctx.lineTo(tPos.sx, tPos.sy);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2;
        for (const target of owned) {
          if (target.id === hub.id) continue;
          const tPos = gridToIso(target.x, target.y, rot);
          ctx.beginPath();
          ctx.moveTo(hubPos.sx, hubPos.sy);
          ctx.lineTo(tPos.sx, tPos.sy);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // 2. Build / tool hover tile cursor
  if (
    opts.hoverTile &&
    opts.hoverTile.x >= 0 &&
    opts.hoverTile.y >= 0 &&
    opts.hoverTile.x < GRID_SIZE &&
    opts.hoverTile.y < GRID_SIZE
  ) {
    const { sx, sy } = gridToIso(opts.hoverTile.x, opts.hoverTile.y, rot);
    drawDiamond(ctx, sx, sy, TILE_W - 2, TILE_H - 1);
    if (opts.tool === 'build' && opts.selectedMonsterKind) {
      const mDef = MONSTER_DEFS[opts.selectedMonsterKind];
      const isWide = (mDef?.footprint || 1) === 2;
      const ok = canPlaceMonster(
        state,
        opts.selectedMonsterKind,
        opts.hoverTile.x,
        opts.hoverTile.y,
        opts.monsterSpawnConfig
      ).ok;
      ctx.fillStyle = ok ? 'rgba(122, 232, 128, 0.34)' : 'rgba(235, 92, 82, 0.4)';
      ctx.strokeStyle = ok ? (mDef?.isCalamity ? '#f0a6ff' : '#7ae880') : '#eb5c52';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      let ghostX = sx;
      let ghostY = sy;
      if (isWide) {
        const p2 = gridToIso(opts.hoverTile.x + 1, opts.hoverTile.y, rot);
        drawDiamond(ctx, p2.sx, p2.sy, TILE_W - 2, TILE_H - 1);
        ctx.fillStyle = ok ? 'rgba(122, 232, 128, 0.34)' : 'rgba(235, 92, 82, 0.4)';
        ctx.strokeStyle = ok ? '#f0a6ff' : '#eb5c52';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.stroke();
        ghostX = (sx + p2.sx) / 2;
        ghostY = (sy + p2.sy) / 2;
      }
      ctx.save();
      ctx.globalAlpha = 0.82;
      drawSprite(
        ctx,
        getMonsterSprite(
          opts.selectedMonsterKind,
          opts.monsterSpawnConfig?.weaponLevel || 1,
          opts.monsterSpawnConfig?.armorLevel || 1
        ),
        ghostX,
        ghostY,
        PIXEL_SCALE
      );
      ctx.restore();
    } else if (opts.tool === 'build' && opts.selectedBuildId) {
      const ok = canPlaceBuilding(
        state,
        opts.selectedBuildId,
        opts.hoverTile.x,
        opts.hoverTile.y,
        opts.pendingClanId
      ).ok;
      ctx.fillStyle = ok ? 'rgba(122, 232, 128, 0.34)' : 'rgba(235, 92, 82, 0.4)';
      ctx.strokeStyle = ok ? '#7ae880' : '#eb5c52';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      // Ghost pixel sprite preview!
      ctx.save();
      ctx.globalAlpha = 0.78;
      drawSprite(ctx, getBuildingSprite(opts.selectedBuildId), sx, sy, PIXEL_SCALE);
      ctx.restore();
    } else if (opts.tool === 'path') {
      const pt = PATH_THEME_MAP[opts.selectedPath || 'stone'] || PATH_THEME_MAP.stone;
      ctx.fillStyle = pt.previewFill;
      ctx.strokeStyle = pt.previewStroke;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (opts.tool === 'water') {
      ctx.fillStyle = 'rgba(72, 180, 232, 0.42)';
      ctx.strokeStyle = '#7ad4ff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (opts.tool === 'sand' || opts.tool === 'floor') {
      const fId = opts.tool === 'sand' ? 'sand' : opts.selectedFloor || 'grass';
      const ft = FLOOR_THEME_MAP[fId] || FLOOR_THEME_MAP.grass;
      ctx.fillStyle = ft.previewFill;
      ctx.strokeStyle = ft.previewStroke;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (opts.tool === 'demolish') {
      ctx.fillStyle = 'rgba(235, 92, 82, 0.35)';
      ctx.strokeStyle = '#eb5c52';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (opts.tool === 'move') {
      if (opts.heldEntity?.type === 'building') {
        const b = state.buildings.find((bb) => bb.id === opts.heldEntity?.id);
        if (b) {
          const check = canMoveBuildingTo(state, b.id, opts.hoverTile.x, opts.hoverTile.y);
          ctx.fillStyle = check.ok ? 'rgba(122, 232, 128, 0.38)' : 'rgba(235, 92, 82, 0.42)';
          ctx.strokeStyle = check.ok ? '#7ae880' : '#ff6b54';
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.save();
          ctx.globalAlpha = check.ok ? 0.86 : 0.55;
          drawSprite(ctx, getBuildingSprite(b.defId, b.mergeTier || 1), sx, sy - 6, PIXEL_SCALE);
          ctx.restore();
          ctx.fillStyle = 'rgba(20, 14, 10, 0.86)';
          const label = check.ok ? 'Clique p/ soltar aqui' : check.reason || 'Indisponível';
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(label).width + 10;
          ctx.fillRect(Math.round(sx - tw / 2), Math.round(sy + 14), Math.round(tw), 15);
          ctx.strokeStyle = check.ok ? '#7ae880' : '#ff6b54';
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(sx - tw / 2), Math.round(sy + 14), Math.round(tw), 15);
          ctx.fillStyle = check.ok ? '#c8ffca' : '#ffb8ae';
          ctx.textAlign = 'center';
          ctx.fillText(label, sx, sy + 24.5);
        }
      } else if (opts.heldEntity?.type === 'visitor') {
        const v = state.visitors.find((vv) => vv.id === opts.heldEntity?.id);
        if (v) {
          const check = canMoveVisitorTo(state, v.id, opts.hoverTile.x, opts.hoverTile.y);
          ctx.fillStyle = check.ok ? 'rgba(110, 214, 255, 0.36)' : 'rgba(235, 92, 82, 0.42)';
          ctx.strokeStyle = check.ok ? '#7fe0ff' : '#ff6b54';
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.fillStyle = 'rgba(15, 18, 22, 0.36)';
          ctx.beginPath();
          ctx.ellipse(sx, sy + 2, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          const lift = 10 + Math.sin(t * 7) * 2.5;
          ctx.save();
          ctx.globalAlpha = check.ok ? 0.94 : 0.58;
          drawSprite(
            ctx,
            getHeroSprite(v.advClass, v.race, v.cloakColor, v.skinColor, v.hairColor, v.mountLevel),
            sx,
            sy - lift,
            PIXEL_SCALE
          );
          ctx.restore();
          ctx.fillStyle = 'rgba(20, 14, 10, 0.86)';
          const label = check.ok ? `Soltar ${v.name}` : check.reason || 'Indisponível';
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(label).width + 10;
          ctx.fillRect(Math.round(sx - tw / 2), Math.round(sy + 14), Math.round(tw), 15);
          ctx.strokeStyle = check.ok ? '#7fe0ff' : '#ff6b54';
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(sx - tw / 2), Math.round(sy + 14), Math.round(tw), 15);
          ctx.fillStyle = check.ok ? '#d2f4ff' : '#ffb8ae';
          ctx.textAlign = 'center';
          ctx.fillText(label, sx, sy + 24.5);
        }
      } else {
        ctx.fillStyle = 'rgba(255, 224, 120, 0.16)';
        ctx.strokeStyle = '#ffe066';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (opts.tool === 'inspect') {
      ctx.strokeStyle = 'rgba(255, 240, 195, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // 3. Party tether dashed lines when inspecting a party member
  if (selectedPartyId) {
    const members = state.visitors.filter(
      (v) => v.partyId === selectedPartyId && v.alive && v.state !== 'IN_BUILDING' && v.state !== 'ON_QUEST'
    );
    ctx.strokeStyle = 'rgba(255, 214, 102, 0.7)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.8;
    for (let i = 1; i < members.length; i++) {
      const a = gridToIso(members[0].x, members[0].y, rot);
      const b = gridToIso(members[i].x, members[i].y, rot);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // 4. Depth-sort handcrafted pixel buildings and hero sprites together using rotated coords
  type DrawItem = { depth: number; draw: () => void };
  const items: DrawItem[] = [];

  for (const b of state.buildings) {
    const { sx, sy } = gridToIso(b.x, b.y, rot);
    if (sx < visLeft - 40 || sx > visRight + 40 || sy < visTop - 80 || sy > visBottom + 80) continue;
    const { rx, ry } = rotateGridCoords(b.x, b.y, rot);
    const isSel = opts.selectedEntity?.type === 'building' && opts.selectedEntity.id === b.id;
    const isHeld = opts.heldEntity?.type === 'building' && opts.heldEntity.id === b.id;
    const isHover = opts.hoverBuildingId === b.id && !isHeld && !opts.heldEntity;
    items.push({
      depth: rx + ry,
      draw: () => {
        const def = BUILDINGS[b.defId];
        if (isHeld) {
          ctx.save();
          ctx.setLineDash([4, 3]);
          drawDiamond(ctx, sx, sy, TILE_W - 2, TILE_H - 1);
          ctx.fillStyle = 'rgba(255, 224, 102, 0.12)';
          ctx.fill();
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }
        if (isSel) {
          drawDiamond(ctx, sx, sy, TILE_W - 2, TILE_H - 1);
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 2.6;
          ctx.stroke();
        } else if (isHover) {
          drawDiamond(ctx, sx, sy, TILE_W, TILE_H);
          ctx.fillStyle = opts.tool === 'move' ? 'rgba(130, 232, 255, 0.22)' : 'rgba(255, 228, 120, 0.22)';
          ctx.fill();
          ctx.strokeStyle = opts.tool === 'move' ? '#7fe0ff' : '#ffe87a';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Extra crisp bottom-edge underline emphasis along the diamond base
          ctx.beginPath();
          ctx.moveTo(sx - TILE_W / 2, sy);
          ctx.lineTo(sx, sy + TILE_H / 2 + 1);
          ctx.lineTo(sx + TILE_W / 2, sy);
          ctx.strokeStyle = opts.tool === 'move' ? '#c8f4ff' : '#fff7c2';
          ctx.lineWidth = 3.2;
          ctx.stroke();
        }
        if (def && !b.isOpen && !def.isSpecial && def.category !== 'decor') {
          const blink = Math.sin(t * (b.closedByEvent ? 8.5 : 5.5) + b.x) > 0;
          drawDiamond(ctx, sx, sy, TILE_W + 2, TILE_H + 1);
          ctx.fillStyle = blink ? 'rgba(235, 64, 52, 0.30)' : 'rgba(180, 40, 32, 0.08)';
          ctx.fill();
          ctx.strokeStyle = blink ? '#ffe066' : '#ff4f3d';
          ctx.lineWidth = blink ? 2.6 : 1.5;
          ctx.stroke();
        }
        if (b.raidFlash > 0) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.6, b.raidFlash * 0.45);
          drawDiamond(ctx, sx, sy, TILE_W, TILE_H);
          ctx.fillStyle = '#ffcb6b';
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        if (isHeld) ctx.globalAlpha = 0.28;
        if (b.defId === 'buraco') {
          const tileLocked = !state.tiles[b.y]?.[b.x]?.unlocked;
          drawConnectedBuracoTile(ctx, state, b.x, b.y, sx, sy, rot, tileLocked);
        } else {
          // Soft pixel shadow oval (wider for the monumental entrance gate!)
          ctx.fillStyle = 'rgba(18, 22, 12, 0.30)';
          ctx.beginPath();
          if (b.defId === 'portao_real') {
            ctx.ellipse(sx + 2, sy + 5, 48, 18, 0, 0, Math.PI * 2);
          } else {
            ctx.ellipse(sx + 2, sy + 4, 24, 11, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          drawSprite(ctx, getBuildingSprite(b.defId, b.mergeTier || 1, b.gateTheme, b.gateStyle), sx, sy, PIXEL_SCALE);
        }
        if ((b.mergeTier || 1) >= 2 && def?.category !== 'decor') {
          const mt = Math.min(4, b.mergeTier || 1);
          const badgeColor = mt === 2 ? '#8ed0f0' : mt === 3 ? '#f4c150' : '#df8cff';
          ctx.fillStyle = 'rgba(20, 14, 10, 0.85)';
          ctx.fillRect(Math.round(sx + 10), Math.round(sy - 4), 22, 11);
          ctx.strokeStyle = badgeColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(sx + 10), Math.round(sy - 4), 22, 11);
          ctx.fillStyle = badgeColor;
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`Nv${mt}`, sx + 21, sy + 4.5);
        }
        if (b.bannerColor) {
          ctx.fillStyle = '#1b140d';
          ctx.fillRect(Math.round(sx - 20), Math.round(sy - 34), 2, 16);
          ctx.fillStyle = b.bannerColor;
          ctx.fillRect(Math.round(sx - 18), Math.round(sy - 34), 9, 6);
          ctx.strokeStyle = '#f4d36e';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(Math.round(sx - 18), Math.round(sy - 34), 9, 6);
        }
        drawBuildingAnimatedOverlay(ctx, b, state, t, rot);
        ctx.restore();
        if (isHover && def) {
          const tileUnlocked = !!state.tiles[b.y]?.[b.x]?.unlocked;
          const closedTag = !b.isOpen && !def.isSpecial && def.category !== 'decor' ? ' (Fechada)' : '';
          const noPathTag =
            tileUnlocked && !def.isSpecial && def.category !== 'decor' && !hasAdjacentPath(state, b.x, b.y)
              ? ' · Sem caminho'
              : '';
          const moveTag =
            opts.tool === 'move' && b.defId !== 'portao_real'
              ? tileUnlocked
                ? ' · Mover'
                : ' · Setor bloqueado'
              : '';
          const label = `${getBuildingDisplayName(b)}${closedTag}${noPathTag}${moveTag}`;
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(label).width + 10;
          const lx = Math.round(sx - tw / 2);
          const ly = Math.round(sy + 14);
          ctx.fillStyle = 'rgba(20, 14, 10, 0.88)';
          ctx.fillRect(lx, ly, Math.round(tw), 15);
          const warn = !!closedTag || !!noPathTag || (!tileUnlocked && opts.tool === 'move');
          ctx.strokeStyle = warn ? '#ff6b54' : opts.tool === 'move' ? '#7fe0ff' : '#ffe87a';
          ctx.lineWidth = 1;
          ctx.strokeRect(lx, ly, Math.round(tw), 15);
          ctx.fillStyle = warn ? '#ffd0c7' : '#fff5cf';
          ctx.textAlign = 'center';
          ctx.fillText(label, sx, ly + 10.5);
        }
      },
    });
  }

  for (const a of state.animals || []) {
    const { sx, sy } = gridToIso(a.x, a.y, rot);
    if (sx < visLeft - 32 || sx > visRight + 32 || sy < visTop - 32 || sy > visBottom + 32) continue;
    const { rx, ry } = rotateGridCoords(a.x, a.y, rot);
    items.push({
      depth: rx + ry + 0.19,
      draw: () => {
        const sp = getAnimalSprite(a.kind, a.tier);
        const hop = a.isAquatic ? Math.sin(t * 2.8 + a.x) * 1.4 : Math.abs(Math.sin(t * 3.8 + a.x * 2)) * 1.6;
        ctx.save();
        if (a.hiddenTimer > 0) ctx.globalAlpha = 0.35;
        if (!a.isAquatic) {
          ctx.fillStyle = 'rgba(18, 22, 12, 0.25)';
          ctx.fillRect(Math.round(sx - 5), Math.round(sy - 1), 10, 3);
        }
        if (a.tier >= 2) {
          ctx.strokeStyle = a.tier >= 4 ? '#ffd86b' : a.tier === 3 ? '#ff9f43' : '#9bf07f';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(sx, sy + 1, 9, 4.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawSprite(ctx, sp, sx, sy - hop, PIXEL_SCALE * 0.9, a.facing < 0);
        if (a.tier >= 2 && a.hiddenTimer <= 0) {
          ctx.fillStyle = '#ffd86b';
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('★'.repeat(Math.min(3, a.tier - 1)), sx, sy - 20 - hop);
        }
        ctx.restore();
      },
    });
  }

  for (const m of state.monsters) {
    if (m.respawnTimer > 0) continue;
    const { sx, sy } = gridToIso(m.x, m.y, rot);
    if (sx < visLeft - 40 || sx > visRight + 40 || sy < visTop - 60 || sy > visBottom + 60) continue;
    const { rx, ry } = rotateGridCoords(m.x, m.y, rot);
    const isSel =
      (opts.selectedEntity?.type === 'monster' && opts.selectedEntity.id === m.id) ||
      opts.hoverMonsterId === m.id;
    items.push({
      depth: rx + ry + 0.22,
      draw: () => drawMonster(ctx, m, t, isSel, rot),
    });
  }

  // 4b. Colossal ancient sea-monster turtles swimming around the outer ocean ring
  const hasTower = state.buildings.some((b) => b.defId === 'torre_linguistica' && b.isOpen);
  for (const turtle of state.turtles || []) {
    if (turtle.status === 'gone') continue;
    const { sx, sy } = gridToIso(turtle.x, turtle.y, rot);
    if (sx < visLeft - 360 || sx > visRight + 360 || sy < visTop - 260 || sy > visBottom + 260) continue;
    const { rx, ry } = rotateGridCoords(turtle.x, turtle.y, rot);
    const isHov = opts.hoverTurtleId === turtle.id;
    items.push({
      depth: rx + ry + 0.12,
      draw: () => drawColossalTurtle(ctx, turtle, t, seaUnlocked, hasTower, isHov, rot),
    });
  }

  for (const v of state.visitors) {
    if (!v.alive || v.state === 'IN_BUILDING' || v.state === 'ON_QUEST') continue;
    const { rx, ry } = rotateGridCoords(v.x, v.y, rot);
    const isHeld = opts.heldEntity?.type === 'visitor' && opts.heldEntity.id === v.id;
    const isSel =
      (opts.selectedEntity?.type === 'visitor' && opts.selectedEntity.id === v.id) ||
      (opts.hoverVisitorId === v.id && !isHeld);
    const isSameParty = !!selectedPartyId && v.partyId === selectedPartyId;
    const onShell = !!v.onTurtleId;
    const shellOff =
      onShell && typeof v.turtleSlotIndex === 'number'
        ? getTurtleShellCellOffset(v.turtleSlotIndex)
        : null;
    items.push({
      depth: rx + ry + (onShell ? 0.65 : 0.28),
      draw: () => {
        ctx.save();
        if (shellOff) ctx.translate(shellOff.dx, shellOff.dy);
        else if (onShell) ctx.translate(0, SHELL_TERRACE_OFFSET_Y);
        if (isHeld) {
          ctx.globalAlpha = 0.25;
          drawVisitor(ctx, v, t, false, isSameParty, rot);
        } else {
          drawVisitor(ctx, v, t, isSel, isSameParty, rot);
        }
        ctx.restore();
      },
    });
  }

  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) {
    it.draw();
  }

  // 5. Expansion sector parchment signposts
  for (const sector of state.sectors) {
    if (sector.unlocked) continue;
    const avail = isSectorAvailable(state, sector);
    const hovered =
      (opts.selectedEntity?.type === 'sector' && opts.selectedEntity.id === sector.id) ||
      (opts.hoverTile &&
        opts.hoverTile.x >= sector.minX &&
        opts.hoverTile.x <= sector.maxX &&
        opts.hoverTile.y >= sector.minY &&
        opts.hoverTile.y <= sector.maxY);

    if (opts.tool !== 'expand' && !hovered) continue;

    const midX = (sector.minX + sector.maxX) / 2;
    const midY = (sector.minY + sector.maxY) / 2;
    const { sx, sy } = gridToIso(midX, midY, rot);
    const cost = getSectorCost(sector, state.difficulty);

    const bw = 132;
    const bh = 38;
    ctx.fillStyle = '#1b140d';
    ctx.fillRect(Math.round(sx - bw / 2 - 2), Math.round(sy - bh / 2 - 2), bw + 4, bh + 4);
    ctx.fillStyle = avail ? '#2c2116' : '#1f1b17';
    ctx.fillRect(Math.round(sx - bw / 2), Math.round(sy - bh / 2), bw, bh);
    ctx.strokeStyle = avail ? '#e0b85a' : '#6e6558';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(sx - bw / 2), Math.round(sy - bh / 2), bw, bh);

    ctx.fillStyle = '#f5e8cc';
    ctx.font = '700 10px "Cinzel", serif';
    ctx.textAlign = 'center';
    ctx.fillText(sector.name, sx, sy - 4);
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = avail ? '#f2cc6c' : '#a89f8d';
    ctx.fillText(
      avail ? `${cost.gold}o · ${cost.materials}m · ${cost.essence}e` : 'Expanda vizinho antes',
      sx,
      sy + 11
    );
  }

  // 6. Crisp square pixel particles (embers, smoke, slime, sparkles, spirits)
  for (const p of state.particles) {
    const { sx, sy } = gridToIso(p.x, p.y, rot);
    const ps = Math.max(2, Math.round(p.size) * 1.1);
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(sx - ps / 2), Math.round(sy - p.z - ps / 2), ps, ps);
    ctx.restore();
  }

  // 7. Consistent daylight lighting (seasons & day/night darkening disabled)

  // 7.5 Arcane Lightning Strike Beams!
  for (const fx of state.lightningEffects || []) {
    const { sx, sy } = gridToIso(fx.x, fx.y, rot);
    const alpha = Math.max(0, 1 - fx.life / fx.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    const color = fx.missed ? '#94a3b8' : fx.crit ? '#fde047' : '#7dd3fc';
    // Sky bolt zigzag
    ctx.strokeStyle = color;
    ctx.lineWidth = fx.crit ? 5 : 3.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(sx + Math.sin(fx.life * 40) * 8, sy - 220);
    ctx.lineTo(sx - 12, sy - 150);
    ctx.lineTo(sx + 10, sy - 95);
    ctx.lineTo(sx - 8, sy - 42);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    // Bright inner core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = fx.crit ? 2.2 : 1.5;
    ctx.stroke();
    // Ground impact ring
    ctx.beginPath();
    ctx.ellipse(sx, sy, 18 + fx.life * 50, 9 + fx.life * 22, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // 8. Crisp floating feedback text
  for (const ft of state.floatingTexts) {
    const { sx, sy } = gridToIso(ft.x, ft.y, rot);
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#18100a';
    ctx.fillText(ft.text, Math.round(sx + 1), Math.round(sy - ft.z + 1));
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, Math.round(sx), Math.round(sy - ft.z));
    ctx.restore();
  }

  ctx.restore();
}

export function pickEntityAtScreen(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  cam: Camera,
  state: GameState
): {
  visitor: Visitor | null;
  monster: MonsterUnit | null;
  building: BuildingInstance | null;
  turtle: GiantTurtle | null;
  tile: { x: number; y: number };
} {
  const px = (clientX - rect.left - rect.width / 2) / cam.zoom + cam.x;
  const py = (clientY - rect.top - rect.height / 2) / cam.zoom + cam.y;
  const rot: MapRotation = cam.rotation || 0;

  // 0. Colossal ancient sea-monster turtles in the outer ocean ring (generous elliptical hitbox)
  let closestTurtle: GiantTurtle | null = null;
  let closestTurtleDist = Infinity;
  for (const turtle of state.turtles || []) {
    if (turtle.status === 'gone' || turtle.status === 'sinking') continue;
    const ts = turtle.scale ?? 1.0;
    const { sx, sy } = gridToIso(turtle.x, turtle.y, rot);
    const nx = (px - sx) / (270 * ts);
    const ny = (py - (sy - 10 * ts)) / (145 * ts);
    const ellip = nx * nx + ny * ny;
    if (ellip <= 1.0 && ellip < closestTurtleDist) {
      closestTurtleDist = ellip;
      closestTurtle = turtle;
    }
  }

  // 1. Alive visible visitors (generous clickable hitbox)
  let closestV: Visitor | null = null;
  let closestDist = 26;
  for (const v of state.visitors) {
    if (!v.alive || v.state === 'IN_BUILDING' || v.state === 'ON_QUEST') continue;
    const { sx, sy } = gridToIso(v.x, v.y, rot);
    const d = Math.hypot(px - sx, py - (sy - 16));
    if (d < closestDist) {
      closestDist = d;
      closestV = v;
    }
  }

  // 1b. Active visible monsters (generous clickable hitbox, expanded for 2-tile Calamity bosses)
  let closestM: MonsterUnit | null = null;
  let closestMDist = 54;
  for (const m of state.monsters) {
    if (m.respawnTimer > 0) continue;
    const isWide = (m.footprint || 1) === 2;
    const m1 = gridToIso(m.x, m.y, rot);
    const m2 = isWide ? gridToIso(m.x + 1, m.y, rot) : m1;
    const sx = isWide ? (m1.sx + m2.sx) / 2 : m1.sx;
    const sy = isWide ? (m1.sy + m2.sy) / 2 : m1.sy;
    const maxHit = isWide ? 54 : 32;
    const d = Math.hypot(px - sx, py - (sy - (isWide ? 34 : 14)));
    if (d < maxHit && d < closestMDist) {
      closestMDist = d;
      closestM = m;
    }
  }

  // 2. Check exact tile footprint first (so clicking anywhere in a building's space selects it!)
  const tile = screenToGrid(clientX, clientY, rect, cam);
  const tObj = state.tiles[tile.y]?.[tile.x];
  const tileBuilding = tObj?.buildingId
    ? state.buildings.find((b) => b.id === tObj.buildingId) || null
    : null;
  const tileDef = tileBuilding ? BUILDINGS[tileBuilding.defId] : null;
  const tileIsInteractive = !!tileBuilding && !!tileDef && tileDef.category !== 'decor';

  // 3. Check front-to-back pixel sprite bounding boxes, prioritizing interactive buildings over decorative trees!
  let interactiveSpriteHit: BuildingInstance | null = null;
  let bestInteractiveDepth = -Infinity;
  let decorSpriteHit: BuildingInstance | null = null;
  let bestDecorDepth = -Infinity;
  for (const b of state.buildings) {
    const def = BUILDINGS[b.defId];
    if (!def) continue;
    const sp = getBuildingSprite(b.defId, b.mergeTier || 1, b.gateTheme, b.gateStyle);
    const { sx, sy } = gridToIso(b.x, b.y, rot);
    const left = sx - sp.anchorX * PIXEL_SCALE;
    const right = left + sp.w * PIXEL_SCALE;
    const top = sy - sp.anchorY * PIXEL_SCALE;
    const bottom = top + sp.h * PIXEL_SCALE;
    // Slightly tighter box for decor trees so they don't steal clicks from neighbors
    const pad = def.category === 'decor' ? 6 : 1;
    if (px >= left + pad && px <= right - pad && py >= top + pad && py <= bottom - pad) {
      const { rx, ry } = rotateGridCoords(b.x, b.y, rot);
      const depth = rx + ry;
      if (def.category === 'decor') {
        if (depth > bestDecorDepth) {
          bestDecorDepth = depth;
          decorSpriteHit = b;
        }
      } else {
        if (depth > bestInteractiveDepth) {
          bestInteractiveDepth = depth;
          interactiveSpriteHit = b;
        }
      }
    }
  }

  let building: BuildingInstance | null = null;
  if (tileIsInteractive) {
    // Exact tile space of an interactive building ALWAYS wins over overlapping trees!
    building = tileBuilding;
  } else if (interactiveSpriteHit) {
    // Clicking upper walls/roof of an interactive building still selects it cleanly
    building = interactiveSpriteHit;
  } else if (tileBuilding) {
    // Decorative building occupying this exact tile
    building = tileBuilding;
  } else if (decorSpriteHit) {
    // Fallback to decorative sprite hit
    building = decorSpriteHit;
  }

  return { visitor: closestV, monster: closestM, building, turtle: closestTurtle, tile };
}
