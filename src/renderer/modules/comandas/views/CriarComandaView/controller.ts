import { useState, useCallback, useMemo, useEffect } from 'react';
import { useAgendaStore } from '@modules/agenda/store/agenda.store';
import { useComandasStore } from '../../store/comandas.store';
import { buscarClientePorIdNoSupabase } from '@modules/clientes/services/clientes.service';
import type { Cliente } from '@modules/clientes/schemas/cliente.schema';
import type { ComandaItem, FormaPagamentoTipo, DescontoTipo } from '../../schemas/comanda.schema';
import {
  verificarElegibilidadeAniversario,
  calcularTotaisComanda,
  calcularDescontoItem,
  isAniversarianteDoDia,
} from '../../utils/cupom.utils';

export interface CriarComandaViewProps {
  dados: any;
}

export function useCriarComandaViewController(dados: any) {
  const setComandaAtivaAgenda = useAgendaStore((s) => s.setComandaAtivaView);
  const setComandaAtivaComandas = useComandasStore((s) => s.setComandaAtivaView);
  const finalizarComanda = useComandasStore((s) => s.finalizarComanda);
  const vincularComanda = useAgendaStore((s) => s.vincularComanda);
  const atualizarStatusComandaVinc = useAgendaStore((s) => s.atualizarStatusComandaVinc);

  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [itens, setItens] = useState<ComandaItem[]>(() => {
    if (Array.isArray(dados?.itens) && dados.itens.length > 0) {
      return dados.itens;
    }
    return [
      {
        id: 'item-1',
        agendamentoId: dados?.agendamentoId,
        servicoId: dados?.servicoId,
        profissionalId: dados?.profissionalId,
        descricao: dados?.servico || 'Coloração + Tratamento',
        profissional: dados?.profissionalNome || 'Elena Rossi',
        quantidade: 1,
        valorUnitario: Number(dados?.valor || 120.0),
        desconto: null,
      },
    ];
  });
  const [observacoes, setObservacoes] = useState<string>(dados?.observacoes || '');

  const [modalAdicionarAberto, setModalAdicionarAberto] = useState<boolean>(false);
  const [modalDescontoAberto, setModalDescontoAberto] = useState<boolean>(false);
  const [itemSelecionadoDesconto, setItemSelecionadoDesconto] = useState<ComandaItem | null>(null);

  const [salvandoFinalizacao, setSalvandoFinalizacao] = useState<boolean>(false);
  const [erroFinalizacao, setErroFinalizacao] = useState<string | null>(null);

  // Controle de Desconto Geral da Comanda (antes de finalizar)
  const [descontoGeralTipo, setDescontoGeralTipoState] = useState<DescontoTipo>('valor_fixo');
  const [descontoGeralInput, setDescontoGeralInput] = useState<number>(0);

  // Controle de Formas de Pagamento (Forma Única vs 2 Formas)
  const [dividirPagamento, setDividirPagamentoState] = useState<boolean>(false);
  const [formaPagamento1, setFormaPagamento1] = useState<FormaPagamentoTipo>('pix_bricia');
  const [valorForma1, setValorForma1] = useState<number>(0);

  const [formaPagamento2, setFormaPagamento2] = useState<FormaPagamentoTipo>('dinheiro');
  const [valorForma2, setValorForma2] = useState<number>(0);

  // Cálculo consolidado de valores (itens + desconto geral da comanda)
  const { subtotal, descontosItens, descontoGeralValor, basePosItens, descontos, total } = useMemo(() => {
    return calcularTotaisComanda(
      itens,
      descontoGeralInput > 0
        ? { tipo: descontoGeralTipo, valor: descontoGeralInput }
        : null
    );
  }, [itens, descontoGeralTipo, descontoGeralInput]);

  const handleAlterarDescontoGeralTipo = useCallback((novoTipo: DescontoTipo) => {
    setDescontoGeralTipoState(novoTipo);
    setDescontoGeralInput(0);
  }, []);

  const handleAlterarDescontoGeralValor = useCallback(
    (valor: number) => {
      if (isNaN(valor) || valor <= 0) {
        setDescontoGeralInput(0);
        return;
      }
      if (descontoGeralTipo === 'percentual') {
        setDescontoGeralInput(Math.min(100, Number(valor.toFixed(2))));
      } else {
        setDescontoGeralInput(Math.min(basePosItens, Number(valor.toFixed(2))));
      }
    },
    [descontoGeralTipo, basePosItens]
  );

  const handleLimparDescontoGeral = useCallback(() => {
    setDescontoGeralInput(0);
  }, []);

  // Mantém a soma das 2 formas de pagamento sincronizada quando o total muda (ex.: desconto ou item alterado)
  useEffect(() => {
    if (!dividirPagamento) return;
    setValorForma1((prev1) => {
      const clamped1 = Number(Math.min(Math.max(0, prev1), total).toFixed(2));
      setValorForma2(Number(Math.max(0, total - clamped1).toFixed(2)));
      return clamped1;
    });
  }, [total, dividirPagamento]);

  const setDividirPagamento = useCallback((dividir: boolean) => {
    setDividirPagamentoState(dividir);
    if (dividir) {
      const metade = Number((total / 2).toFixed(2));
      const restante = Number((total - metade).toFixed(2));
      setValorForma1(metade);
      setValorForma2(restante);
    }
  }, [total]);

  const handleAlterarValorForma1 = useCallback((v: number) => {
    setValorForma1(v);
    setValorForma2(Number(Math.max(0, total - v).toFixed(2)));
  }, [total]);

  // Carrega dados completos do cliente (dataNascimento e cupomAniversarioUsadoEm)
  useEffect(() => {
    let ativo = true;
    if (dados?.clienteId) {
      buscarClientePorIdNoSupabase(dados.clienteId).then((res) => {
        if (ativo && res) setCliente(res);
      });
    }
    return () => {
      ativo = false;
    };
  }, [dados?.clienteId]);

  // Elegibilidade do cliente ao cupom de aniversário
  const elegibilidadeAniversario = useMemo(() => {
    return verificarElegibilidadeAniversario(cliente);
  }, [cliente]);

  // Verifica se HOJE é exatamente a data de aniversário do cliente
  const isAniversarianteHoje = useMemo(() => {
    return isAniversarianteDoDia(cliente);
  }, [cliente]);

  // Identifica se algum item da comanda já está utilizando o cupom de aniversário
  const itemComCupomAniversario = useMemo(() => {
    return itens.find((i) => i.desconto?.origem === 'aniversario') || null;
  }, [itens]);

  const handleVoltar = useCallback(() => {
    setComandaAtivaAgenda(null);
    setComandaAtivaComandas(null);
  }, [setComandaAtivaAgenda, setComandaAtivaComandas]);

  // Aplica cupom de aniversário (10% fixo) exclusivamente a um item
  const handleAplicarCupomAniversario = useCallback((itemId: string) => {
    setItens((prev) =>
      prev.map((item) => {
        // Se este for o item selecionado, aplica os 10% de aniversário
        if (item.id === itemId) {
          return {
            ...item,
            desconto: {
              tipo: 'percentual',
              valor: 10,
              origem: 'aniversario',
            },
          };
        }
        // Se qualquer outro item possuía o cupom de aniversário, limpa (limite de 1 por comanda)
        if (item.desconto?.origem === 'aniversario') {
          return {
            ...item,
            desconto: null,
          };
        }
        return item;
      })
    );
  }, []);

  // Remove cupom de aniversário
  const handleRemoverCupomAniversario = useCallback(() => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.desconto?.origem === 'aniversario') {
          return { ...item, desconto: null };
        }
        return item;
      })
    );
  }, []);

  // Aplica desconto manual com trava em 100% ou no valor total da linha
  const handleAplicarDescontoManual = useCallback(
    (itemId: string, tipo: DescontoTipo, valor: number) => {
      setItens((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;

          const totalLinhaBruto = item.quantidade * item.valorUnitario;
          let valFinal = valor;

          if (tipo === 'percentual') {
            valFinal = Math.min(100, Math.max(0, valor));
          } else {
            valFinal = Math.min(totalLinhaBruto, Math.max(0, valor));
          }

          return {
            ...item,
            desconto: {
              tipo,
              valor: valFinal,
              origem: 'manual',
            },
          };
        })
      );
    },
    []
  );

  // Remove qualquer desconto de um item
  const handleRemoverDescontoItem = useCallback((itemId: string) => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          return { ...item, desconto: null };
        }
        return item;
      })
    );
  }, []);

  const abrirModalDesconto = useCallback((item: ComandaItem) => {
    setItemSelecionadoDesconto(item);
    setModalDescontoAberto(true);
  }, []);

  const fecharModalDesconto = useCallback(() => {
    setItemSelecionadoDesconto(null);
    setModalDescontoAberto(false);
  }, []);

  const handleAdicionarItem = useCallback(
    (descricao: string, profissional: string, valor: number, servicoId?: string, profissionalId?: string) => {
      setItens((prev) => [
        ...prev,
        {
          id: `item-${Date.now()}`,
          servicoId,
          profissionalId,
          descricao,
          profissional,
          quantidade: 1,
          valorUnitario: valor,
          desconto: null,
        },
      ]);
    },
    []
  );

  const handleRemoverItem = useCallback((id: string) => {
    setItens((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const handleFinalizar = useCallback(async () => {
    setSalvandoFinalizacao(true);
    setErroFinalizacao(null);

    try {
      if (dividirPagamento) {
        const soma = Number((Number(valorForma1) + Number(valorForma2)).toFixed(2));
        if (Math.abs(soma - total) > 0.05) {
          throw new Error(`A soma dos pagamentos (R$ ${soma.toFixed(2)}) deve ser igual ao total da comanda (R$ ${total.toFixed(2)}).`);
        }
      }

      // Monta o payload de pagamentos (ignora pagamentos com valor 0 em divisão, mantendo ao menos o principal quando total > 0)
      const pagamentos =
        total <= 0
          ? []
          : dividirPagamento
          ? [
              { forma: formaPagamento1, valor: Number(valorForma1) },
              { forma: formaPagamento2, valor: Number(valorForma2) },
            ].filter((p) => p.valor > 0)
          : [{ forma: formaPagamento1, valor: total }];

      const agendamentoIdsAtivos = Array.from(
        new Set(
          itens
            .map((i) => i.agendamentoId)
            .filter((id): id is string => Boolean(id))
        )
      );
      if (agendamentoIdsAtivos.length === 0 && dados?.agendamentoId) {
        agendamentoIdsAtivos.push(dados.agendamentoId);
      }

      const servicosResumo = itens.map((i) => i.descricao).join(' + ');
      const profissionaisResumo = Array.from(new Set(itens.map((i) => i.profissional))).join(', ');

      const dadosComandaFinal = {
        ...dados,
        agendamentoId: agendamentoIdsAtivos[0] || dados?.agendamentoId,
        agendamentoIds: agendamentoIdsAtivos,
        clienteId: dados?.clienteId || cliente?.id,
        clienteNome: dados?.clienteNome || cliente?.nome,
        profissionalNome: profissionaisResumo || dados?.profissionalNome,
        servico: servicosResumo || dados?.servico,
        observacoes: observacoes.trim() || undefined,
        comandaStatus: 'finalizada',
        subtotal,
        desconto: descontos,
        descontoGeral: descontoGeralValor,
        valorTotal: total,
        itens,
        pagamentos,
      };

      // Persiste e valida atomicamente via Supabase RPC
      const resFinal = await finalizarComanda(dadosComandaFinal);

      const comandaIdOficial = resFinal?.comandaId || dados?.comandaId;
      const comandaNumeroOficial = resFinal?.comandaNumero || dados?.comandaNumero;

      agendamentoIdsAtivos.forEach((agId) => {
        vincularComanda(agId, comandaIdOficial, comandaNumeroOficial);
        atualizarStatusComandaVinc(agId, 'finalizada');
      });

      const payloadFinal = {
        tipo: 'detalhes' as const,
        dados: {
          ...dadosComandaFinal,
          comandaId: comandaIdOficial,
          comandaNumero: comandaNumeroOficial,
        },
      };

      // Abre a view de detalhes da comanda concluída
      setComandaAtivaAgenda(payloadFinal);
      setComandaAtivaComandas(payloadFinal);
    } catch (err: any) {
      console.error('Erro ao finalizar comanda:', err);
      setErroFinalizacao(err.message || 'Erro inesperado ao finalizar comanda.');
    } finally {
      setSalvandoFinalizacao(false);
    }
  }, [
    dados,
    cliente,
    observacoes,
    dividirPagamento,
    formaPagamento1,
    valorForma1,
    formaPagamento2,
    valorForma2,
    total,
    subtotal,
    descontos,
    descontoGeralValor,
    itens,
    vincularComanda,
    atualizarStatusComandaVinc,
    finalizarComanda,
    setComandaAtivaAgenda,
    setComandaAtivaComandas,
  ]);

  const descartarComandaEmEdicao = useCallback(() => {
    if (dados?.agendamentoId) {
      atualizarStatusComandaVinc(dados.agendamentoId, 'cancelada');
    }
    setComandaAtivaAgenda(null);
    setComandaAtivaComandas(null);
  }, [dados, atualizarStatusComandaVinc, setComandaAtivaAgenda, setComandaAtivaComandas]);

  return {
    dados,
    cliente,
    itens,
    observacoes,
    setObservacoes,
    subtotal,
    descontosItens,
    descontoGeralTipo,
    descontoGeralInput,
    descontoGeralValor,
    basePosItens,
    handleAlterarDescontoGeralTipo,
    handleAlterarDescontoGeralValor,
    handleLimparDescontoGeral,
    desconto: descontos,
    total,
    elegibilidadeAniversario,
    isAniversarianteHoje,
    itemComCupomAniversario,
    handleAplicarCupomAniversario,
    handleRemoverCupomAniversario,
    handleAplicarDescontoManual,
    handleRemoverDescontoItem,
    modalAdicionarAberto,
    setModalAdicionarAberto,
    modalDescontoAberto,
    itemSelecionadoDesconto,
    abrirModalDesconto,
    fecharModalDesconto,
    salvandoFinalizacao,
    erroFinalizacao,
    setErroFinalizacao,
    dividirPagamento,
    setDividirPagamento,
    formaPagamento1,
    setFormaPagamento1,
    valorForma1,
    setValorForma1,
    handleAlterarValorForma1,
    formaPagamento2,
    setFormaPagamento2,
    valorForma2,
    setValorForma2,
    handleVoltar,
    handleFinalizar,
    descartarComandaEmEdicao,
    handleAdicionarItem,
    handleRemoverItem,
    calcularDescontoItem,
  };
}

export type CriarComandaViewController = ReturnType<typeof useCriarComandaViewController>;
