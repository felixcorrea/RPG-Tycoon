import React from 'react';
import { DIFFICULTIES } from '../game/catalog';
import { Difficulty } from '../game/types';

interface TitleScreenProps {
  difficulty: Difficulty;
  hasSave: boolean;
  onSelectDifficulty: (d: Difficulty) => void;
  onStartNew: () => void;
  onContinue: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  difficulty,
  hasSave,
  onSelectDifficulty,
  onStartNew,
  onContinue,
}) => {
  const difficulties: Difficulty[] = ['easy', 'normal', 'hard'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
      <div className="wood-panel max-w-xl w-full p-7 md:p-8 text-center">
        <p className="text-xs tracking-[0.2em] text-amber-300/90 font-medium">
          Simulador Medieval de Parque de Aventureiros
        </p>
        <h1
          className="font-display text-3xl md:text-4xl font-bold text-[#f7e6bd] mt-2"
          style={{ textWrap: 'balance' }}
        >
          Cidadela dos Heróis
        </h1>
        <p className="text-sm text-[#d4c4a6] leading-relaxed mt-3 max-w-md mx-auto">
          Construa acampamentos, lojas, arenas, bibliotecas arcanas, templos de ressurreição e masmorras progressivas para aprendizes, bandos e lendas vivas.
        </p>

        <div className="mt-6 text-left">
          <div className="text-xs text-[#cbb893] mb-2 text-center">
            Escolha a dificuldade e a escassez de recursos
          </div>
          <div className="grid grid-cols-3 gap-2">
            {difficulties.map((d) => {
              const cfg = DIFFICULTIES[d];
              const active = difficulty === d;
              return (
                <button
                  key={d}
                  onClick={() => onSelectDifficulty(d)}
                  className={`p-3 border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-800/70 border-amber-400 text-[#fff5dc]'
                      : 'bg-black/30 border-amber-500/20 text-[#d8c8a8] hover:bg-white/5'
                  }`}
                >
                  <div className="font-display font-semibold text-sm">{cfg.label}</div>
                  <div className="text-[11px] text-[#cbb895] mt-1 font-mono-num">
                    {cfg.starting.gold}o · {cfg.starting.materials}m · {cfg.starting.essence}e
                  </div>
                  <div className="text-[10.5px] text-amber-200/80 mt-0.5">
                    Recursos: {cfg.resourceScarcityLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          {hasSave && (
            <button
              onClick={onContinue}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Continuar Parque
            </button>
          )}
          <button
            onClick={onStartNew}
            className="w-full sm:w-auto px-7 py-2.5 bg-amber-600 hover:bg-amber-500 text-[#1a130b] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            {hasSave ? 'Novo Parque' : 'Iniciar Parque'}
          </button>
        </div>

        <div className="mt-5 pt-4 border-t border-amber-500/15 flex items-center justify-center gap-3 text-[11px] text-[#b8a789]">
          <span>Arraste para mover câmera</span>
          <span aria-hidden="true">·</span>
          <span>Roda do mouse dá zoom</span>
          <span aria-hidden="true">·</span>
          <span>Espaço pausa</span>
        </div>
      </div>
    </div>
  );
};
