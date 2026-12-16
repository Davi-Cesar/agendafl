import React from 'react';
import { useCriarComandaViewController, CriarComandaViewProps } from './controller';
import { ModalAdicionarServico } from '../../components/ModalAdicionarServico';
import { ModalDescontoItem } from '../../components/ModalDescontoItem';
import { FORMAS_PAGAMENTO_OPTIONS } from '../../types/comandas.types';
import { formatCurrency, formatarDataNascimentoBR } from '@shared/lib/utils';
import { NumberInput } from '@shared/ui/NumberInput';
import { ModalProgressBar } from '@shared/ui/ModalProgressBar';

export function CriarComandaView({ dados }: CriarComandaViewProps) {
  const controller = useCriarComandaViewController(dados);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#16130b] text-[#eae2d3] font-inter overflow-y-auto p-6">
      <ModalProgressBar
        ativo={controller.salvandoFinalizacao}
        mensagem="Finalizando comanda e registrando pagamento..."
        className="-mx-6 -mt-6 mb-5 shrink-0"
      />

      {/* Cabeçalho */}
      <header className="flex items-center justify-between border-b border-[#38342b] pb-4 mb-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            className="text-xs font-mono text-[#99907b] hover:text-[#e9c340] flex items-center gap-1 transition-colors cursor-pointer"
            onClick={controller.handleVoltar}
          >
            &larr; Voltar para Agenda
          </button>
          <h1 className="font-sora font-bold text-2xl text-[#eae2d3]">
            Comanda {controller.dados?.comandaNumero || '#6094'}
          </h1>
          <span className="bg-[#e9c340]/15 text-[#e9c340] border border-[#e9c340]/40 font-mono text-[11px] px-3 py-0.5 rounded-full uppercase font-semibold">
            RASCUNHO
          </span>
        </div>
      </header>

      {/* Banner de Aniversário de HOJE (mesmo se já tiver usado o cupom) */}
      {controller.isAniversarianteHoje && !controller.elegibilidadeAniversario.elegivel && (
        <div className="mb-6 bg-[#2d2a20] border-2 border-[#e9c340]/80 rounded-xl p-4 shadow-lg flex items-center gap-3.5 animate-in fade-in">
          <div className="w-10 h-10 rounded-full bg-[#e9c340]/20 border border-[#e9c340]/60 flex items-center justify-center text-xl shrink-0">
            🎂
          </div>
          <div>
            <h4 className="font-sora font-bold text-sm text-[#e9c340] flex items-center gap-2">
              🎉 Hoje é o Aniversário de {controller.dados?.clienteNome || controller.cliente?.nome || 'este cliente'}!
            </h4>
            <p className="text-xs text-[#d0c6af] mt-0.5">
              Não se esqueça de desejar um <strong>Feliz Aniversário</strong> em nome de toda a equipe do salão! 🥳
            </p>
          </div>
        </div>
      )}

      {/* Banner de Sugestão de Aniversário (quando elegível ao cupom) */}
      {controller.elegibilidadeAniversario.elegivel && (
        <div className="mb-6">
          {!controller.itemComCupomAniversario ? (
            <div className="bg-[#2d2a20] border border-[#e9c340]/50 rounded-xl p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-[#e9c340]/20 border border-[#e9c340]/40 flex items-center justify-center text-xl shrink-0">
                  🎂
                </div>
                <div>
                  <h4 className="font-sora font-bold text-sm text-[#e9c340] flex items-center gap-2">
                    {controller.isAniversarianteHoje
                      ? '🎉 Hoje é Aniversário do Cliente!'
                      : '🎂 Cliente Aniversariante deste Mês!'}
                    {controller.isAniversarianteHoje && (
                      <span className="text-[10px] font-bold font-mono uppercase bg-[#e9c340] text-[#3c2f00] px-2 py-0.5 rounded-full shadow-sm">
                        É HOJE!
                      </span>
                    )}
                  </h4>
                  <p className="text-xs text-[#d0c6af] mt-0.5">
                    {controller.isAniversarianteHoje
                      ? `Deseje parabéns e aplique o cupom comemorativo de 10% de desconto em um serviço!`
                      : 'Ofereça 10% de desconto de aniversário em um dos serviços desta comanda (uso único no ano).'}
                  </p>
                </div>
              </div>

              {controller.itens.length === 1 ? (
                <button
                  type="button"
                  onClick={() => controller.handleAplicarCupomAniversario(controller.itens[0].id)}
                  className="px-4 py-2 bg-[#e9c340] hover:bg-[#b8960c] text-[#3c2f00] font-sora font-bold text-xs rounded-lg shadow-md transition-all cursor-pointer shrink-0"
                >
                  Aplicar 10% no Serviço
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#99907b] hidden md:inline">Clique em "+ Desconto" na tabela abaixo para escolher o item.</span>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#10b981]/15 border border-[#10b981]/40 rounded-xl p-4 shadow-md flex items-center justify-between gap-4 animate-in fade-in">
              <div className="flex items-center gap-3">
                <span className="text-xl">🎉</span>
                <div>
                  <span className="font-sora font-bold text-xs text-[#10b981] block">
                    Cupom de Aniversário (10%) Aplicado!
                  </span>
                  <span className="text-xs text-[#d0c6af]">
                    Serviço contemplado: <strong>{controller.itemComCupomAniversario.descricao}</strong>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={controller.handleRemoverCupomAniversario}
                className="px-3 py-1.5 bg-[#93000a]/20 hover:bg-[#93000a]/40 text-[#ffb4ab] border border-[#ffb4ab]/30 rounded-md text-xs font-semibold transition-colors cursor-pointer"
              >
                Remover Cupom
              </button>
            </div>
          )}
        </div>
      )}

      {/* Grid Principal (2 colunas) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Esquerda: Dados do Cliente + Tabela de Itens */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card: Dados do Cliente */}
          <div className="bg-[#1f1b13] border border-[#38342b] rounded-lg p-5 shadow-md">
            <h3 className="font-sora font-semibold text-sm text-[#e9c340] mb-4">Dados do Cliente</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs">
              <div>
                <span className="block font-mono text-[10px] text-[#99907b] uppercase mb-1">CLIENTE</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-[#eae2d3] text-sm">
                    {controller.dados?.clienteNome || controller.cliente?.nome || 'Cliente não identificado'}
                  </span>
                  {controller.isAniversarianteHoje && (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#e9c340]/20 text-[#e9c340] border border-[#e9c340]/60 shadow-[0_0_12px_rgba(233,195,64,0.35)]"
                      title="Hoje é o aniversário deste cliente!"
                    >
                      <span>🎂</span>
                      <span>Aniversariante do dia!</span>
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="block font-mono text-[10px] text-[#99907b] uppercase mb-1">HORÁRIO</span>
                <span className="font-mono text-[#eae2d3] text-sm">
                  {controller.dados?.horarioInicio || '09:30'} - {controller.dados?.horarioFim || '11:00'}
                </span>
              </div>
              {controller.cliente?.dataNascimento && (
                <div>
                  <span className="block font-mono text-[10px] text-[#99907b] uppercase mb-1">ANIVERSÁRIO</span>
                  <span className="font-mono text-[#eae2d3] text-sm flex items-center gap-1.5">
                    {formatarDataNascimentoBR(controller.cliente.dataNascimento)}
                    {controller.isAniversarianteHoje ? (
                      <span className="text-[#e9c340] font-bold text-xs bg-[#e9c340]/20 px-2 py-0.5 rounded border border-[#e9c340]/50 flex items-center gap-1">
                        🎂 É HOJE!
                      </span>
                    ) : controller.elegibilidadeAniversario.elegivel ? (
                      <span className="text-[#e9c340] text-xs font-mono" title="Aniversariante deste mês">
                        🎂 (este mês)
                      </span>
                    ) : null}
                  </span>
                </div>
              )}
            </div>

            {/* Observações do Agendamento / Comanda */}
            <div className="mt-4 pt-4 border-t border-[#38342b]">
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-mono text-[10px] text-[#e9c340] uppercase font-semibold flex items-center gap-1.5">
                  <span>📝 OBSERVAÇÕES DO AGENDAMENTO / ATENDIMENTO</span>
                </label>
                {controller.dados?.observacoes && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#e9c340]/15 text-[#e9c340] border border-[#e9c340]/40">
                    Vinda do Agendamento
                  </span>
                )}
              </div>
              <textarea
                value={controller.observacoes}
                onChange={(e) => controller.setObservacoes(e.target.value)}
                rows={2}
                placeholder="Nenhuma observação registrada no agendamento. Você pode digitar notas aqui..."
                className={`w-full rounded-md px-3 py-2 text-xs text-[#eae2d3] placeholder-[#99907b]/60 outline-none transition-all resize-none ${
                  controller.observacoes.trim()
                    ? 'bg-[#e9c340]/10 border border-[#e9c340]/50 focus:border-[#e9c340]'
                    : 'bg-[#110e06] border border-[#38342b] focus:border-[#e9c340]'
                }`}
              />
            </div>
          </div>

          {/* Card: Itens da Comanda */}
          <div className="bg-[#1f1b13] border border-[#38342b] rounded-lg p-5 shadow-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-sora font-semibold text-sm text-[#e9c340]">Itens da Comanda</h3>
              <span className="font-mono text-xs text-[#99907b]">
                {controller.itens.length} {controller.itens.length === 1 ? 'Item' : 'Itens'}
              </span>
            </div>

            {/* Tabela de Itens */}
            <div className="overflow-x-auto border-b border-[#38342b] pb-4 mb-4">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#38342b] font-mono text-[#99907b]">
                    <th className="pb-3 px-2 font-medium">DESCRIÇÃO</th>
                    <th className="pb-3 px-2 font-medium">PROFISSIONAL</th>
                    <th className="pb-3 px-2 font-medium text-center">QTD</th>
                    <th className="pb-3 px-2 font-medium text-right">UNITÁRIO</th>
                    <th className="pb-3 px-2 font-medium text-center">DESCONTO</th>
                    <th className="pb-3 px-2 font-medium text-right">TOTAL</th>
                    <th className="pb-3 px-2 font-medium text-right">AÇÕES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#38342b]/50">
                  {controller.itens.map((item) => {
                    const descValor = controller.calcularDescontoItem(item);
                    const totalLinhaBruto = item.quantidade * item.valorUnitario;
                    const totalLinhaLiquido = Math.max(0, totalLinhaBruto - descValor);
                    const temDesconto = descValor > 0;
                    const isAniversario = item.desconto?.origem === 'aniversario';

                    return (
                      <tr key={item.id} className="hover:bg-[#2d2a20]/40 transition-colors">
                        <td className="py-3.5 px-2 font-medium text-[#eae2d3]">
                          {item.descricao}
                        </td>
                        <td className="py-3.5 px-2 text-[#d0c6af]">{item.profissional}</td>
                        <td className="py-3.5 px-2 text-center font-mono text-[#eae2d3]">
                          {item.quantidade}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-[#eae2d3]">
                          {formatCurrency(item.valorUnitario)}
                        </td>

                        {/* Coluna Desconto por Item */}
                        <td className="py-3.5 px-2 text-center">
                          {temDesconto ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => controller.abrirModalDesconto(item)}
                                className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border cursor-pointer transition-all ${
                                  isAniversario
                                    ? 'bg-[#e9c340]/20 text-[#e9c340] border-[#e9c340]/40 hover:bg-[#e9c340]/30'
                                    : 'bg-[#2d2a20] text-[#d0c6af] border-[#38342b] hover:border-[#e9c340]'
                                }`}
                                title="Clique para editar este desconto"
                              >
                                {isAniversario ? '🎂 Aniversário (-10%)' : `🏷️ -${formatCurrency(descValor)}`}
                              </button>
                              <button
                                type="button"
                                onClick={() => controller.handleRemoverDescontoItem(item.id)}
                                className="text-[#ffb4ab] hover:text-[#93000a] text-xs font-bold p-0.5 cursor-pointer"
                                title="Remover desconto deste item"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => controller.abrirModalDesconto(item)}
                              className="px-2 py-1 rounded border border-dashed border-[#38342b] hover:border-[#e9c340] text-[#99907b] hover:text-[#e9c340] text-[11px] font-mono transition-colors cursor-pointer"
                            >
                              + Desconto
                            </button>
                          )}
                        </td>

                        {/* Total da Linha (Líquido) */}
                        <td className="py-3.5 px-2 text-right font-mono font-semibold">
                          {temDesconto ? (
                            <div className="flex flex-col items-end">
                              <span className="text-[10px] text-[#99907b] line-through font-normal">
                                {formatCurrency(totalLinhaBruto)}
                              </span>
                              <span className="text-[#e9c340]">
                                {formatCurrency(totalLinhaLiquido)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[#eae2d3]">
                              {formatCurrency(totalLinhaBruto)}
                            </span>
                          )}
                        </td>

                        {/* Ações */}
                        <td className="py-3.5 px-2 text-right">
                          <button
                            type="button"
                            className="text-[#ffb4ab] hover:text-[#93000a] text-xs font-medium transition-colors cursor-pointer"
                            onClick={() => controller.handleRemoverItem(item.id)}
                          >
                            Remover
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {controller.itens.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#99907b] text-xs">
                        Nenhum item adicionado à comanda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Botão + ADICIONAR SERVIÇO */}
            <button
              type="button"
              className="w-full py-3 border-2 border-dashed border-[#38342b] hover:border-[#e9c340] bg-[#110e06]/50 hover:bg-[#110e06] rounded-lg text-xs font-mono text-[#eae2d3] flex items-center justify-center gap-2 transition-all cursor-pointer group"
              onClick={() => controller.setModalAdicionarAberto(true)}
            >
              <span className="w-5 h-5 rounded-full border border-[#99907b] group-hover:border-[#e9c340] flex items-center justify-center text-sm font-bold text-[#99907b] group-hover:text-[#e9c340]">
                +
              </span>
              <span>ADICIONAR SERVIÇO</span>
            </button>
          </div>
        </div>

        {/* Coluna Direita: Resumo Financeiro & Forma de Pagamento */}
        <div>
          <div className="bg-[#1f1b13] border border-[#38342b] rounded-lg p-5 space-y-6 shadow-md">
            <div>
              <span className="block font-mono text-[10px] text-[#99907b] uppercase tracking-wider mb-3">
                RESUMO DE VALORES
              </span>

              <div className="space-y-3 text-xs border-b border-[#38342b] pb-4">
                <div className="flex justify-between items-center text-[#d0c6af]">
                  <span>Subtotal</span>
                  <span className="font-mono text-[#eae2d3] font-semibold">
                    {formatCurrency(controller.subtotal)}
                  </span>
                </div>

                <div className="flex justify-between items-center text-[#d0c6af]">
                  <span>Descontos</span>
                  <span className={`font-mono font-semibold ${controller.desconto > 0 ? 'text-[#e9c340]' : 'text-[#eae2d3]'}`}>
                    {controller.desconto > 0 ? `- ${formatCurrency(controller.desconto)}` : 'R$ 0,00'}
                  </span>
                </div>

                {controller.itemComCupomAniversario && (
                  <div className="bg-[#e9c340]/10 border border-[#e9c340]/30 rounded px-2.5 py-1.5 text-[11px] text-[#e9c340] flex items-center justify-between">
                    <span>🎂 Cupom de Aniversário (10%)</span>
                    <span className="font-mono font-bold">
                      - {formatCurrency(controller.calcularDescontoItem(controller.itemComCupomAniversario))}
                    </span>
                  </div>
                )}

                {/* Desconto Geral na Comanda (antes de finalizar) */}
                <div className="bg-[#110e06] border border-[#38342b] rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#99907b] uppercase tracking-wider">
                      DESCONTO NA COMANDA
                    </span>
                    {controller.descontoGeralValor > 0 && (
                      <button
                        type="button"
                        onClick={controller.handleLimparDescontoGeral}
                        className="text-[10px] font-mono text-[#ffb4ab] hover:text-[#93000a] transition-colors cursor-pointer"
                      >
                        Remover
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="grid grid-cols-2 bg-[#16130b] p-0.5 rounded-md border border-[#38342b] shrink-0">
                      <button
                        type="button"
                        onClick={() => controller.handleAlterarDescontoGeralTipo('valor_fixo')}
                        className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded transition-all cursor-pointer ${
                          controller.descontoGeralTipo === 'valor_fixo'
                            ? 'bg-[#e9c340] text-[#3c2f00] shadow-xs'
                            : 'text-[#99907b] hover:text-[#eae2d3]'
                        }`}
                      >
                        R$
                      </button>
                      <button
                        type="button"
                        onClick={() => controller.handleAlterarDescontoGeralTipo('percentual')}
                        className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded transition-all cursor-pointer ${
                          controller.descontoGeralTipo === 'percentual'
                            ? 'bg-[#e9c340] text-[#3c2f00] shadow-xs'
                            : 'text-[#99907b] hover:text-[#eae2d3]'
                        }`}
                      >
                        %
                      </button>
                    </div>

                    <NumberInput
                      min={0}
                      max={controller.descontoGeralTipo === 'percentual' ? 100 : controller.basePosItens}
                      step={controller.descontoGeralTipo === 'percentual' ? 1 : 5}
                      value={controller.descontoGeralInput}
                      onChange={controller.handleAlterarDescontoGeralValor}
                      prefix={controller.descontoGeralTipo === 'percentual' ? '%' : 'R$'}
                      placeholder={controller.descontoGeralTipo === 'percentual' ? '0' : '0,00'}
                      disabled={controller.basePosItens <= 0}
                      className="flex-1 h-8 bg-[#16130b]"
                      inputClassName="py-1 text-xs font-mono"
                    />
                  </div>

                  {controller.descontoGeralValor > 0 && (
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#e9c340] pt-0.5">
                      <span>
                        Desconto geral
                        {controller.descontoGeralTipo === 'percentual'
                          ? ` (${controller.descontoGeralInput}%)`
                          : ''}
                      </span>
                      <span className="font-bold">- {formatCurrency(controller.descontoGeralValor)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Total Geral */}
              <div className="flex justify-between items-center pt-3">
                <span className="font-sora font-semibold text-sm text-[#eae2d3]">Total a Pagar</span>
                <span className="font-mono text-2xl font-bold text-[#e9c340]">
                  {formatCurrency(controller.total)}
                </span>
              </div>
            </div>

            {/* Seção Forma de Pagamento (1, 2 ou 3 formas diferentes — ocultada quando total = R$ 0,00) */}
            <div className="border-t border-[#38342b] pt-4 space-y-3">
              {controller.total <= 0 ? (
                <div className="bg-[#38bdf8]/10 border border-[#38bdf8]/40 rounded-lg p-3.5 space-y-1">
                  <span className="block font-mono text-[11px] font-bold text-[#38bdf8] uppercase">
                    ✓ Atendimento sem cobrança (R$ 0,00)
                  </span>
                  <p className="text-[11px] text-[#d0c6af] leading-snug">
                    Retorno ou serviço gratuito. Não é necessário informar forma de pagamento — nenhuma cobrança ou comissão será lançada no caixa.
                  </p>
                </div>
              ) : (
                <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="block font-mono text-[10px] text-[#99907b] uppercase tracking-wider">
                  FORMA DE PAGAMENTO
                </span>

                <div className="inline-flex items-center bg-[#110e06] border border-[#38342b] rounded-md p-0.5">
                  {([1, 2, 3] as const).map((qtd) => {
                    const ativo = controller.pagamentosForm.length === qtd;
                    return (
                      <button
                        key={qtd}
                        type="button"
                        onClick={() => controller.handleSelecionarQtdFormas(qtd)}
                        className={`px-2 py-0.5 rounded font-mono text-[10px] transition-all cursor-pointer ${
                          ativo
                            ? 'bg-[#e9c340] text-[#3c2f00] font-bold shadow-xs'
                            : 'text-[#99907b] hover:text-[#eae2d3]'
                        }`}
                        title={`Dividir pagamento em ${qtd} ${qtd === 1 ? 'forma' : 'formas diferentes'}`}
                      >
                        {qtd} {qtd === 1 ? 'Forma' : 'Formas'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Blocos dinâmicos de 1 até 3 Formas de Pagamento */}
              <div className="space-y-3">
                {controller.pagamentosForm.map((pg, idx) => {
                  const isDividido = controller.pagamentosForm.length > 1;
                  const outrasFormasUsadas = controller.pagamentosForm
                    .filter((_, oIdx) => oIdx !== idx)
                    .map((p) => p.forma);

                  return (
                    <div
                      key={pg.id}
                      className={`space-y-2 ${idx > 0 ? 'pt-3 border-t border-[#38342b]/60' : ''}`}
                    >
                      {isDividido && (
                        <div className="flex items-center justify-between">
                          <span className="block font-mono text-[10px] text-[#e9c340] font-semibold">
                            {idx + 1}ª FORMA DE PAGAMENTO:
                          </span>
                          <button
                            type="button"
                            onClick={() => controller.handleRemoverFormaPagamento(idx)}
                            className="text-[10px] font-mono text-[#ffb4ab] hover:text-[#93000a] transition-colors cursor-pointer"
                            title={`Remover ${idx + 1}ª forma de pagamento`}
                          >
                            Remover
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        {FORMAS_PAGAMENTO_OPTIONS.map((opt) => {
                          const ativo = pg.forma === opt.id;
                          const usadaEmOutra = isDividido && outrasFormasUsadas.includes(opt.id);

                          return (
                            <button
                              key={`${pg.id}-${opt.id}`}
                              type="button"
                              className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                ativo
                                  ? usadaEmOutra
                                    ? 'bg-[#93000a]/25 border-[#ffb4ab] text-[#ffb4ab] font-bold shadow-md'
                                    : 'bg-[#2d2a20] border-[#e9c340] text-[#e9c340] font-bold shadow-md'
                                  : usadaEmOutra
                                  ? 'bg-[#110e06]/60 border-[#38342b]/60 text-[#99907b]/50 hover:border-[#99907b] hover:text-[#d0c6af]'
                                  : 'bg-[#110e06] border-[#38342b] text-[#99907b] hover:border-[#99907b] hover:text-[#eae2d3]'
                              }`}
                              onClick={() => controller.handleAlterarFormaPagamento(idx, opt.id)}
                              title={
                                usadaEmOutra
                                  ? 'Esta forma já foi selecionada em outra parcela'
                                  : opt.label
                              }
                            >
                              <span className="font-mono text-[11px] uppercase tracking-wider">
                                {opt.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {isDividido && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="font-mono text-xs text-[#99907b] shrink-0">
                            Valor {idx + 1}ª Forma: R$
                          </span>
                          <NumberInput
                            min={0}
                            max={controller.total}
                            step={5}
                            value={pg.valor}
                            onChange={(val) => controller.handleAlterarValorPagamento(idx, val)}
                            className="flex-1 h-8"
                            inputClassName="py-1 text-xs"
                            placeholder="0,00"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Resumo de conferência da divisão (quando houver 2 ou 3 formas) */}
              {controller.pagamentosForm.length > 1 && (
                <div className="bg-[#110e06] border border-[#38342b] rounded-lg p-3 space-y-2 text-[11px] font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#99907b]">
                      Soma: <strong className="text-[#eae2d3]">{formatCurrency(controller.somaPagamentos)}</strong>
                    </span>
                    {controller.pagamentoFechado ? (
                      <span className="text-[#10b981] font-bold">✓ Valor fechado</span>
                    ) : controller.diferencaPagamento > 0 ? (
                      <span className="text-[#e9c340] font-bold">
                        Faltam {formatCurrency(controller.diferencaPagamento)}
                      </span>
                    ) : (
                      <span className="text-[#ffb4ab] font-bold">
                        Excedeu {formatCurrency(Math.abs(controller.diferencaPagamento))}
                      </span>
                    )}
                  </div>

                  {controller.temFormasDuplicadas && (
                    <div className="text-[#ffb4ab] text-[10px]">
                      ⚠ Escolha formas de pagamento diferentes para cada parcela.
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={controller.handleDistribuirPagamentosIgualmente}
                      className="text-[10px] text-[#e9c340] hover:underline cursor-pointer"
                    >
                      Distribuir igualmente
                    </button>
                  </div>
                </div>
              )}
                </>
              )}
            </div>

            {/* Alerta de Erro de Finalização */}
            {controller.erroFinalizacao && (
              <div className="p-3 bg-[#93000a]/20 border border-[#ffb4ab]/40 rounded-lg text-xs text-[#ffb4ab]">
                <strong>Erro ao finalizar:</strong> {controller.erroFinalizacao}
              </div>
            )}

            {/* Botões de Ação */}
            <div className="space-y-3 pt-4 border-t border-[#38342b]">
              <button
                type="button"
                disabled={controller.salvandoFinalizacao}
                className="w-full bg-[#e9c340] hover:bg-[#b8960c] disabled:opacity-50 text-[#3c2f00] font-sora font-bold py-3.5 rounded-lg text-sm transition-all cursor-pointer shadow-lg hover:scale-[1.01]"
                onClick={controller.handleFinalizar}
              >
                {controller.salvandoFinalizacao ? 'FINALIZANDO...' : 'FINALIZAR COMANDA'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  className="text-[#ffb4ab] hover:text-[#93000a] font-mono text-xs uppercase font-semibold transition-colors cursor-pointer"
                  onClick={controller.descartarComandaEmEdicao}
                >
                  CANCELAR / DESCARTAR
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Adicionar Serviço */}
      <ModalAdicionarServico
        aberto={controller.modalAdicionarAberto}
        onFechar={() => controller.setModalAdicionarAberto(false)}
        onAdicionar={controller.handleAdicionarItem}
      />

      {/* Modal Desconto no Item */}
      <ModalDescontoItem
        aberto={controller.modalDescontoAberto}
        onClose={controller.fecharModalDesconto}
        item={controller.itemSelecionadoDesconto}
        cliente={controller.cliente}
        itemComAniversarioId={controller.itemComCupomAniversario?.id || null}
        onAplicarAniversario={controller.handleAplicarCupomAniversario}
        onAplicarManual={controller.handleAplicarDescontoManual}
        onRemoverDesconto={controller.handleRemoverDescontoItem}
      />
    </div>
  );
}
