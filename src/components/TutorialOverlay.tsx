import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  GraduationCap,
  LogOut,
  Sparkles,
} from 'lucide-react';
import {
  EvaluatedTutorialStep,
  TutorialScenarioDef,
} from '../game/tutorials';

interface TutorialOverlayProps {
  scenario: TutorialScenarioDef;
  steps: EvaluatedTutorialStep[];
  allDone: boolean;
  hasNext: boolean;
  onNextTutorial: () => void;
  onExitToMenu: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  scenario,
  steps,
  allDone,
  hasNext,
  onNextTutorial,
  onExitToMenu,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const doneCount = steps.filter((s) => s.done).length;
  const activeStep = steps.find((s) => !s.done);

  return (
    <div className="pointer-events-auto w-[290px] sm:w-[310px] max-w-[calc(100vw-20px)] wood-panel border border-amber-400/75 shadow-xl text-[#f5e6c4]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 border-b border-amber-500/25 bg-amber-950/35">
        <div className="flex items-center gap-1.5 min-w-0">
          <GraduationCap className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-amber-200 truncate">
              Tutorial {scenario.order}: {scenario.shortTitle}
            </div>
            <div className="text-[9.5px] text-[#cbb68e] font-mono-num">
              {allDone ? 'Concluído!' : `Passos: ${doneCount}/${steps.length}`} · Opcional
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 text-[#d7c39d] hover:text-white hover:bg-white/10 cursor-pointer"
            title={collapsed ? 'Expandir passos' : 'Minimizar'}
            aria-label={collapsed ? 'Expandir passos' : 'Minimizar'}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onExitToMenu}
            className="p-1 text-[#d7c39d] hover:text-amber-200 hover:bg-white/10 cursor-pointer"
            title="Sair do tutorial e voltar ao menu"
            aria-label="Sair do tutorial"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-2.5 space-y-2 max-h-[50dvh] overflow-y-auto">
          <p className="text-[10.5px] text-[#dfcca6] leading-snug">
            {scenario.conceptTip}
          </p>

          <ul className="space-y-1.5">
            {steps.map((st) => (
              <li
                key={st.id}
                className={`flex items-start gap-1.5 text-[10.5px] leading-snug px-2 py-1 border ${
                  st.done
                    ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-100 line-through decoration-emerald-400/70'
                    : activeStep?.id === st.id
                    ? 'bg-amber-900/35 border-amber-400/55 text-[#fff4d6]'
                    : 'bg-black/25 border-amber-500/15 text-[#cbb894]'
                }`}
              >
                {st.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-amber-300/80 shrink-0 mt-0.5" />
                )}
                <span>{st.label}</span>
              </li>
            ))}
          </ul>

          {activeStep && (
            <div className="text-[10px] text-amber-200 bg-black/35 border-l-2 border-amber-400 px-2 py-1.5 leading-snug">
              <strong className="text-amber-300">Dica:</strong> {activeStep.hint}
            </div>
          )}

          {allDone && (
            <div className="p-2 bg-emerald-950/55 border border-emerald-400/50 space-y-2">
              <div className="flex items-center gap-1.5 text-emerald-200 font-bold text-[11px]">
                <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                Tutorial concluído!
              </div>
              <p className="text-[10px] text-emerald-100/90 leading-snug">
                Você pode continuar testando aqui à vontade ou ir para o próximo tutorial.
              </p>
              <div className="flex items-center gap-1.5">
                {hasNext && (
                  <button
                    type="button"
                    onClick={onNextTutorial}
                    className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-[10.5px] font-bold bg-emerald-700 hover:bg-emerald-600 border border-emerald-300/70 text-white cursor-pointer"
                  >
                    Próximo
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExitToMenu}
                  className="flex-1 px-2 py-1.5 text-[10.5px] font-semibold bg-black/40 hover:bg-white/10 border border-amber-500/35 text-[#f4e4c2] cursor-pointer"
                >
                  Menu
                </button>
              </div>
            </div>
          )}

          {!allDone && (
            <div className="pt-1 border-t border-amber-500/15 flex items-center justify-between gap-2">
              <span className="text-[9.5px] text-[#baa684]">
                Não altera seu jogo salvo
              </span>
              <button
                type="button"
                onClick={onExitToMenu}
                className="text-[10px] text-amber-300 hover:text-amber-100 underline cursor-pointer"
              >
                Voltar ao menu
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
