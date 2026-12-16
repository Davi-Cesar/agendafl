import React from 'react';
import { useGradeHorariosController } from './controller';
import { hexToRgba } from '../../store/statusCores.store';

function ThreeDotsIcon({ className = 'w-3 h-3' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="2.3" />
      <circle cx="12" cy="12" r="2.3" />
      <circle cx="19" cy="12" r="2.3" />
    </svg>
  );
}

export const GradeHorarios = React.memo(function GradeHorarios() {
  const controller = useGradeHorariosController();

  return (
    <div
      ref={controller.gridContainerRef}
      className="flex flex-col w-full bg-[#16130b] font-inter"
      style={{
        minWidth:
          controller.profFiltrados.length > 0
            ? `${controller.clockColWidth + controller.profFiltrados.length * controller.minColWidth}px`
            : '100%',
      }}
    >
      {/* Cabeçalho dos profissionais (sticky) */}
      <div className="sticky top-0 z-20 flex w-full bg-[#110e06] border-b border-[#1e1e1e]">
        {/* Célula do relógio */}
        <div className="sticky left-0 z-30 bg-[#110e06] w-12 min-w-[48px] shrink-0 h-9 flex items-center justify-center border-r border-[#1e1e1e]">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#99907b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>

        {/* Colunas dos profissionais */}
        <div className="flex flex-1 min-w-0">
          {controller.profFiltrados.map((prof) => {
            const isBeingDragged = controller.draggedProfId === prof.id;
            const isOver = controller.dragOverProfId === prof.id;
            const side = controller.dropIndicatorSide;
            const isDestinoAnim = controller.movimentoAnimacao?.destinoProfissionalId === prof.id;

            return (
              <div
                key={prof.id}
                draggable
                onDragStart={(e) => controller.handleDragStart(e, prof.id)}
                onDragOver={(e) => controller.handleDragOver(e, prof.id)}
                onDragEnter={(e) => controller.handleDragOver(e, prof.id)}
                onDragLeave={(e) => controller.handleDragLeave(e, prof.id)}
                onDrop={(e) => controller.handleDrop(e, prof.id)}
                onDragEnd={controller.handleDragEnd}
                className={`flex-1 min-w-0 h-9 px-1.5 py-1 flex items-center justify-between gap-1 border-r border-[#1e1e1e] cursor-grab active:cursor-grabbing select-none group transition-colors relative ${
                  isBeingDragged ? 'opacity-40 bg-[#2d2a20]' : 'hover:bg-[#1a160d]'
                } ${
                  isDestinoAnim ? 'bg-[#e9c340]/15 border-b-2 border-b-[#e9c340]' : ''
                } ${
                  isOver && side === 'left' ? 'border-l-4 border-l-[#e9c340] bg-[#e9c340]/15' : ''
                } ${
                  isOver && side === 'right' ? 'border-r-4 border-r-[#e9c340] bg-[#e9c340]/15' : ''
                }`}
                title={`${prof.nome}${prof.especialidade ? ` (${prof.especialidade})` : ''} — Segure e arraste para organizar os funcionários`}
              >
                <div className="flex items-center min-w-0 flex-1 pointer-events-none">
                  <span className="font-sora font-semibold text-[11px] leading-tight text-[#eae2d3] group-hover:text-[#e9c340] transition-colors truncate">
                    {prof.nome}
                  </span>
                </div>

                {/* Ícone de Arrastar (Grip) */}
                <div
                  className="hidden group-hover:flex text-[#e9c340]/80 transition-colors shrink-0 pointer-events-none items-center"
                  title="Segure e arraste"
                >
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="9" cy="5" r="1.5" />
                    <circle cx="15" cy="5" r="1.5" />
                    <circle cx="9" cy="12" r="1.5" />
                    <circle cx="15" cy="12" r="1.5" />
                    <circle cx="9" cy="19" r="1.5" />
                    <circle cx="15" cy="19" r="1.5" />
                  </svg>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Corpo da grade */}
      <div className="flex w-full relative">
        {/* Coluna de horários */}
        <div className="sticky left-0 z-10 w-12 min-w-[48px] shrink-0 flex flex-col bg-[#110e06] border-r border-[#1e1e1e] select-none">
          {controller.slots.map((slot) => (
            <div
              key={slot}
              className="flex items-center justify-center border-b border-[#1e1e1e]/40"
              style={{ height: `${controller.slotHeight}px` }}
            >
              <span className="font-mono text-[10px] text-[#99907b]">{slot}</span>
            </div>
          ))}
        </div>

        {/* Colunas dos profissionais com cards */}
        <div className="flex flex-1 min-w-0 overflow-visible">
          {controller.profFiltrados.map((prof) => {
            const aptsLayout = controller.getAgendamentosComLayoutDoProf(prof.id);
            const isBeingDragged = controller.draggedProfId === prof.id;
            const isOver = controller.dragOverProfId === prof.id;
            const side = controller.dropIndicatorSide;
            const isColunaDestinoAnim =
              controller.movimentoAnimacao?.destinoProfissionalId === prof.id;

            return (
              <div
                key={prof.id}
                className={`flex-1 min-w-0 relative border-r border-[#1e1e1e] ${
                  isColunaDestinoAnim ? 'z-30' : ''
                } ${
                  isBeingDragged ? 'opacity-30 bg-[#2d2a20]/30' : ''
                } ${
                  isOver && side === 'left' ? 'border-l-4 border-l-[#e9c340] bg-[#e9c340]/5' : ''
                } ${
                  isOver && side === 'right' ? 'border-r-4 border-r-[#e9c340] bg-[#e9c340]/5' : ''
                }`}
                style={{ height: `${controller.gradeAltura}px` }}
                onDragOver={(e) => controller.handleDragOver(e, prof.id)}
                onDragEnter={(e) => controller.handleDragOver(e, prof.id)}
                onDragLeave={(e) => controller.handleDragLeave(e, prof.id)}
                onDrop={(e) => controller.handleDrop(e, prof.id)}
              >
                {/* Slots clicáveis / indisponíveis */}
                {controller.slots.map((slot) => {
                  const { disponivel, isAtendimentoExtra, isBloqueado, motivoExcecao } =
                    controller.getDisponibilidadeProfissionalNoSlot(prof.id, slot);
                  const isSlotDestinoAnim =
                    isColunaDestinoAnim &&
                    controller.movimentoAnimacao?.destinoHorarioInicio &&
                    controller.movimentoAnimacao.destinoHorarioInicio.slice(0, 2) === slot.slice(0, 2) &&
                    ((Number(controller.movimentoAnimacao.destinoHorarioInicio.slice(3, 5)) < 30 && slot.endsWith(':00')) ||
                      (Number(controller.movimentoAnimacao.destinoHorarioInicio.slice(3, 5)) >= 30 && slot.endsWith(':30')));

                  if (!disponivel) {
                    return (
                      <div
                        key={slot}
                        className={`border-b border-[#1e1e1e]/40 select-none flex items-center justify-center group relative px-1 ${
                          controller.isDataPassada ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          isBloqueado
                            ? `bg-[#1e1517]/90 text-[#ffb4ab]/60 ${controller.isDataPassada ? '' : 'hover:bg-[#2b1d20]'}`
                            : `bg-[#0f0d07]/90 text-[#99907b]/30 ${controller.isDataPassada ? '' : 'hover:bg-[#1a160d]'}`
                        } ${isSlotDestinoAnim ? 'animate-dest-pulse ring-1 ring-inset ring-[#e9c340]/50' : ''}`}
                        style={{ height: `${controller.slotHeight}px` }}
                        title={
                          controller.isDataPassada
                            ? isBloqueado
                              ? (motivoExcecao || 'Exceção (Bloqueado)')
                              : 'Data anterior — somente visualização'
                            : isBloqueado
                            ? (motivoExcecao || 'Exceção (Bloqueado) — Clique para agendar em exceção')
                            : 'Profissional não atende neste horário — Clique para abrir Exceção neste horário'
                        }
                        onClick={() => controller.handleDisabledSlotClick(prof, slot)}
                      >
                        {isBloqueado ? (
                          <span className="font-mono text-[8px] px-1 py-0.5 rounded bg-[#ffb4ab]/10 border border-[#ffb4ab]/20 text-[#ffb4ab]/80 truncate max-w-full">
                            🚫 {motivoExcecao || 'Bloqueado'}
                          </span>
                        ) : !controller.isDataPassada ? (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[8px] px-1 py-0.5 rounded border border-dashed border-[#38342b]/60 text-[#99907b]/60 group-hover:text-[#e9c340] group-hover:border-[#e9c340]/50 max-w-full truncate">
                            <span aria-hidden="true" className="tracking-tighter">•••</span>
                            <span className="truncate">Exceção</span>
                          </span>
                        ) : null}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={slot}
                      className={`border-b border-[#1e1e1e]/40 relative group ${
                        controller.isDataPassada ? 'cursor-default' : 'cursor-pointer'
                      } ${
                        isAtendimentoExtra
                          ? `bg-[#221c10]/60 border-l-2 border-l-[#e9c340] ${controller.isDataPassada ? '' : 'hover:bg-[#2e2615]'}`
                          : controller.isDataPassada
                          ? ''
                          : 'hover:bg-[#1f1b13]'
                      } ${isSlotDestinoAnim ? 'animate-dest-pulse ring-1 ring-inset ring-[#e9c340]/50' : ''}`}
                      style={{ height: `${controller.slotHeight}px` }}
                      aria-label={`${slot} — ${prof.nome}`}
                      title={
                        isAtendimentoExtra
                          ? `••• Exceção: ${motivoExcecao || 'Atendimento Extra'}`
                          : controller.isDataPassada
                          ? 'Data anterior — somente visualização'
                          : undefined
                      }
                      onClick={() => controller.handleSlotClick(prof.id, slot, disponivel)}
                    >
                      {isAtendimentoExtra && (
                        <span className="absolute top-1/2 -translate-y-1/2 right-1 inline-flex items-center gap-0.5 font-mono text-[8px] px-1 py-0.5 rounded bg-[#e9c340]/15 text-[#e9c340] border border-[#e9c340]/30 font-medium max-w-[90%] truncate">
                          <span aria-hidden="true" className="tracking-tighter">•••</span>
                          <span className="truncate">Exceção</span>
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* Cards de agendamento (com suporte a encaixes lado a lado) */}
                {aptsLayout.map(({ apt, colIndex, totalCols, proxInicioNaSubColunaMin }) => {
                  const { top, height } = controller.calcGeometry(apt.horarioInicio, apt.horarioFim);
                  const statusCfg = controller.getStatusConfig(apt.status);
                  const corStatus = statusCfg.cor;

                  const [hIni, mIni] = apt.horarioInicio.split(':').map(Number);
                  const inicioMin = (hIni || 0) * 60 + (mIni || 0);

                  const espacoAteProximoPx =
                    proxInicioNaSubColunaMin != null
                      ? ((proxInicioNaSubColunaMin - inicioMin) / 30) * controller.slotHeight
                      : controller.slotHeight;

                  // Mantém o tamanho padrão compacto do card (slotHeight - 4 = 40px) quando há espaço livre abaixo,
                  // compactando apenas quando existir outro agendamento logo em seguida na mesma sub-coluna.
                  const alturaMinimaDesejada =
                    proxInicioNaSubColunaMin != null && espacoAteProximoPx < controller.slotHeight
                      ? Math.max(20, espacoAteProximoPx - 2)
                      : controller.slotHeight - 4;
                  const cardHeight = Math.max(height - 4, alturaMinimaDesejada);
                  const isLinhaUnicaUltraCurta = cardHeight < 34;
                  const isEncaixeDividido = totalCols > 1;

                  const tooltipCard = `${apt.clienteNome} — ${apt.servico} (${apt.horarioInicio} - ${apt.horarioFim}) • ${statusCfg.label}${
                    apt.isRetorno ? ' • Retorno (R$ 0,00)' : ''
                  }${apt.comandaNumero ? ` • Comanda ${apt.comandaNumero}` : ''}${
                    isEncaixeDividido ? ' • Encaixe' : ''
                  }${apt.observacoes ? `\nObs: ${apt.observacoes}` : ''}`;

                  const moveAnim = controller.getCardMoveAnimation(apt, top);
                  const leftPercent = (colIndex / totalCols) * 100;
                  const widthPercent = 100 / totalCols;

                  const cardStyle: React.CSSProperties & Record<string, string | number> = {
                    top: `${top + 2}px`,
                    left: `calc(${leftPercent}% + 2px)`,
                    width: `calc(${widthPercent}% - 4px)`,
                    height: `${cardHeight}px`,
                    minHeight: `${cardHeight}px`,
                    backgroundColor: controller.isLightTheme ? '#fcfaf5' : '#15120b',
                    backgroundImage: controller.isLightTheme
                      ? `linear-gradient(135deg, ${hexToRgba(corStatus, 0.16)} 0%, ${hexToRgba(corStatus, 0.07)} 100%)`
                      : `linear-gradient(135deg, ${hexToRgba(corStatus, 0.34)} 0%, ${hexToRgba(corStatus, 0.18)} 100%)`,
                    borderColor: moveAnim.isMoving
                      ? '#e9c340'
                      : hexToRgba(corStatus, controller.isLightTheme ? 0.45 : 0.6),
                    borderLeftColor: corStatus,
                  };
                  if (moveAnim.isMoving) {
                    cardStyle['--move-from-x'] = `${moveAnim.moveFromX}px`;
                    cardStyle['--move-from-y'] = `${moveAnim.moveFromY}px`;
                  }

                  return (
                    <div
                      key={apt.id}
                      ref={moveAnim.isMoving ? controller.movingCardRef : undefined}
                      className={`group/card absolute rounded-md overflow-hidden text-xs cursor-pointer transition-transform duration-150 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:z-40 hover:!h-auto border border-l-[3px] text-[#eae2d3] ${
                        controller.isLightTheme
                          ? 'shadow-sm hover:shadow-[0_10px_24px_rgba(31,27,19,0.16)]'
                          : 'shadow-md hover:shadow-[0_12px_28px_rgba(0,0,0,0.75)]'
                      } ${
                        moveAnim.isMoving ? 'animate-card-glide z-[45] ring-2 ring-[#e9c340]/70' : 'z-10'
                      } ${
                        isLinhaUnicaUltraCurta
                          ? `${isEncaixeDividido ? 'px-1' : 'px-1.5'} py-0.5 flex items-center justify-between gap-1 hover:py-1`
                          : `${isEncaixeDividido ? 'px-1' : 'px-1.5'} py-0.5 flex flex-col justify-center gap-0.5 hover:py-1`
                      }`}
                      style={cardStyle}
                      role="button"
                      title={tooltipCard}
                      aria-label={`Agendamento de ${apt.clienteNome} — ${apt.servico}${apt.isRetorno ? ' (Retorno)' : ''}${apt.comandaNumero ? ` — Comanda ${apt.comandaNumero}` : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        controller.handleCardClick(apt);
                      }}
                    >
                      {isLinhaUnicaUltraCurta ? (
                        <>
                          <div className="flex items-center gap-1 min-w-0 flex-1">
                            <span className="font-sora font-semibold text-[11px] text-[#eae2d3] truncate group-hover/card:whitespace-normal leading-tight">
                              {apt.clienteNome}
                            </span>
                            <span className="font-inter text-[9px] text-[#eae2d3]/75 truncate leading-tight">
                              • {apt.servico}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {apt.isRetorno && (
                              <span
                                className="bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/45 px-1 py-0.5 rounded font-mono text-[7px] font-bold uppercase leading-none"
                                title="Retorno (sem cobrança — R$ 0,00)"
                              >
                                RET
                              </span>
                            )}
                            {apt.comandaNumero && (
                              <button
                                type="button"
                                className="bg-[#110e06]/85 hover:bg-[#10b981] hover:text-[#000] text-[#6ee7b7] border border-[#10b981]/50 px-1 py-0.5 rounded font-mono text-[7.5px] font-bold transition-all cursor-pointer z-20 shrink-0 leading-none"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  controller.handleAbrirComandaDireta(apt);
                                }}
                                title={`Clique para ver detalhes da Comanda ${apt.comandaNumero}`}
                              >
                                {apt.comandaNumero}
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Linha 1: Nome da cliente + selo Retorno + Comanda */}
                          <div className="flex items-center justify-between gap-1 min-w-0">
                            <span className="font-sora font-semibold text-[12px] text-[#eae2d3] truncate group-hover/card:whitespace-normal leading-tight min-w-0 flex-1">
                              {apt.clienteNome}
                            </span>
                            {(apt.isRetorno || apt.comandaNumero) && (
                              <div className="flex items-center gap-1 shrink-0">
                                {apt.isRetorno && (
                                  <span
                                    className="bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/45 px-1 py-0.5 rounded font-mono text-[7px] font-bold uppercase leading-none"
                                    title="Retorno (sem cobrança — R$ 0,00)"
                                  >
                                    {isEncaixeDividido ? 'RET' : 'RETORNO'}
                                  </span>
                                )}
                                {apt.comandaNumero && (
                                  <button
                                    type="button"
                                    className="bg-[#110e06]/85 hover:bg-[#10b981] hover:text-[#000] text-[#6ee7b7] border border-[#10b981]/50 px-1 py-0.5 rounded font-mono text-[7.5px] font-bold transition-all cursor-pointer z-20 shrink-0 leading-none"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      controller.handleAbrirComandaDireta(apt);
                                    }}
                                    title={`Clique para ver detalhes da Comanda ${apt.comandaNumero}`}
                                  >
                                    {apt.comandaNumero}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Linha 2: Serviço agendado */}
                          <div className="font-inter text-[10px] text-[#eae2d3]/80 truncate group-hover/card:whitespace-normal leading-tight min-w-0">
                            {apt.servico}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal de Confirmação para Criar Exceção Atendimento Extra */}
      {controller.confirmModalData && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true">
          <div className="bg-[#1f1b13] border border-[#38342b] rounded-xl w-full max-w-md shadow-2xl p-6 font-inter text-[#eae2d3] relative animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-[#e9c340]/15 border border-[#e9c340]/40 flex items-center justify-center text-[#e9c340] mb-4">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>

            <h3 className="font-sora font-bold text-lg text-[#eae2d3] mb-2">Horário fora do expediente</h3>
            <p className="font-inter text-xs text-[#d0c6af] leading-relaxed mb-6">
              Esse horário está fora do expediente de <strong className="text-[#e9c340]">{controller.confirmModalData.profNome}</strong> ({controller.confirmModalData.horario}). Deseja criar uma exceção de Atendimento Extra para agendar aqui?
            </p>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#38342b]">
              <button
                type="button"
                className="px-4 py-2 rounded-md text-xs font-medium text-[#99907b] hover:text-[#eae2d3] hover:bg-[#2d2a20] transition-colors cursor-pointer"
                onClick={controller.handleCancelarConfirmacao}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[#e9c340] hover:bg-[#b8960c] text-[#3c2f00] transition-all cursor-pointer shadow-md flex items-center gap-1.5"
                onClick={controller.handleConfirmarCriarExcecao}
              >
                <ThreeDotsIcon className="w-3.5 h-3.5" />
                <span>Criar Exceção e Agendar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
