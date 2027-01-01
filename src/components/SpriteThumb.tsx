import React, { useEffect, useRef } from 'react';
import { getBuildingSprite, getHeroSprite, getMonsterSprite, getTerrainSprite } from '../game/pixelSprites';
import { AdventurerClass, GateArchStyle, GateThemeId, MonsterKind, Race } from '../game/types';

interface BuildingThumbProps {
  defId: string;
  size?: number;
  className?: string;
  bannerColor?: string;
  mergeTier?: number;
  gateTheme?: GateThemeId;
  gateStyle?: GateArchStyle;
}

export const BuildingSpriteThumb: React.FC<BuildingThumbProps> = ({
  defId,
  size = 44,
  className = '',
  bannerColor,
  mergeTier = 1,
  gateTheme,
  gateStyle,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sp = getBuildingSprite(defId, mergeTier, gateTheme, gateStyle);
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min((size - 6) / sp.w, (size - 6) / sp.h);
    const dw = Math.round(sp.w * scale);
    const dh = Math.round(sp.h * scale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round(size - dh - 3);
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
    if (bannerColor) {
      ctx.fillStyle = '#1b140d';
      ctx.fillRect(6, 6, 3, Math.round(size * 0.26));
      ctx.fillStyle = bannerColor;
      ctx.fillRect(9, 6, Math.round(size * 0.18), Math.round(size * 0.11));
      ctx.strokeStyle = '#f4d36e';
      ctx.lineWidth = 1;
      ctx.strokeRect(9, 6, Math.round(size * 0.18), Math.round(size * 0.11));
    }
  }, [defId, size, bannerColor, mergeTier, gateTheme, gateStyle]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 ${className}`}
    />
  );
};

interface TerrainThumbProps {
  kind: string;
  size?: number;
  className?: string;
}

export const TerrainSpriteThumb: React.FC<TerrainThumbProps> = ({
  kind,
  size = 40,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sp = getTerrainSprite(kind);
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min((size - 2) / sp.w, (size - 2) / sp.h);
    const dw = Math.round(sp.w * scale);
    const dh = Math.round(sp.h * scale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round((size - dh) / 2);
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
  }, [kind, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 ${className}`}
    />
  );
};

interface HeroThumbProps {
  advClass: AdventurerClass;
  race: Race;
  cloakColor: string;
  skinColor: string;
  hairColor: string;
  mountLevel: number;
  size?: number;
  className?: string;
}

export const HeroSpriteThumb: React.FC<HeroThumbProps> = ({
  advClass,
  race,
  cloakColor,
  skinColor,
  hairColor,
  mountLevel,
  size = 52,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sp = getHeroSprite(advClass, race, cloakColor, skinColor, hairColor, mountLevel);
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    const scale = Math.max(1, Math.floor((size - 4) / Math.max(sp.w, sp.h)));
    const dw = sp.w * scale;
    const dh = sp.h * scale;
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round(size - dh - 2);
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
  }, [advClass, race, cloakColor, skinColor, hairColor, mountLevel, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 ${className}`}
    />
  );
};

interface MonsterThumbProps {
  kind: MonsterKind;
  weaponLevel?: number;
  armorLevel?: number;
  size?: number;
  className?: string;
  tintColor?: string;
}

export const MonsterSpriteThumb: React.FC<MonsterThumbProps> = ({
  kind,
  weaponLevel = 1,
  armorLevel = 1,
  size = 44,
  className = '',
  tintColor,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sp = getMonsterSprite(kind, weaponLevel, armorLevel);
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    if (tintColor) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = tintColor;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2 + 4, size * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.imageSmoothingEnabled = false;
    const scale = Math.max(1, Math.min((size - 4) / sp.w, (size - 4) / sp.h));
    const dw = Math.round(sp.w * scale);
    const dh = Math.round(sp.h * scale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round(size - dh - 2);
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
  }, [kind, weaponLevel, armorLevel, size, tintColor]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 ${className}`}
    />
  );
};
