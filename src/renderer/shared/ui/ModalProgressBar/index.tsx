import React from 'react';

export interface ModalProgressBarProps {
  /** Controla a exibição da barra de progressão */
  ativo: boolean;
  /** Mensagem exibida abaixo da faixa de progresso */
  mensagem?: string;
  /** Classe extra para ajustar bordas ou espaçamento no container pai */
  className?: string;
}

/**
 * Barra de progressão padronizada para o topo de modais e telas durante criação/salvamento.
 */
export function ModalProgressBar({
  ativo,
  mensagem = 'Salvando informações...',
  className = '',
}: ModalProgressBarProps) {
  if (!ativo) return null;

  return (
    <div
      role="progressbar"
      aria-busy="true"
      aria-label={mensagem}
      className={`w-full overflow-hidden ${className}`}
    >
      {/* Faixa contínua de progressão dourada */}
      <div className="w-full h-1 bg-[#2d2a20] overflow-hidden relative">
        <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#b8960c] via-[#e9c340] to-[#ffe082] animate-modal-progress" />
      </div>

      {/* Linha informativa legível logo abaixo da barra */}
      {mensagem && (
        <div className="flex items-center gap-2 px-4 py-1.5 bg-[#e9c340]/10 border-b border-[#e9c340]/25">
          <span className="w-2 h-2 rounded-full bg-[#e9c340] animate-ping shrink-0" />
          <span className="font-mono text-[11px] font-semibold text-[#e9c340] tracking-wide">
            {mensagem}
          </span>
        </div>
      )}
    </div>
  );
}
