import React from 'react';
import {
  AlertTriangle,
  Crown,
  Frown,
  Lightbulb,
  Meh,
  Smile,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { computeParkRatingReport } from '../game/engine';
import { GameState } from '../game/types';

interface ParkRatingModalProps {
  open: boolean;
  gameState: GameState;
  onClose: () => void;
}

export const ParkRatingModal: React.FC<ParkRatingModalProps> = ({
  open,
  gameState,
  onClose,
}) => {
  if (!open) return null;

  const report = computeParkRatingReport(gameState);
  const ratingTone =
    report.average >= 68
      ? 'text-emerald-300 border-emerald-400/60 bg-emerald-950/50'
      : report.average >= 45
      ? 'text-amber-300 border-amber-400/60 bg-amber-950/50'
      : 'text-rose-300 border-rose-400/60 bg-rose-950/50';

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="wood-panel w-full max-w-[520px] max-h-[90dvh] overflow-y-auto p-3.5 sm:p-4 border-2 border-amber-500/60 text-[#f3e3c3] shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-500/25 pb-2">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#f4d996] leading-tight">
                Avaliação do Parque
              </h2>
              <p className="text-[11px] text-[#c9b48d]">
                Média das impressões dos {report.totalAlive} aventureiro{report.totalAlive === 1 ? '' : 's'} vivos
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            title="Fechar"
            className="p-1 text-[#cbb996] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Score & Mood Breakdown */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className={`p-2 border ${ratingTone}`}>
            <div className="text-[10px] uppercase tracking-wide opacity-80">Média</div>
            <div className="font-mono-num text-2xl font-black">{report.average}%</div>
          </div>
          <div className="p-2 border border-emerald-500/35 bg-emerald-950/35">
            <div className="flex items-center justify-center gap-1 text-[10px] text-emerald-300">
              <Smile className="w-3.5 h-3.5" /> Satisfeitos
            </div>
            <div className="font-mono-num text-xl font-bold text-emerald-200">
              {report.satisfiedCount}
            </div>
          </div>
          <div className="p-2 border border-amber-500/35 bg-amber-950/30">
            <div className="flex items-center justify-center gap-1 text-[10px] text-amber-300">
              <Meh className="w-3.5 h-3.5" /> Neutros
            </div>
            <div className="font-mono-num text-xl font-bold text-amber-200">
              {report.neutralCount}
            </div>
          </div>
          <div className="p-2 border border-rose-500/40 bg-rose-950/35">
            <div className="flex items-center justify-center gap-1 text-[10px] text-rose-300">
              <Frown className="w-3.5 h-3.5" /> Insatisfeitos
            </div>
            <div className="font-mono-num text-xl font-bold text-rose-200">
              {report.dissatisfiedCount}
            </div>
          </div>
        </div>

        {/* Main Causes of Dissatisfaction + Actionable Suggestions */}
        {report.topDissatisfactionCauses.length > 0 ? (
          <div className="p-2.5 bg-rose-950/45 border border-rose-400/50 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-300" />
              Principais causas de insatisfação
            </div>
            <ul className="space-y-1 text-[11px] text-rose-100">
              {report.topDissatisfactionCauses.map((f) => (
                <li key={f.id} className="flex items-start justify-between gap-2">
                  <span>
                    <b>{f.label}:</b> {f.summary}
                  </span>
                  <span className="font-mono-num font-bold text-rose-300 shrink-0">
                    {f.impact}
                  </span>
                </li>
              ))}
            </ul>
            {report.suggestions.length > 0 && (
              <div className="pt-2 border-t border-rose-400/30 space-y-1">
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                  Ações recomendadas
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#f5e6c8]">
                  {report.suggestions.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="p-2.5 bg-emerald-950/40 border border-emerald-400/45 text-[11px] text-emerald-100 flex items-center gap-2">
            <Smile className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>
              Os aventureiros estão em geral contentes com os preços, desafios, comida e descanso do parque!
            </span>
          </div>
        )}

        {/* Full Factor Breakdown */}
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#d4bc8c]">
            Fatores que influenciam a percepção
          </h3>
          <div className="space-y-1">
            {report.factors.map((f) => {
              const positive = f.impact > 0;
              const negative = f.impact < 0;
              return (
                <div
                  key={f.id}
                  className="p-2 bg-black/30 border border-amber-500/20 flex items-start justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#f5e3ba] flex items-center gap-1">
                      {positive && <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />}
                      {negative && <TrendingDown className="w-3 h-3 text-rose-400 shrink-0" />}
                      <span>{f.label}</span>
                    </div>
                    <div className="text-[10.5px] text-[#cbb690] leading-snug">
                      {f.summary}
                    </div>
                  </div>
                  <span
                    className={`font-mono-num font-bold text-xs shrink-0 px-1.5 py-0.5 border ${
                      positive
                        ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40'
                        : negative
                        ? 'text-rose-300 border-rose-500/40 bg-rose-950/40'
                        : 'text-stone-300 border-stone-500/40 bg-stone-900/40'
                    }`}
                  >
                    {f.impact > 0 ? `+${f.impact}` : f.impact}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-1 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold bg-[#6e522d] hover:bg-[#8a6739] border border-[#c8a056] text-[#fff1d0] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
