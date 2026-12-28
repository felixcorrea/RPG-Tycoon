import React, { useEffect, useRef } from 'react';
import { getBuildingSprite, getHeroSprite, getMonsterSprite } from '../game/pixelSprites';
import { AdventurerClass, MonsterKind, Race } from '../game/types';

interface BuildingThumbProps {
  defId: string;
  size?: number;
  className?: string;
}

export const BuildingSpriteThumb: React.FC<BuildingThumbProps> = ({
  defId,
  size = 44,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sp = getBuildingSprite(defId);
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min((size - 4) / sp.w, (size - 4) / sp.h);
    const dw = Math.round(sp.w * scale);
    const dh = Math.round(sp.h * scale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round(size - dh - 2);
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
  }, [defId, size]);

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
}

export const MonsterSpriteThumb: React.FC<MonsterThumbProps> = ({
  kind,
  weaponLevel = 1,
  armorLevel = 1,
  size = 44,
  className = '',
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
    ctx.imageSmoothingEnabled = false;
    const scale = Math.max(1, Math.min((size - 4) / sp.w, (size - 4) / sp.h));
    const dw = Math.round(sp.w * scale);
    const dh = Math.round(sp.h * scale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round(size - dh - 2);
    ctx.drawImage(sp.canvas, dx, dy, dw, dh);
  }, [kind, weaponLevel, armorLevel, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`shrink-0 ${className}`}
    />
  );
};
