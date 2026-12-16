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

export interface PagamentoFormItem {
  id: string;
  forma: FormaPagamentoTipo;
  valor: number;
}

const MAX_FORMAS_PAGAMENTO = 3;
const ORDEM_PADRAO_FORMAS: FormaPagamentoTipo[] = [
  'pix_bricia',
  'dinheiro',
  'credito',
  'debito',
  'pix_flavia',
];

function escolherProximaFormaLivre(usadas: FormaPagamentoTipo[]): FormaPagamentoTipo {
  const livre = ORDEM_PADRAO_FORMAS.find((f) => !usadas.includes(f));
  return livre || ORDEM_PADRAO_FORMAS[0];
}

function distribuirTotalIgualmente(total: number, quantidade: number): number[] {
  if (quantidade <= 1) return [Number(Math.max(0, total).toFixed(2))];
  const base = Number((Math.max(0, total) / quantidade).toFixed(2));
  const valores: number[] = [];
  let acumulado = 0;
  for (let i = 0; i < quantidade; i++) {
    if (i === quantidade - 1) {
      valores.push(Number(Math.max(0, total - acumulado).toFixed(2)));
    } else {
      valores.push(base);
      acumulado = Number((acumulado + base).toFixed(2));
    }
  }
  return valores;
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
        valorUnitario: dados?.valor != null ? Number(dados.valor) : 0,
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

  // Controle de Formas de Pagamento (1, 2 ou até 3 Formas Diferentes)
  const [pagamentosForm, setPagamentosForm] = useState<PagamentoFormItem[]>([
    { id: 'pg-1', forma: 'pix_bricia', valor: 0 },
  ]);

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

  // Mantém a soma das formas de pagamento sincronizada quando o total muda (ex.: desconto ou item alterado)
  useEffect(() => {
    setPagamentosForm((prev) => {
      if (prev.length <= 1) {
        const unico = prev[0] || { id: 'pg-1', forma: 'pix_bricia' as FormaPagamentoTipo, valor: 0 };
        const novoValor = Number(Math.max(0, total).toFixed(2));
        if (unico.valor === novoValor && prev.length === 1) return prev;
        return [{ ...unico, valor: novoValor }];
      }

      const somaAnteriores = prev
        .slice(0, -1)
        .reduce((acc, item) => acc + Math.max(0, Number(item.valor || 0)), 0);

      // Se as parcelas anteriores já excedem o novo total, redistribui igualmente
      if (somaAnteriores > total) {
        const dist = distribuirTotalIgualmente(total, prev.length);
        return prev.map((item, idx) => ({ ...item, valor: dist[idx] }));
      }

      const restanteUltimo = Number(Math.max(0, total - somaAnteriores).toFixed(2));
      const ultimoAtual = prev[prev.length - 1];
      if (ultimoAtual.valor === restanteUltimo) return prev;

      return prev.map((item, idx) =>
        idx === prev.length - 1 ? { ...item, valor: restanteUltimo } : item
      );
    });
  }, [total]);

  const handleSelecionarQtdFormas = useCallback(
    (qtd: 1 | 2 | 3) => {
      const alvo = Math.min(MAX_FORMAS_PAGAMENTO, Math.max(1, qtd));
      setPagamentosForm((prev) => {
        if (prev.length === alvo) return prev;

        if (alvo === 1) {
          const primeira = prev[0] || { id: 'pg-1', forma: 'pix_bricia' as FormaPagamentoTipo, valor: total };
          return [{ ...primeira, valor: Number(Math.max(0, total).toFixed(2)) }];
        }

        if (alvo < prev.length) {
          const reduzido = prev.slice(0, alvo);
          const somaAntes = reduzido
            .slice(0, -1)
            .reduce((acc, it) => acc + Math.max(0, Number(it.valor || 0)), 0);
          if (somaAntes > total) {
            const dist = distribuirTotalIgualmente(total, alvo);
            return reduzido.map((it, idx) => ({ ...it, valor: dist[idx] }));
          }
          const restante = Number(Math.max(0, total - somaAntes).toFixed(2));
          return reduzido.map((it, idx) =>
            idx === alvo - 1 ? { ...it, valor: restante } : it
          );
        }

        // Expandindo (1 -> 2, 1 -> 3 ou 2 -> 3)
        const novaLista = [...prev];
        while (novaLista.length < alvo) {
          const usadas = novaLista.map((p) => p.forma);
          novaLista.push({
            id: `pg-${Date.now()}-${novaLista.length + 1}`,
            forma: escolherProximaFormaLivre(usadas),
            valor: 0,
          });
        }

        const dist = distribuirTotalIgualmente(total, novaLista.length);
        return novaLista.map((it, idx) => ({ ...it, valor: dist[idx] }));
      });
    },
    [total]
  );

  const handleDistribuirPagamentosIgualmente = useCallback(() => {
    setPagamentosForm((prev) => {
      const dist = distribuirTotalIgualmente(total, prev.length);
      return prev.map((it, idx) => ({ ...it, valor: dist[idx] }));
    });
  }, [total]);

  const handleRemoverFormaPagamento = useCallback(
    (index: number) => {
      setPagamentosForm((prev) => {
        if (prev.length <= 1) return prev;
        const restanteLista = prev.filter((_, idx) => idx !== index);
        if (restanteLista.length === 1) {
          return [{ ...restanteLista[0], valor: Number(Math.max(0, total).toFixed(2)) }];
        }
        const somaAntes = restanteLista
          .slice(0, -1)
          .reduce((acc, it) => acc + Math.max(0, Number(it.valor || 0)), 0);
        if (somaAntes > total) {
          const dist = distribuirTotalIgualmente(total, restanteLista.length);
          return restanteLista.map((it, idx) => ({ ...it, valor: dist[idx] }));
        }
        const restante = Number(Math.max(0, total - somaAntes).toFixed(2));
        return restanteLista.map((it, idx) =>
          idx === restanteLista.length - 1 ? { ...it, valor: restante } : it
        );
      });
    },
    [total]
  );

  const handleAlterarFormaPagamento = useCallback((index: number, novaForma: FormaPagamentoTipo) => {
    setPagamentosForm((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, forma: novaForma } : item))
    );
  }, []);

  const handleAlterarValorPagamento = useCallback(
    (index: number, novoValor: number) => {
      const valorLimpo = isNaN(novoValor) ? 0 : Number(Math.max(0, novoValor).toFixed(2));
      setPagamentosForm((prev) => {
        const atualizado = prev.map((item, idx) =>
          idx === index ? { ...item, valor: valorLimpo } : item
        );

        // Quando editar uma forma que não seja a última, ajusta automaticamente o saldo restante na última
        if (prev.length > 1 && index < prev.length - 1) {
          const somaAnteriores = atualizado
            .slice(0, -1)
            .reduce((acc, it) => acc + Math.max(0, Number(it.valor || 0)), 0);
          const saldoUltimo = Number(Math.max(0, total - somaAnteriores).toFixed(2));
          atualizado[atualizado.length - 1] = {
            ...atualizado[atualizado.length - 1],
            valor: saldoUltimo,
          };
        }

        return atualizado;
      });
    },
    [total]
  );

  const somaPagamentos = useMemo(() => {
    if (pagamentosForm.length <= 1) return Number(Math.max(0, total).toFixed(2));
    return Number(
      pagamentosForm.reduce((acc, p) => acc + Math.max(0, Number(p.valor || 0)), 0).toFixed(2)
    );
  }, [pagamentosForm, total]);

  const diferencaPagamento = useMemo(() => {
    return Number((total - somaPagamentos).toFixed(2));
  }, [total, somaPagamentos]);

  const pagamentoFechado = Math.abs(diferencaPagamento) <= 0.05;

  const temFormasDuplicadas = useMemo(() => {
    const ativos =
      pagamentosForm.length <= 1
        ? pagamentosForm
        : pagamentosForm.filter((p) => Number(p.valor || 0) > 0);
    const setFormas = new Set(ativos.map((p) => p.forma));
    return setFormas.size !== ativos.length;
  }, [pagamentosForm]);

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
      const isDividido = pagamentosForm.length > 1;
      if (isDividido && total > 0) {
        const soma = Number(
          pagamentosForm.reduce((acc, p) => acc + Math.max(0, Number(p.valor || 0)), 0).toFixed(2)
        );
        if (Math.abs(soma - total) > 0.05) {
          throw new Error(
            `A soma dos pagamentos (R$ ${soma.toFixed(2)}) deve ser igual ao total da comanda (R$ ${total.toFixed(2)}).`
          );
        }
      }

      // Monta o payload de pagamentos (ignora parcelas com valor 0 em divisão, mantendo ao menos 1 válida quando total > 0)
      const pagamentos =
        total <= 0
          ? []
          : isDividido
          ? pagamentosForm
              .map((p) => ({ forma: p.forma, valor: Number(Number(p.valor || 0).toFixed(2)) }))
              .filter((p) => p.valor > 0)
          : [{ forma: pagamentosForm[0]?.forma || 'pix_bricia', valor: total }];

      if (total > 0 && pagamentos.length === 0) {
        throw new Error('Informe um valor maior que zero em pelo menos uma forma de pagamento.');
      }

      // Garante que as formas de pagamento selecionadas na divisão sejam diferentes entre si
      const formasUnicas = new Set(pagamentos.map((p) => p.forma));
      if (formasUnicas.size !== pagamentos.length) {
        throw new Error(
          'Selecione formas de pagamento diferentes para cada parcela (há formas repetidas).'
        );
      }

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
    pagamentosForm,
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
    pagamentosForm,
    somaPagamentos,
    diferencaPagamento,
    pagamentoFechado,
    temFormasDuplicadas,
    handleSelecionarQtdFormas,
    handleDistribuirPagamentosIgualmente,
    handleRemoverFormaPagamento,
    handleAlterarFormaPagamento,
    handleAlterarValorPagamento,
    handleVoltar,
    handleFinalizar,
    descartarComandaEmEdicao,
    handleAdicionarItem,
    handleRemoverItem,
    calcularDescontoItem,
  };
}

export type CriarComandaViewController = ReturnType<typeof useCriarComandaViewController>;
