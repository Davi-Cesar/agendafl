import { supabase } from '@shared/supabase/client';
import { parseMetadataObservacoes } from '@modules/agenda/services/agenda.service';
import type { ComandaListItem } from '../schemas/comanda.schema';

export async function buscarComandas(): Promise<ComandaListItem[]> {
  const pageSize = 1000;
  const todas: any[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from('comandas')
      .select(`
        id,
        numero_sequencial,
        status,
        subtotal,
        desconto,
        valor_total,
        created_at,
        finalizada_em,
        clientes (nome),
        agendamentos (
          id,
          horario_inicio,
          horario_fim,
          profissionais (nome),
          servicos (nome)
        ),
        comanda_itens (
          id,
          preco_unitario,
          quantidade,
          profissionais (nome),
          servicos (nome)
        )
      `)
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      console.error('Erro ao buscar comandas do Supabase:', error);
      return [];
    }

    if (!data || data.length === 0) break;
    todas.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }

  return todas.map((c: any) => {
    const apt = Array.isArray(c.agendamentos) ? c.agendamentos[0] : c.agendamentos;
    const listaItens = Array.isArray(c.comanda_itens) ? c.comanda_itens : [];
    const nomesServicos = listaItens.map((it: any) => it.servicos?.nome).filter(Boolean);
    const nomesProfs = Array.from(
      new Set(listaItens.map((it: any) => it.profissionais?.nome).filter(Boolean))
    );

    const clienteNome = c.clientes?.nome || 'Cliente';
    const servicoNome =
      nomesServicos.length > 0
        ? nomesServicos.join(' + ')
        : apt?.servicos?.nome || 'Atendimento';
    const profissionalNome =
      nomesProfs.length > 0
        ? nomesProfs.join(', ')
        : apt?.profissionais?.nome || 'Profissional';
    const hInicio = (apt?.horario_inicio || '08:00').slice(0, 5);
    const hFim = (apt?.horario_fim || '09:00').slice(0, 5);

    const numFormatado = String(c.numero_sequencial || 1).padStart(4, '0');

    return {
      agendamentoId: apt?.id || '',
      clienteNome,
      comandaId: c.id,
      comandaNumero: `#${numFormatado}`,
      comandaStatus: c.status === 'aberta' ? 'rascunho' : c.status,
      horarioInicio: hInicio,
      horarioFim: hFim,
      valor: Number(c.valor_total || 0),
      profissionalNome,
      servico: servicoNome,
    };
  });
}

export async function buscarComandasFinalizadas(): Promise<ComandaListItem[]> {
  const todas = await buscarComandas();
  return todas.filter((c) => c.comandaStatus === 'finalizada');
}

export interface SalvarComandaPayload {
  agendamentoId?: string;
  agendamentoIds?: string[];
  clienteId?: string;
  clienteNome?: string;
  observacoes?: string;
  subtotal: number;
  desconto: number;
  descontoGeral?: number;
  valorTotal: number;
  itens?: Array<{
    id?: string;
    agendamentoId?: string;
    servicoId?: string;
    profissionalId?: string;
    descricao: string;
    profissional: string;
    quantidade: number;
    valorUnitario: number;
    desconto?: {
      tipo: 'percentual' | 'valor_fixo';
      valor: number;
      origem: 'aniversario' | 'manual';
    } | null;
  }>;
  pagamentos?: Array<{
    forma: string;
    valor: number;
    detalheConta?: string;
  }>;
}

async function sincronizarAgendamentosDaComanda(
  agendamentoIds: string[],
  comandaId: string,
  comandaNumero: string,
  observacoes?: string
): Promise<void> {
  if (agendamentoIds.length === 0) return;

  const { data: atuais } = await supabase
    .from('agendamentos')
    .select('id, observacoes')
    .in('id', agendamentoIds);

  const retornoPorId = new Map<string, boolean>();
  (atuais || []).forEach((row: any) => {
    const meta = parseMetadataObservacoes(row.observacoes);
    retornoPorId.set(row.id, meta.isRetorno);
  });

  const obsLimpa = observacoes?.trim() || '';

  for (let i = 0; i < agendamentoIds.length; i++) {
    const agId = agendamentoIds[i];
    const retornoTag = retornoPorId.get(agId) ? '[RETORNO]' : '';
    const cmdTag = i === 0 ? '' : `[COMANDA:${comandaId}:${comandaNumero}]`;
    // O 1º agendamento já tem vínculo direto via comandas.agendamento_id, mas os agendamentos adicionais
    // unificados na mesma comanda recebem a tag [COMANDA:id:#numero] para manter o vínculo ao recarregar.
    const obsParaSalvar = [cmdTag, retornoTag, obsLimpa].filter(Boolean).join(' ') || null;

    await supabase
      .from('agendamentos')
      .update({
        status: 'concluido',
        observacoes: obsParaSalvar,
      })
      .eq('id', agId);
  }
}

export async function finalizarComandaNoSupabase(
  payload: SalvarComandaPayload
): Promise<{ comandaId: string; comandaNumero: string }> {
  // 1. Resolve cliente_id
  let resolvedClienteId = payload.clienteId;
  const isClienteUuid = resolvedClienteId && /^[0-9a-fA-F-]{36}$/.test(resolvedClienteId);

  if (!isClienteUuid) {
    const nomeBusca = (payload.clienteNome || 'Cliente').trim();
    const { data: clientesEncontrados } = await supabase
      .from('clientes')
      .select('id')
      .ilike('nome', nomeBusca)
      .is('removido_em', null)
      .limit(1);

    if (clientesEncontrados && clientesEncontrados.length > 0) {
      resolvedClienteId = clientesEncontrados[0].id;
    } else {
      const { data: novoCliente, error: errCli } = await supabase
        .from('clientes')
        .insert({ nome: nomeBusca, telefone: '(11) 90000-0000' })
        .select()
        .single();
      if (errCli || !novoCliente) {
        console.error('Erro ao criar cliente para comanda:', errCli);
        throw new Error('Erro ao registrar cliente para a comanda');
      }
      resolvedClienteId = novoCliente.id;
    }
  }

  // 2. Resolve lista de agendamento_ids válidos (suporte a múltiplos agendamentos na mesma comanda)
  const rawIds =
    payload.agendamentoIds && payload.agendamentoIds.length > 0
      ? payload.agendamentoIds
      : payload.agendamentoId
      ? [payload.agendamentoId]
      : [];
  const agendamentoIdsValidas = Array.from(
    new Set(rawIds.filter((id) => /^[0-9a-fA-F-]{36}$/.test(id)))
  );
  const resolvedAgendamentoId = agendamentoIdsValidas[0] || null;

  // Trava contra duplicidade considerando TODOS os agendamentos da comanda (inclusive unificados)
  if (agendamentoIdsValidas.length > 0) {
    const [{ data: comandaJaExistente }, { data: agJaVinculado }] = await Promise.all([
      supabase
        .from('comandas')
        .select('id, numero_sequencial, status')
        .in('agendamento_id', agendamentoIdsValidas)
        .eq('status', 'finalizada')
        .limit(1),
      supabase
        .from('agendamentos')
        .select('id, observacoes')
        .in('id', agendamentoIdsValidas)
        .ilike('observacoes', '%[COMANDA:%')
        .limit(1),
    ]);

    if (comandaJaExistente && comandaJaExistente.length > 0) {
      const numExistente = `#${String(comandaJaExistente[0].numero_sequencial || 1).padStart(4, '0')}`;
      throw new Error(
        `Um ou mais agendamentos já foram finalizados na Comanda ${numExistente} (possivelmente no outro computador). Atualize a tela para conferir.`
      );
    }

    if (agJaVinculado && agJaVinculado.length > 0) {
      throw new Error(
        'Um dos agendamentos unificados já foi vinculado a outra comanda finalizada. Atualize a tela para conferir.'
      );
    }
  }

  // 2.5 Busca o caixa ativo (se houver) para vincular à comanda
  const { data: caixaAtivo } = await supabase
    .from('caixas')
    .select('id')
    .eq('status', 'aberto')
    .order('aberto_em', { ascending: false })
    .maybeSingle();

  // 3. Resolve servicos e profissionais para os itens
  const [{ data: listaServicos }, { data: listaProfissionais }] = await Promise.all([
    supabase.from('servicos').select('id, nome').eq('ativo', true),
    supabase.from('profissionais').select('id, nome').eq('status', 'ativo'),
  ]);

  const itensResolvidos = (payload.itens || []).map((item) => {
    const srv = (listaServicos || []).find(
      (s) => s.nome.toLowerCase() === item.descricao.toLowerCase()
    );
    const prof = (listaProfissionais || []).find(
      (p) => p.nome.toLowerCase() === item.profissional.toLowerCase()
    );

    const servicoId = item.servicoId || srv?.id || (listaServicos && listaServicos[0]?.id) || '00000000-0000-0000-0000-000000000000';
    const profissionalId = item.profissionalId || prof?.id || (listaProfissionais && listaProfissionais[0]?.id) || '00000000-0000-0000-0000-000000000000';

    return {
      servico_id: servicoId,
      profissional_id: profissionalId,
      valor_unitario: item.valorUnitario,
      quantidade: item.quantidade,
      comissao_percentual: 60.0,
      desconto_tipo: item.desconto?.tipo || null,
      desconto_valor: item.desconto?.valor || null,
      desconto_origem: item.desconto?.origem || null,
    };
  });

  const pagamentosResolvidos = (payload.pagamentos || [])
    .filter((pg) => Number(pg.valor || 0) > 0)
    .map((pg) => {
      let formaPg: 'dinheiro' | 'pix' | 'cartao_credito' | 'cartao_debito' = 'pix';
      let detalheConta: string | undefined = pg.detalheConta;

      switch (pg.forma) {
        case 'pix_bricia':
          formaPg = 'pix';
          detalheConta = 'PIX Bricia';
          break;
        case 'pix_flavia':
          formaPg = 'pix';
          detalheConta = 'PIX Flavia';
          break;
        case 'credito':
        case 'cartao_credito':
          formaPg = 'cartao_credito';
          break;
        case 'debito':
        case 'cartao_debito':
          formaPg = 'cartao_debito';
          break;
        case 'dinheiro':
          formaPg = 'dinheiro';
          break;
        default:
          formaPg = 'pix';
      }

      return {
        forma_pagamento: formaPg,
        valor: Number(pg.valor),
        detalhe_conta: detalheConta || null,
      };
    });

  if (Number(payload.valorTotal || 0) > 0 && pagamentosResolvidos.length === 0) {
    throw new Error('Selecione uma forma de pagamento válida antes de finalizar a comanda.');
  }

  // 4. Executa a finalização atômica via RPC no Supabase
  const rpcPayload = {
    cliente_id: resolvedClienteId,
    agendamento_id: resolvedAgendamentoId,
    agendamento_ids: agendamentoIdsValidas,
    caixa_id: caixaAtivo?.id || null,
    subtotal: payload.subtotal,
    desconto: payload.desconto,
    desconto_geral: Number(payload.descontoGeral || 0),
    valor_total: payload.valorTotal,
    itens: itensResolvidos,
    pagamentos: pagamentosResolvidos,
  };

  const { data: rpcData, error: rpcError } = await supabase.rpc('finalizar_comanda_atomica', {
    p_payload: rpcPayload,
  });

  if (!rpcError && rpcData?.sucesso) {
    await sincronizarAgendamentosDaComanda(
      agendamentoIdsValidas,
      rpcData.comanda_id,
      rpcData.comanda_numero,
      payload.observacoes
    );

    return {
      comandaId: rpcData.comanda_id,
      comandaNumero: rpcData.comanda_numero,
    };
  }

  // Se o erro for de regra de negócio (ex: cupom já utilizado, comanda duplicada), relança com mensagem limpa
  if (rpcError && !rpcError.message.includes('does not exist') && rpcError.code !== '42883') {
    console.error('Erro na RPC finalizar_comanda_atomica:', rpcError);
    const msgLimpa = rpcError.message.includes('COMANDA_DUPLICADA:')
      ? rpcError.message.split('COMANDA_DUPLICADA:')[1].trim()
      : rpcError.message;
    throw new Error(msgLimpa);
  }

  // 5. Fallback para inserção direta caso a migration da RPC ainda não tenha sido rodada no banco
  console.warn('RPC finalizar_comanda_atomica não encontrada no banco. Aplicando persistência direta com fallback:', rpcError?.message);

  const { data: novaComanda, error: errComanda } = await supabase
    .from('comandas')
    .insert({
      cliente_id: resolvedClienteId,
      agendamento_id: resolvedAgendamentoId,
      caixa_id: caixaAtivo?.id || null,
      status: 'finalizada',
      subtotal: payload.subtotal,
      desconto: payload.desconto,
      valor_total: payload.valorTotal,
      finalizada_em: new Date().toISOString(),
    })
    .select('id, numero_sequencial')
    .single();

  if (errComanda || !novaComanda) {
    console.error('Erro ao salvar comanda no Supabase:', errComanda);
    throw new Error(`Erro ao salvar comanda no Supabase: ${errComanda?.message}`);
  }

  const comandaId = novaComanda.id;
  const numFormatado = String(novaComanda.numero_sequencial || 1).padStart(4, '0');
  const comandaNumero = `#${numFormatado}`;

  if (itensResolvidos.length > 0) {
    // Pré-calcula a base líquida pós-desconto de itens para rateio proporcional do desconto geral (Opção B)
    const itensComLiquido = itensResolvidos.map((it) => {
      const valBruto = it.valor_unitario * it.quantidade;
      let descVal = 0;
      if (it.desconto_tipo === 'percentual' && it.desconto_valor) {
        descVal = valBruto * (Math.min(100, it.desconto_valor) / 100);
      } else if (it.desconto_tipo === 'valor_fixo' && it.desconto_valor) {
        descVal = Math.min(valBruto, it.desconto_valor);
      }
      const valLiquido = Math.max(0, valBruto - descVal);
      return { it, valLiquido };
    });

    const basePosItens = itensComLiquido.reduce((acc, cur) => acc + cur.valLiquido, 0);
    const descontoGeralEfetivo = Math.min(basePosItens, Math.max(0, Number(payload.descontoGeral || 0)));
    const fatorLiquidoGeral = basePosItens > 0 ? Math.max(0, (basePosItens - descontoGeralEfetivo) / basePosItens) : 1;

    const itensParaInserir = itensComLiquido.map(({ it, valLiquido }) => {
      const valLiquidoFinal = Number((valLiquido * fatorLiquidoGeral).toFixed(2));
      // Opção B: comissão calculada sobre o valor líquido final
      const valComissao = Number((valLiquidoFinal * (it.comissao_percentual / 100)).toFixed(2));

      return {
        comanda_id: comandaId,
        servico_id: it.servico_id,
        profissional_id: it.profissional_id,
        preco_unitario: it.valor_unitario,
        quantidade: it.quantidade,
        comissao_percentual: it.comissao_percentual,
        valor_comissao: valComissao,
        desconto_tipo: it.desconto_tipo,
        desconto_valor: it.desconto_valor,
        desconto_origem: it.desconto_origem,
      };
    });

    let { error: errItens } = await supabase.from('comanda_itens').insert(itensParaInserir);
    if (errItens && (errItens.message?.includes('desconto_tipo') || errItens.code === '42703')) {
      console.warn('Colunas de desconto ausentes na tabela comanda_itens no Supabase. Inserindo itens no formato legado (sem colunas de desconto)...');
      const itensLegado = itensParaInserir.map(({ desconto_tipo, desconto_valor, desconto_origem, ...resto }) => resto);
      const resRetry = await supabase.from('comanda_itens').insert(itensLegado);
      errItens = resRetry.error;
    }

    if (errItens) {
      console.error('Erro ao salvar itens da comanda:', errItens);
    }
  }

  if (pagamentosResolvidos.length > 0) {
    const pagamentosParaInserir = pagamentosResolvidos.map((pg) => ({
      comanda_id: comandaId,
      forma_pagamento: pg.forma_pagamento,
      valor: pg.valor,
      detalhe_conta: pg.detalhe_conta,
    }));

    let { error: errPg } = await supabase.from('comanda_pagamentos').insert(pagamentosParaInserir);
    if (errPg && (errPg.message?.includes('detalhe_conta') || errPg.code === '42703')) {
      console.warn('Coluna detalhe_conta ausente em comanda_pagamentos. Tentando inserção sem detalhe_conta...');
      const pagamentosLegado = pagamentosParaInserir.map(({ detalhe_conta, ...resto }) => resto);
      const retryPg = await supabase.from('comanda_pagamentos').insert(pagamentosLegado);
      errPg = retryPg.error;
    }

    if (errPg) {
      console.error('Erro ao salvar pagamentos da comanda:', errPg);
      throw new Error(
        `A comanda foi criada, mas não foi possível registrar a forma de pagamento no banco (${errPg.message}). Verifique as políticas RLS da tabela comanda_pagamentos.`
      );
    }
  }

  // Se algum item usou cupom de aniversário, marca a data de uso no cliente
  const usouAniversario = itensResolvidos.some((i) => i.desconto_origem === 'aniversario');
  if (usouAniversario && resolvedClienteId) {
    try {
      await supabase
        .from('clientes')
        .update({ cupom_aniversario_usado_em: new Date().toISOString() })
        .eq('id', resolvedClienteId);
    } catch (e) {
      console.warn('Não foi possível gravar cupom_aniversario_usado_em (coluna pode não existir ainda):', e);
    }
  }

  await sincronizarAgendamentosDaComanda(
    agendamentoIdsValidas,
    comandaId,
    comandaNumero,
    payload.observacoes
  );

  return { comandaId, comandaNumero };
}

