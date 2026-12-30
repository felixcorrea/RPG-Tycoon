import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Coins,
  Compass,
  Crown,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trees,
} from 'lucide-react';
import { DIFFICULTIES } from '../game/catalog';
import { Difficulty } from '../game/types';

type TitleView = 'menu' | 'difficulty' | 'tutorial' | 'economy';

interface TitleScreenProps {
  difficulty: Difficulty;
  hasSave: boolean;
  onSelectDifficulty: (d: Difficulty) => void;
  onStartNew: () => void;
  onContinue: () => void;
}

const TUTORIAL_STEPS = [
  {
    icon: Compass,
    title: '1. Navegação e Controle da Câmera',
    subtitle: 'Explore o vale em visão isométrica',
    points: [
      'Arraste o mapa com o mouse ou use WASD / Setas para se mover.',
      'Use a roda do mouse ou os botões + / − para ajustar o zoom.',
      'Pressione Q / E (ou os botões laterais) para rotacionar o mapa.',
      'Aperte Espaço para pausar ou retomar o tempo a qualquer momento.',
    ],
  },
  {
    icon: Trees,
    title: '2. Construção, Água e Fusão (Merge)',
    subtitle: 'Modele o parque e evolua estruturas',
    points: [
      'Use a barra inferior para erguer acampamentos, lojas, treinos, templos, masmorras e recursos.',
      'Colocar duas construções idênticas lado a lado faz fusão automática (Nv.1 → Nv.4), mudando o visual e multiplicando atributos.',
      'Para atravessar água, construa Pontes; para passeios de barco, construa o Cais de Barcos encostado na água.',
      'Estruturas avançadas exigem reputação mínima do parque.',
    ],
  },
  {
    icon: Shield,
    title: '3. Aventureiros, Atributos 3d6 e Necessidades',
    subtitle: 'Cada herói vive de forma autônoma',
    points: [
      'Todo aventureiro tem atributos rolados em 3d6 (FOR, CON, DES, INT, CAR, SAB) e realiza testes de d20.',
      'Clique em um herói para inspecionar seu retrato ampliado, necessidades (vida, energia, fome, humor) e suas rolagens de d20.',
      'Eles caçam, pescam (com Vara de Pesca), assam carne em fogueiras, treinam atributos e podem até duelar conforme as regras do parque.',
      'Você pode personalizar nome, título e cor da capa de cada aventureiro.',
    ],
  },
  {
    icon: Swords,
    title: '4. Masmorras, Monstros e Aba Gerenciar',
    subtitle: 'Desafios crescentes e controle financeiro',
    points: [
      'Clique em uma masmorra para adicionar andares, subir o nível do chefe, melhorar tesouros e armadilhas.',
      'Na aba Masmorras, gerencie a fila de ameaças (pausar, reordenar, adicionar ou remover monstros).',
      'Use o Raio Arcano (Essência + rolagem de d20) ao clicar em um invasor para enfraquecê-lo ou destruí-lo.',
      'Acompanhe receitas, manutenção diária, salários e o Livro-Caixa auditável na aba Gerenciar.',
    ],
  },
  {
    icon: Shield,
    title: '5. Dívida, Avisos de Falência e Game Over',
    subtitle: 'Equilibre as contas antes de chegar a -10.000',
    points: [
      'Se o saldo ficar negativo, o parque entra em dívida e você receberá avisos e dicas de recuperação.',
      'Os alertas se intensificam em -5.000 (alerta grave) e -8.000 (risco iminente de falência).',
      'Game Over 1 (Falência): se a dívida atingir -10.000 de ouro, o parque encerra as atividades.',
      'Game Over 2: se todos os aventureiros abandonarem o parque.',
    ],
  },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  difficulty,
  hasSave,
  onSelectDifficulty,
  onStartNew,
  onContinue,
}) => {
  const [view, setView] = useState<TitleView>('menu');
  const [tutIndex, setTutIndex] = useState(0);
  const difficulties: Difficulty[] = ['bebezinho', 'easy', 'normal', 'hard', 'hardcore'];
  const currentStep = TUTORIAL_STEPS[tutIndex];
  const StepIcon = currentStep.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <div
        className={`wood-panel w-full p-6 md:p-8 flex flex-col max-h-[94vh] transition-all ${
          view === 'difficulty' ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {/* Header / Brand */}
        <div className="text-center pb-4 border-b border-amber-500/20 shrink-0">
          <div className="flex items-center justify-center gap-2 text-[11px] tracking-[0.22em] text-amber-300/90 font-semibold uppercase">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Simulador Medieval de Parque RPG</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <h1
            className="font-display text-4xl md:text-5xl font-bold text-[#f9ebc4] mt-1.5 tracking-wide drop-shadow"
            style={{ textWrap: 'balance' }}
          >
            RPG Tycoon 2
          </h1>
          <p className="text-xs md:text-sm text-[#d4c4a6] mt-1.5 max-w-lg mx-auto">
            Projete um reino vivo onde aventureiros trabalham, caçam, evoluem e enfrentam lendas e calamidades.
          </p>
        </div>

        {/* Dynamic Body */}
        <div className="flex-1 overflow-y-auto py-5 px-1">
          {/* === MAIN MENU === */}
          {view === 'menu' && (
            <div className="max-w-sm mx-auto flex flex-col gap-3">
              {hasSave && (
                <button
                  onClick={onContinue}
                  className="w-full flex items-center justify-center gap-2.5 px-6 py-3 bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/50 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Continuar Parque Salvo
                </button>
              )}

              <button
                onClick={() => setView('difficulty')}
                className="w-full flex items-center justify-center gap-2.5 px-6 py-3 bg-amber-600 hover:bg-amber-500 border border-amber-300/60 text-[#1a130b] font-bold text-sm transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {hasSave ? 'Novo Jogo' : 'Jogar'}
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  onClick={() => {
                    setTutIndex(0);
                    setView('tutorial');
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-black/35 hover:bg-amber-900/40 border border-amber-500/30 text-[#f2e2be] font-medium text-xs md:text-sm transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Tutorial</span>
                </button>

                <button
                  onClick={() => setView('economy')}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-black/35 hover:bg-amber-900/40 border border-amber-500/30 text-[#f2e2be] font-medium text-xs md:text-sm transition-colors cursor-pointer"
                >
                  <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Objetivo &amp; Economia</span>
                </button>
              </div>
            </div>
          )}

          {/* === DIFFICULTY SELECTOR === */}
          {view === 'difficulty' && (
            <div className="space-y-5">
              <div className="text-center">
                <h2 className="font-display text-lg font-bold text-[#f7e6bd]">
                  Escolha a Dificuldade
                </h2>
                <p className="text-xs text-[#cbb893] mt-0.5">
                  Define os recursos iniciais, a manutenção diária e a letalidade dos combates.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {difficulties.map((d) => {
                  const cfg = DIFFICULTIES[d];
                  const active = difficulty === d;
                  const isBaby = d === 'bebezinho';
                  const isHc = d === 'hardcore';
                  const activeCls = isHc
                    ? 'bg-rose-950/90 border-rose-400 text-rose-50'
                    : isBaby
                    ? 'bg-sky-900/80 border-sky-300 text-sky-50'
                    : 'bg-amber-800/75 border-amber-400 text-[#fff5dc]';
                  const idleCls = isHc
                    ? 'bg-black/45 border-rose-500/35 text-rose-100/90 hover:bg-rose-950/40'
                    : isBaby
                    ? 'bg-black/35 border-sky-400/30 text-sky-100/90 hover:bg-sky-950/35'
                    : 'bg-black/35 border-amber-500/20 text-[#d8c8a8] hover:bg-white/5';
                  return (
                    <button
                      key={d}
                      onClick={() => onSelectDifficulty(d)}
                      className={`p-3 border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                        active ? activeCls : idleCls
                      }`}
                    >
                      <div>
                        <div className="font-display font-bold text-sm flex items-center justify-between gap-1">
                          <span>{cfg.label}</span>
                          {isHc && <Skull className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          {isBaby && <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                        </div>
                        <p className="text-[10.5px] opacity-85 mt-1 leading-snug">
                          {cfg.subtitle}
                        </p>
                      </div>
                      <div className="space-y-0.5 pt-1.5 border-t border-white/10">
                        <div className="text-[10.5px] text-[#f0d8a8] font-mono-num">
                          {cfg.starting.gold}o · {cfg.starting.materials}m · {cfg.starting.essence}e
                        </div>
                        <div className="text-[10px] text-amber-200/85">
                          Recursos: {cfg.resourceScarcityLabel}
                        </div>
                        <div className="text-[10px] opacity-80 font-mono-num">
                          Manut. ×{cfg.upkeepMult.toFixed(2)} · Letal. ×{cfg.lethalityMult.toFixed(2)}
                        </div>
                        {isHc && (
                          <div className="text-[9.5px] font-bold text-rose-300 pt-0.5">
                            d20 CD {cfg.resurrectDc ?? 12} p/ reviver · Só mina + bosque
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-center gap-3 pt-1">
                <button
                  onClick={() => setView('menu')}
                  className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-5 py-2.5 bg-black/35 hover:bg-white/10 border border-amber-500/25 text-[#e6d5b3] text-sm cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar
                </button>
                <button
                  onClick={onStartNew}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-7 py-2.5 bg-amber-600 hover:bg-amber-500 border border-amber-300/60 text-[#1a130b] font-bold text-sm cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Iniciar Parque
                </button>
              </div>
            </div>
          )}

          {/* === BRIEF TUTORIAL === */}
          {view === 'tutorial' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 bg-black/35 border border-amber-500/25">
                <div className="p-2.5 bg-amber-800/45 border border-amber-400/40 text-amber-200 shrink-0">
                  <StepIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-base md:text-lg font-bold text-[#f7e6bd]">
                    {currentStep.title}
                  </h2>
                  <p className="text-[11px] text-amber-300/90 mt-0.5">{currentStep.subtitle}</p>
                  <ul className="mt-3 space-y-2 text-xs md:text-[13px] text-[#e8d9bc] leading-relaxed list-disc pl-4">
                    {currentStep.points.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                {TUTORIAL_STEPS.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setTutIndex(idx)}
                    aria-label={`Ir para passo ${idx + 1}`}
                    className={`h-2 transition-all cursor-pointer ${
                      idx === tutIndex ? 'w-7 bg-amber-400' : 'w-2 bg-amber-500/30 hover:bg-amber-500/60'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  onClick={() => (tutIndex === 0 ? setView('menu') : setTutIndex((i) => i - 1))}
                  className="flex items-center gap-1.5 px-4 py-2 bg-black/35 hover:bg-white/10 border border-amber-500/25 text-[#e6d5b3] text-xs md:text-sm cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {tutIndex === 0 ? 'Menu' : 'Anterior'}
                </button>

                <button
                  onClick={() => setView('menu')}
                  className="text-xs text-[#c7b494] hover:text-amber-200 underline cursor-pointer"
                >
                  Voltar ao Menu
                </button>

                {tutIndex < TUTORIAL_STEPS.length - 1 ? (
                  <button
                    onClick={() => setTutIndex((i) => i + 1)}
                    className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-[#1a130b] font-bold text-xs md:text-sm cursor-pointer"
                  >
                    Próximo
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => setView('difficulty')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs md:text-sm cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Jogar Agora
                  </button>
                )}
              </div>
            </div>
          )}

          {/* === OBJECTIVE & ECONOMY === */}
          {view === 'economy' && (
            <div className="space-y-3 text-xs leading-relaxed text-[#e6d7b9]">
              <div className="p-3.5 bg-black/35 border border-amber-500/30 space-y-1">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f7e6bd]">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Objetivo do Jogo
                </div>
                <p>
                  Construa e equilibre um parque medieval próspero para atrair aprendizes, bandos e lendas vivas.
                  Mantenha as contas no azul, os aventureiros bem alimentados e satisfeitos, e eleve a{' '}
                  <strong className="text-amber-300">reputação</strong> para desbloquear construções especiais,
                  masmorras mais profundas e grandes desafios.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="p-3 bg-black/30 border border-emerald-500/30 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <Trees className="w-4 h-4" />
                    Ciclo de Trabalho e Recursos
                  </div>
                  <p>
                    Aventureiros iniciantes ou sem ouro <strong>trabalham de baixo</strong> em{' '}
                    <strong>Bosques, Florestas, Minas de Ouro, Minas de Gemas e Canalizadores Arcanos</strong>.
                    Você paga o salário do turno e recebe madeira, ouro ou essência — e eles usam esse dinheiro
                    em comida, equipamentos, treinamentos e missões.
                  </p>
                </div>

                <div className="p-3 bg-black/30 border border-amber-500/30 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                    <Coins className="w-4 h-4" />
                    Salários, Manutenção e Reputação
                  </div>
                  <p>
                    Cada local tem manutenção diária e cada trabalho tem um <strong>salário justo</strong>.
                    Pagar abaixo do justo gera insatisfação e derruba a reputação; ficar sem ouro para manutenção
                    causa <strong>inadimplência</strong>, queda na saúde do parque e faz heróis irem embora.
                  </p>
                </div>

                <div className="p-3 bg-black/30 border border-rose-500/30 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                    <Skull className="w-4 h-4" />
                    Morte, Saque e Ressurreição Grátis
                  </div>
                  <p>
                    Quem morre para um monstro ou masmorra perde <strong>100% do ouro</strong>: até{' '}
                    <strong>50%</strong> evolui o algoz (nível, equipamentos ou armadilhas) e o resto fica como
                    tesouro para quem vencê-lo. A ressurreição nos templos é <strong>gratuita</strong>, então
                    o herói volta zerado e trabalha para recomeçar.
                  </p>
                </div>

                <div className="p-3 bg-black/30 border border-sky-500/30 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                    <Swords className="w-4 h-4" />
                    Fusão, Caça e Duelos
                  </div>
                  <p>
                    Funda construções idênticas lado a lado (Nv.1–4) para multiplicar ganhos e capacidade.
                    Crie animais com o <strong>Criadouro de Caça</strong> e <strong>Viveiro de Peixes</strong>,
                    e defina se heróis podem duelar (com apostas e imposto) na aba <strong>Gerenciar</strong>.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => setView('menu')}
                  className="flex items-center gap-1.5 px-5 py-2 bg-black/35 hover:bg-white/10 border border-amber-500/25 text-[#e6d5b3] text-xs md:text-sm cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar ao Menu
                </button>
                <button
                  onClick={() => setView('difficulty')}
                  className="flex items-center gap-1.5 px-5 py-2 bg-amber-600 hover:bg-amber-500 text-[#1a130b] font-bold text-xs md:text-sm cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Novo Jogo
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Grand megalomaniacal CaFélix credit footer */}
        <div className="mt-2 pt-4 pb-2 px-4 border-t-2 border-amber-400/50 bg-gradient-to-b from-amber-950/60 via-amber-900/35 to-black/50 text-center shrink-0">
          <div className="flex items-center justify-center gap-2 text-[10px] md:text-[11px] font-bold tracking-[0.26em] uppercase text-amber-300/95">
            <Crown className="w-3.5 h-3.5 text-amber-400" />
            <span>Obra-Prima Suprema • Concebida por uma Mente Inigualável</span>
            <Crown className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="mt-1 text-xs md:text-sm font-semibold uppercase tracking-[0.14em] text-[#f0dcb4]">
            Idealizado, Visionado e Legado à Humanidade pelo Genial e Magnânimo
          </div>
          <div className="font-display text-2xl md:text-4xl font-bold tracking-[0.18em] uppercase text-amber-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.55)] mt-0.5">
            ★ CaFélix ★
          </div>
          <div className="text-[11px] md:text-xs italic text-[#d8c49c] mt-0.5">
            Reverenciem esta criação eterna. Simples mortais apenas contemplam e jogam.
          </div>
        </div>
      </div>
    </div>
  );
};
