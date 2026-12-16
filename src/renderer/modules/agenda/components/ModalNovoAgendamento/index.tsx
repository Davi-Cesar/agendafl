import React from 'react';
import { useModalNovoAgendamentoController } from './controller';
import { DatePicker } from '@shared/ui/DatePicker';
import { ModalProgressBar } from '@shared/ui/ModalProgressBar';
import { formatarCelular } from '@shared/lib/formatters';

export function ModalNovoAgendamento() {
  const controller = useModalNovoAgendamentoController();

  if (!controller.aberto) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true">
      <div className="bg-[#1f1b13] border border-[#38342b] rounded-lg w-full max-w-lg shadow-2xl p-6 font-inter text-[#eae2d3] relative overflow-hidden animate-in fade-in zoom-in duration-150">
        <ModalProgressBar
          ativo={controller.carregando}
          mensagem="Salvando agendamento..."
          className="-mx-6 -mt-6 mb-4"
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#38342b] pb-4 mb-4">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-sora font-semibold text-lg text-[#eae2d3]">
              {controller.isRetorno ? 'Novo Retorno' : 'Novo Agendamento'}
            </h2>
            {controller.isRetorno && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/40">
                Sem cobrança • R$ 0,00
              </span>
            )}
          </div>
          <button
            type="button"
            className="text-[#99907b] hover:text-[#eae2d3] p-1 transition-colors"
            onClick={controller.fecharModal}
            aria-label="Fechar modal"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Mensagem de Erro */}
        {controller.erro && (
          <div className="bg-[#93000a]/20 border border-[#ffb4ab]/30 text-[#ffb4ab] text-xs p-3 rounded-md mb-4">
            {controller.erro}
          </div>
        )}

        {/* Form Body */}
        <form id="modal-agendamento-form" onSubmit={controller.handleSubmit} className="space-y-4" autoComplete="off">
          {/* CLIENTE */}
          <div className="relative">
            <label className="block text-xs font-mono text-[#99907b] mb-1">
              CLIENTE
            </label>
            <div className="relative flex items-center">
              <svg className="w-4 h-4 text-[#99907b] absolute left-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                className="w-full bg-[#110e06] border border-[#38342b] focus:border-[#e9c340] outline-none rounded-md pl-9 pr-3 py-2 text-xs text-[#eae2d3] placeholder-[#99907b] transition-all"
                type="text"
                placeholder="Buscar cliente por nome ou telefone..."
                value={controller.clienteNome}
                onChange={(e) => {
                  controller.setClienteNome(e.target.value);
                  controller.setAutocompleteVisible(true);
                }}
                required
              />
            </div>

            {controller.autocompleteVisible &&
              (controller.matchesAutocomplete.length > 0 || controller.buscandoClientes) && (
                <ul className="absolute top-full left-0 right-0 mt-1 bg-[#1f1b13] border border-[#38342b] rounded-md shadow-xl max-h-44 overflow-y-auto z-20 divide-y divide-[#38342b]">
                  {controller.buscandoClientes && controller.matchesAutocomplete.length === 0 ? (
                    <li className="px-3 py-2 text-xs text-[#99907b]">Buscando clientes...</li>
                  ) : (
                    controller.matchesAutocomplete.map((item) => (
                      <li
                        key={item.id}
                        className="px-3 py-2 text-xs hover:bg-[#2d2a20] cursor-pointer flex justify-between items-center gap-2"
                        onClick={() => controller.handleSelectCliente(item)}
                      >
                        <span className="font-medium text-[#eae2d3] truncate">{item.nome}</span>
                        <span className="font-mono text-[11px] text-[#99907b] shrink-0">
                          {item.telefone ? formatarCelular(item.telefone) : 'Sem telefone'}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              )}
          </div>

          {/* SERVIÇO & PROFISSIONAL (2 colunas) */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#99907b] mb-1">
                SERVIÇO
              </label>
              <select
                className="w-full bg-[#110e06] border border-[#38342b] focus:border-[#e9c340] outline-none rounded-md px-3 py-2 text-xs text-[#eae2d3] transition-all disabled:opacity-60"
                value={controller.servico}
                onChange={(e) => controller.setServico(e.target.value)}
                disabled={controller.carregandoServicos || controller.servicosList.length === 0}
                required
              >
                {controller.carregandoServicos ? (
                  <option value="" disabled>
                    Carregando serviços...
                  </option>
                ) : controller.servicosList.length === 0 ? (
                  <option value="" disabled>
                    Nenhum serviço vinculado
                  </option>
                ) : (
                  controller.servicosList.map((s) => (
                    <option key={s.id} value={s.nome}>
                      {s.nome} ({s.duracaoMinutos} min)
                    </option>
                  ))
                )}
              </select>
              {!controller.carregandoServicos && controller.profissionalId && controller.servicosList.length === 0 && (
                <p className="mt-1 text-[10px] text-[#ffb4ab]">
                  Este profissional não possui serviços vinculados.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-mono text-[#99907b] mb-1">
                PROFISSIONAL
              </label>
              <select
                className="w-full bg-[#110e06] border border-[#38342b] focus:border-[#e9c340] outline-none rounded-md px-3 py-2 text-xs text-[#eae2d3] transition-all"
                value={controller.profissionalId}
                onChange={(e) => controller.handleProfissionalChange(e.target.value)}
                required
              >
                <option value="" disabled>
                  Selecione o profissional
                </option>
                {controller.profissionais.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* DATA & HORÁRIO (2 colunas) */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-[#99907b] mb-1">
                DATA
              </label>
              <DatePicker
                value={controller.data}
                onChange={(val) => controller.setData(val)}
                minDate={controller.hojeDate}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-mono text-[#99907b]">
                  HORÁRIO INÍCIO
                </label>
                {controller.isHorarioExcecao && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.2 rounded bg-[#e9c340]/20 text-[#e9c340] border border-[#e9c340]/40 font-bold">
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <circle cx="5" cy="12" r="2.3" />
                      <circle cx="12" cy="12" r="2.3" />
                      <circle cx="19" cy="12" r="2.3" />
                    </svg>
                    <span>Exceção</span>
                  </span>
                )}
              </div>
              <input
                className="w-full bg-[#110e06] border border-[#38342b] focus:border-[#e9c340] outline-none rounded-md px-3 py-2 text-xs text-[#eae2d3] transition-all"
                type="time"
                step="300"
                value={controller.horarioInicio}
                onChange={(e) => controller.setHorarioInicio(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Aviso de Encaixe no Mesmo Horário */}
          {controller.encaixesNoHorario.length > 0 && (
            <div className="bg-[#e9c340]/10 border border-[#e9c340]/45 rounded-md px-3.5 py-2.5 text-xs text-[#eae2d3] flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#e9c340]/20 text-[#e9c340] shrink-0 font-bold text-sm">
                +
              </span>
              <div>
                <strong className="text-[#e9c340] font-semibold">Encaixe no mesmo horário:</strong>{' '}
                Já existe atendimento agendado para{' '}
                <span className="font-semibold text-[#e9c340]">
                  {controller.encaixesNoHorario.map((a) => `${a.clienteNome} (${a.horarioInicio}-${a.horarioFim})`).join(', ')}
                </span>
                . Este agendamento será exibido lado a lado na grade.
              </div>
            </div>
          )}

          {/* Aviso de Exceção de Horário */}
          {controller.isHorarioExcecao && (
            <div className="bg-[#e9c340]/10 border border-[#e9c340]/40 rounded-md px-3.5 py-2.5 text-xs text-[#eae2d3] flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#e9c340]/20 text-[#e9c340] shrink-0">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="2.3" />
                  <circle cx="12" cy="12" r="2.3" />
                  <circle cx="19" cy="12" r="2.3" />
                </svg>
              </span>
              <div>
                <strong className="text-[#e9c340] font-semibold">Exceção nesse horário:</strong> O profissional selecionado não atende normalmente às{' '}
                <span className="font-mono font-semibold text-[#e9c340]">{controller.horarioInicio}</span> nesta data.
              </div>
            </div>
          )}

          {/* Opção de Retorno (não cobrado — R$ 0,00) */}
          <label
            className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all select-none ${
              controller.isRetorno
                ? 'bg-[#38bdf8]/10 border-[#38bdf8]/50'
                : 'bg-[#110e06] border-[#38342b] hover:border-[#99907b]'
            }`}
          >
            <input
              type="checkbox"
              checked={controller.isRetorno}
              onChange={(e) => controller.setIsRetorno(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#38bdf8] cursor-pointer shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-sora font-semibold text-xs text-[#eae2d3]">
                  Marcar como Retorno (não cobrado)
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/30 font-bold">
                  R$ 0,00
                </span>
              </div>
              <p className="text-[11px] text-[#99907b] mt-0.5 leading-snug">
                O retorno entra com valor R$ 0,00, não soma cobrança nem gera comissão no caixa.
              </p>
            </div>
          </label>

          {/* OBSERVAÇÕES */}
          <div>
            <label className="block text-xs font-mono text-[#99907b] mb-1">
              OBSERVAÇÕES (OPCIONAL)
            </label>
            <textarea
              className="w-full bg-[#110e06] border border-[#38342b] focus:border-[#e9c340] outline-none rounded-md p-3 text-xs text-[#eae2d3] placeholder-[#99907b] transition-all h-20 resize-none"
              placeholder="Adicione notas sobre o agendamento..."
              value={controller.observacoes}
              onChange={(e) => controller.setObservacoes(e.target.value)}
            />
          </div>
        </form>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#38342b] pt-4 mt-6">
          <button
            type="button"
            className="bg-transparent border border-[#38342b] hover:bg-[#2d2a20] text-[#eae2d3] px-4 py-2 rounded-md text-xs font-medium transition-all"
            onClick={controller.fecharModal}
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="modal-agendamento-form"
            className="bg-[#e9c340] hover:bg-[#b8960c] text-[#3c2f00] font-semibold px-5 py-2 rounded-md text-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
            disabled={controller.carregando}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            Confirmar Agendamento
          </button>
        </div>
      </div>
    </div>
  );
}
