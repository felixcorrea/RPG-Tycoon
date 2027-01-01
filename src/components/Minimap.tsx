import React, { useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Minimize2 } from 'lucide-react';
import { BUILDINGS, FACTIONS, GRID_SIZE, PATH_THEME_MAP } from '../game/catalog';
import { GameState } from '../game/types';

interface MinimapProps {
  gameState: GameState;
  onJumpToGrid: (gx: number, gy: number) => void;
}

const SIZE = 144;
const CELL = SIZE / GRID_SIZE;

export const Minimap: React.FC<MinimapProps> = ({ gameState, onJumpToGrid }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = () => {
      ctx.fillStyle = '#18140f';
      ctx.fillRect(0, 0, SIZE, SIZE);

      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const t = gameState.tiles[y][x];
          if (!t.unlocked) {
            ctx.fillStyle =
              t.terrain === 'water'
                ? '#1a2f42'
                : t.terrain === 'sand'
                ? '#4c4028'
                : t.terrain === 'snow'
                ? '#526273'
                : t.terrain === 'swamp'
                ? '#1f261b'
                : t.terrain === 'dirt'
                ? '#3b2d1f'
                : t.terrain === 'ash'
                ? '#1e1b20'
                : t.terrain === 'mystic'
                ? '#27213d'
                : t.terrain === 'jungle'
                ? '#182b1c'
                : '#1f2b1c';
          } else if (t.hasPath || t.isBridge) {
            ctx.fillStyle = t.isBridge
              ? '#9c6c3b'
              : (PATH_THEME_MAP[t.pathStyle || 'stone']?.minimap || '#b9a074');
          } else if (t.terrain === 'water') {
            ctx.fillStyle = '#3c8dc4';
          } else if (t.terrain === 'sand') {
            ctx.fillStyle = '#d4b26a';
          } else if (t.terrain === 'snow') {
            ctx.fillStyle = '#dcebf5';
          } else if (t.terrain === 'swamp') {
            ctx.fillStyle = '#4f6340';
          } else if (t.terrain === 'dirt') {
            ctx.fillStyle = '#8f6943';
          } else if (t.terrain === 'ash') {
            ctx.fillStyle = '#49424d';
          } else if (t.terrain === 'mystic') {
            ctx.fillStyle = '#5c5294';
          } else if (t.terrain === 'jungle') {
            ctx.fillStyle = '#32733f';
          } else if (t.terrain === 'meadow') {
            ctx.fillStyle = '#5f9446';
          } else {
            ctx.fillStyle = '#4e7d3b';
          }
          ctx.fillRect(x * CELL, y * CELL, Math.ceil(CELL), Math.ceil(CELL));
        }
      }

      // Buildings (closed non-decor blink red!)
      const blink = Math.sin(performance.now() * 0.008) > 0;
      for (const b of gameState.buildings) {
        const def = BUILDINGS[b.defId];
        if (!def) continue;
        if (b.defId === 'buraco') {
          ctx.fillStyle = '#18100a';
        } else if (def.category === 'decor') {
          ctx.fillStyle = '#2d4d23';
        } else if (!b.isOpen && !def.isSpecial) {
          ctx.fillStyle = blink ? '#ffea6b' : '#ff4438';
        } else if (def.category === 'dungeon') {
          ctx.fillStyle = '#d9483b';
        } else if (def.category === 'temple') {
          ctx.fillStyle = '#7dd3fc';
        } else if (def.category === 'resource') {
          ctx.fillStyle = '#eab308';
        } else {
          ctx.fillStyle = '#f5e1b5';
        }
        const s = def.category === 'decor' ? CELL : Math.max(CELL * 1.4, 3);
        ctx.fillRect(b.x * CELL - (s - CELL) / 2, b.y * CELL - (s - CELL) / 2, s, s);
      }

      // Monsters (crimson / purple calamity)
      for (const m of gameState.monsters) {
        if (m.respawnTimer > 0) continue;
        ctx.fillStyle = m.isCalamity ? '#e879f9' : '#ff3b30';
        ctx.fillRect(m.x * CELL - 1.5, m.y * CELL - 1.5, 4, 4);
      }

      // Heroes colored by faction!
      for (const v of gameState.visitors) {
        if (!v.alive || v.state === 'ON_QUEST' || v.state === 'IN_BUILDING') continue;
        ctx.fillStyle = v.faction ? FACTIONS[v.faction].color : '#ffffff';
        ctx.fillRect(v.x * CELL - 1, v.y * CELL - 1, 2.5, 2.5);
      }

      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [gameState, collapsed]);

  const handleClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const gx = ((e.clientX - rect.left) / rect.width) * GRID_SIZE;
    const gy = ((e.clientY - rect.top) / rect.height) * GRID_SIZE;
    onJumpToGrid(gx, gy);
  };

  if (collapsed) {
    return (
      <button
        onClick={() => setCollapsed(false)}
        title="Abrir minimapa"
        className="pointer-events-auto wood-panel p-2 text-[#f2dfb4] hover:text-amber-200 cursor-pointer flex items-center gap-1.5 text-[11px] font-semibold"
      >
        <MapIcon className="w-4 h-4" />
        <span>Mapa</span>
      </button>
    );
  }

  return (
    <div className="pointer-events-auto wood-panel p-1.5 flex flex-col gap-1">
      <div className="flex items-center justify-between px-1 text-[10px] font-display font-bold text-[#f2dfb4]">
        <span>Minimapa</span>
        <button
          onClick={() => setCollapsed(true)}
          title="Minimizar minimapa"
          className="hover:text-amber-300 cursor-pointer"
        >
          <Minimize2 className="w-3 h-3" />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        onPointerDown={(e) => {
          e.stopPropagation();
          handleClick(e);
        }}
        className="block border border-amber-500/35 cursor-crosshair pixelated"
      />
      <div className="flex items-center justify-between px-0.5 text-[8.5px] text-[#cbb893]">
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 bg-[#eab308]" />Alv
          <span className="inline-block w-1.5 h-1.5 bg-[#a855f7] ml-1" />Som
          <span className="inline-block w-1.5 h-1.5 bg-[#22c55e] ml-1" />Mata
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 bg-[#ff3b30]" />M
        </span>
      </div>
    </div>
  );
};
