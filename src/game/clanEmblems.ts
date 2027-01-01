import { ClanEmblemId } from './types';

export interface ClanEmblemDef {
  id: ClanEmblemId;
  label: string;
}

export const CLAN_EMBLEMS: ClanEmblemDef[] = [
  { id: 'wolf', label: 'Lobo' },
  { id: 'lion', label: 'Leão' },
  { id: 'bear', label: 'Urso' },
  { id: 'eagle', label: 'Águia' },
  { id: 'stag', label: 'Cervo' },
  { id: 'fox', label: 'Raposa' },
  { id: 'serpent', label: 'Serpente' },
  { id: 'dragon', label: 'Dragão' },
  { id: 'owl', label: 'Coruja' },
  { id: 'boar', label: 'Javali' },
];

export const CLAN_COLOR_SWATCHES: string[] = [
  '#c93c3c', // Carmesim
  '#2d6ec9', // Safira
  '#2f8f54', // Esmeralda
  '#d49a24', // Ouro Velho
  '#7d47c2', // Púrpura
  '#c96a26', // Âmbar
  '#27969e', // Turquesa
  '#b53b7e', // Magenta
  '#4e5d6c', // Ardósia
  '#6c8a2c', // Musgo
];

/**
 * Simplified crisp 16x16 heraldic silhouette paths (in normalized -8..8 coordinate space)
 * so the exact same animal emblem renders on both HTML Canvas flags and SVG UI badges!
 */
export const CLAN_EMBLEM_SVG_PATHS: Record<ClanEmblemId, string> = {
  // Wolf head profile with pointed ears
  wolf: 'M12 3 L10 7 L7 5 L5 10 L7 14 L5 16 L8 17 L10 21 L12 19 L14 21 L16 17 L19 16 L17 14 L19 10 L17 5 L14 7 Z',
  // Lion mane & fierce crest
  lion: 'M12 2 L15 4 L19 4 L19 8 L22 11 L19 14 L20 18 L16 19 L12 22 L8 19 L4 18 L5 14 L2 11 L5 8 L5 4 L9 4 Z M9 10 L11 10 L11 12 L9 12 Z M13 10 L15 10 L15 12 L13 12 Z M10 15 L14 15 L12 17 Z',
  // Bear sturdy head with round ears
  bear: 'M6 4 A3 3 0 0 1 10 6 L14 6 A3 3 0 0 1 18 4 A3 3 0 0 1 19 9 L20 13 C20 18 16 21 12 21 C8 21 4 18 4 13 L5 9 A3 3 0 0 1 6 4 Z M9 11 A1 1 0 1 0 9 13 A1 1 0 1 0 9 11 Z M15 11 A1 1 0 1 0 15 13 A1 1 0 1 0 15 11 Z M10 15 L14 15 L12 17 Z',
  // Eagle wings spread wide
  eagle: 'M12 4 L14 7 L22 5 L19 10 L21 13 L15 13 L14 19 L12 21 L10 19 L9 13 L3 13 L5 10 L2 5 L10 7 Z',
  // Stag head with branching antlers
  stag: 'M4 3 L7 7 L9 4 L9 9 L12 10 L15 9 L15 4 L17 7 L20 3 L19 8 L16 12 L15 17 L12 21 L9 17 L8 12 L5 8 Z',
  // Fox sleek pointed snout & tall ears
  fox: 'M5 3 L10 9 L14 9 L19 3 L19 12 L15 18 L12 21 L9 18 L5 12 Z M8.5 11.5 L10.5 12.5 L8.5 13.5 Z M15.5 11.5 L13.5 12.5 L15.5 13.5 Z',
  // Coiled serpent
  serpent: 'M15 4 C19 4 20 8 16 10 L9 12 C6 13 6 17 11 17 L16 17 C18 17 19 20 14 21 C8 21 4 19 4 14 C4 9 8 8 13 7 C15 6.5 15 5.5 13 5.5 L9 6 L10 3.5 Z',
  // Dragon horned head silhouette
  dragon: 'M6 3 L10 7 L14 7 L18 3 L17 8 L21 11 L17 14 L18 18 L14 17 L12 21 L10 17 L6 18 L7 14 L3 11 L7 8 Z M9.5 11 L11 12 L9 12.5 Z M14.5 11 L13 12 L15 12.5 Z',
  // Owl silhouette with brow tufts
  owl: 'M7 3 L10 6 L14 6 L17 3 L18 9 C19 14 17 20 12 21 C7 20 5 14 6 9 Z M9.5 10 A1.5 1.5 0 1 0 9.5 13 A1.5 1.5 0 1 0 9.5 10 Z M14.5 10 A1.5 1.5 0 1 0 14.5 13 A1.5 1.5 0 1 0 14.5 10 Z M11 14 L13 14 L12 16 Z',
  // Boar head with tusks
  boar: 'M6 5 L9 7 L15 7 L18 5 L20 10 L18 14 L21 15 L18 18 L15 17 L12 20 L9 17 L6 18 L3 15 L6 14 L4 10 Z M10 13 L14 13 L14 15 L10 15 Z',
};

/** Compact pixel-friendly canvas draw for flags/crests above dungeons and clan halls */
export function drawClanEmblemOnCanvas(
  ctx: CanvasRenderingContext2D,
  emblem: ClanEmblemId,
  cx: number,
  cy: number,
  size: number,
  fgColor = '#fff6e0'
) {
  const s = size / 2;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.fillStyle = fgColor;

  switch (emblem) {
    case 'wolf':
      ctx.beginPath();
      ctx.moveTo(-s * 0.65, -s * 0.85);
      ctx.lineTo(-s * 0.15, -s * 0.35);
      ctx.lineTo(s * 0.15, -s * 0.35);
      ctx.lineTo(s * 0.65, -s * 0.85);
      ctx.lineTo(s * 0.72, s * 0.15);
      ctx.lineTo(0, s * 0.85);
      ctx.lineTo(-s * 0.72, s * 0.15);
      ctx.closePath();
      ctx.fill();
      break;
    case 'lion':
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(-s * 0.28, -s * 0.18, s * 0.18, s * 0.18);
      ctx.fillRect(s * 0.1, -s * 0.18, s * 0.18, s * 0.18);
      break;
    case 'bear':
      ctx.beginPath();
      ctx.arc(-s * 0.45, -s * 0.55, s * 0.26, 0, Math.PI * 2);
      ctx.arc(s * 0.45, -s * 0.55, s * 0.26, 0, Math.PI * 2);
      ctx.arc(0, s * 0.08, s * 0.62, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'eagle':
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.78);
      ctx.lineTo(s * 0.28, -s * 0.2);
      ctx.lineTo(s * 0.92, -s * 0.45);
      ctx.lineTo(s * 0.5, s * 0.15);
      ctx.lineTo(0, s * 0.8);
      ctx.lineTo(-s * 0.5, s * 0.15);
      ctx.lineTo(-s * 0.92, -s * 0.45);
      ctx.lineTo(-s * 0.28, -s * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'stag':
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, -s * 0.82);
      ctx.lineTo(-s * 0.25, -s * 0.2);
      ctx.lineTo(s * 0.25, -s * 0.2);
      ctx.lineTo(s * 0.8, -s * 0.82);
      ctx.lineTo(s * 0.42, s * 0.2);
      ctx.lineTo(0, s * 0.85);
      ctx.lineTo(-s * 0.42, s * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'fox':
      ctx.beginPath();
      ctx.moveTo(-s * 0.75, -s * 0.82);
      ctx.lineTo(-s * 0.15, -s * 0.25);
      ctx.lineTo(s * 0.15, -s * 0.25);
      ctx.lineTo(s * 0.75, -s * 0.82);
      ctx.lineTo(s * 0.55, s * 0.2);
      ctx.lineTo(0, s * 0.86);
      ctx.lineTo(-s * 0.55, s * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'serpent':
      ctx.lineWidth = Math.max(1.5, size * 0.2);
      ctx.strokeStyle = fgColor;
      ctx.beginPath();
      ctx.moveTo(s * 0.45, -s * 0.65);
      ctx.bezierCurveTo(-s * 0.85, -s * 0.45, s * 0.85, s * 0.25, -s * 0.45, s * 0.68);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.45, -s * 0.65, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'dragon':
      ctx.beginPath();
      ctx.moveTo(-s * 0.65, -s * 0.88);
      ctx.lineTo(-s * 0.12, -s * 0.35);
      ctx.lineTo(s * 0.12, -s * 0.35);
      ctx.lineTo(s * 0.65, -s * 0.88);
      ctx.lineTo(s * 0.82, -s * 0.1);
      ctx.lineTo(s * 0.45, s * 0.35);
      ctx.lineTo(0, s * 0.88);
      ctx.lineTo(-s * 0.45, s * 0.35);
      ctx.lineTo(-s * 0.82, -s * 0.1);
      ctx.closePath();
      ctx.fill();
      break;
    case 'owl':
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, -s * 0.78);
      ctx.lineTo(-s * 0.18, -s * 0.45);
      ctx.lineTo(s * 0.18, -s * 0.45);
      ctx.lineTo(s * 0.55, -s * 0.78);
      ctx.quadraticCurveTo(s * 0.68, s * 0.35, 0, s * 0.84);
      ctx.quadraticCurveTo(-s * 0.68, s * 0.35, -s * 0.55, -s * 0.78);
      ctx.fill();
      break;
    case 'boar':
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, -s * 0.5);
      ctx.lineTo(s * 0.72, -s * 0.5);
      ctx.lineTo(s * 0.88, s * 0.2);
      ctx.lineTo(0, s * 0.82);
      ctx.lineTo(-s * 0.88, s * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
  }
  ctx.restore();
}
