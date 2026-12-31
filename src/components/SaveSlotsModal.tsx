import React, { useRef, useState } from 'react';
import { Download, FolderOpen, Save, Trash2, Upload, X } from 'lucide-react';
import { DIFFICULTIES, formatGold } from '../game/catalog';
import {
  clearSavedGame,
  exportSaveJson,
  getSaveSlotsMeta,
  importSaveJson,
  loadSavedGame,
  saveGame,
} from '../game/engine';
import { GameState } from '../game/types';

interface SaveSlotsModalProps {
  open: boolean;
  gameState: GameState;
  onClose: () => void;
  onLoadState: (state: GameState) => void;
  onNotify: (msg: string) => void;
}

export const SaveSlotsModal: React.FC<SaveSlotsModalProps> = ({
  open,
  gameState,
  onClose,
  onLoadState,
  onNotify,
}) => {
  const [refreshTick, setRefreshTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  if (!open) return null;

  void refreshTick;
  const slots = getSaveSlotsMeta();

  const handleExport = () => {
    const json = exportSaveJson(gameState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (gameState.parkName || 'parque').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `rpg-tycoon-2-${slug}-dia${gameState.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Arquivo de save exportado!');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const loaded = importSaveJson(text);
      if (!loaded) {
        onNotify('Arquivo de save inválido.');
        return;
      }
      saveGame(loaded, 1);
      onLoadState(loaded);
      onNotify('Save importado com sucesso!');
      onClose();
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4">
      <div className="wood-panel w-full max-w-[460px] max-h-[90dvh] overflow-y-auto p-3.5 sm:p-4 space-y-3 border-2 border-amber-500/50">
        <div className="flex items-center justify-between border-b border-amber-500/25 pb-2">
          <h2 className="font-display text-lg font-bold text-[#f4d996] flex items-center gap-2">
            <Save className="w-5 h-5 text-emerald-300" />
            Gerenciar Saves
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-[#cbb996] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {slots.map((meta) => (
            <div
              key={meta.slot}
              className="p-2.5 bg-black/35 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[#f8e8c1] truncate">
                  Slot {meta.slot} {meta.exists ? `· ${meta.parkName}` : '· Vazio'}
                </div>
                {meta.exists ? (
                  <div className="text-[10.5px] text-[#cbb996] font-mono-num">
                    Dia {meta.day} · {formatGold(meta.gold || 0)} ouro · {meta.aliveCount} heróis ·{' '}
                    {DIFFICULTIES[meta.difficulty || 'normal'].label}
                  </div>
                ) : (
                  <div className="text-[10.5px] text-stone-400">Nenhum jogo salvo neste slot.</div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0 flex-wrap">
                <button
                  onClick={() => {
                    if (saveGame(gameState, meta.slot)) {
                      setRefreshTick((n) => n + 1);
                      onNotify(`Jogo salvo no Slot ${meta.slot}!`);
                    } else {
                      onNotify('Erro ao salvar no navegador.');
                    }
                  }}
                  title="Salvar aqui"
                  className="px-2 py-1 bg-emerald-800 hover:bg-emerald-700 text-white text-[10.5px] font-semibold cursor-pointer flex items-center gap-1"
                >
                  <Save className="w-3 h-3" />
                  Salvar
                </button>
                {meta.exists && (
                  <>
                    <button
                      onClick={() => {
                        const loaded = loadSavedGame(meta.slot);
                        if (loaded) {
                          onLoadState(loaded);
                          onNotify(`Slot ${meta.slot} carregado!`);
                          onClose();
                        }
                      }}
                      title="Carregar este slot"
                      className="px-2 py-1 bg-amber-800 hover:bg-amber-700 text-white text-[10.5px] font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <FolderOpen className="w-3 h-3" />
                      Abrir
                    </button>
                    <button
                      onClick={() => {
                        clearSavedGame(meta.slot);
                        setRefreshTick((n) => n + 1);
                        onNotify(`Slot ${meta.slot} apagado.`);
                      }}
                      title="Apagar slot"
                      className="p-1 bg-rose-950 hover:bg-rose-800 text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-amber-500/20 flex items-center justify-between gap-2">
          <button
            onClick={handleExport}
            className="flex-1 py-1.5 bg-sky-900/80 hover:bg-sky-800 border border-sky-400/50 text-sky-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar .json
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 py-1.5 bg-amber-900/80 hover:bg-amber-800 border border-amber-400/50 text-amber-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar .json
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
};
