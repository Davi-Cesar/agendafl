-- Migration SQL: Fases 3 e 4 — Concorrência Multi-PC e Preferências Compartilhadas
-- IMPORTANTE: Aplicar no SQL Editor do Supabase na virada para a v1.2.3 nos dois computadores.
-- Segura e idempotente (pode ser executada mais de uma vez sem erro).

-- =============================================================================
-- FASE 4: Tabela de Preferências Compartilhadas (status/cores e ordem colunas)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.configuracoes_app (
  chave TEXT PRIMARY KEY,
  valor JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.configuracoes_app ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Acesso total configuracoes_app" ON public.configuracoes_app;
CREATE POLICY "Acesso total configuracoes_app"
  ON public.configuracoes_app
  FOR ALL
  USING (true)
  WITH CHECK (true);

ALTER TABLE IF EXISTS public.configuracoes_app REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'configuracoes_app'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.configuracoes_app;
  END IF;
END
$$;

-- =============================================================================
-- FASE 3A: Trava atômica contra sobreposição de horário no mesmo profissional
-- =============================================================================
CREATE OR REPLACE FUNCTION public.prevent_agendamento_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_conflito RECORD;
  v_cliente_nome TEXT;
BEGIN
  -- Status que liberam o horário na grade não geram conflito
  IF NEW.status IN ('faltou', 'cancelado') THEN
    RETURN NEW;
  END IF;

  -- Serializa escritas concorrentes para o mesmo profissional + data na mesma transação
  PERFORM pg_advisory_xact_lock(
    hashtext(COALESCE(NEW.profissional_id::TEXT, '') || '|' || COALESCE(NEW.data::TEXT, ''))
  );

  SELECT a.id, a.horario_inicio, a.horario_fim, c.nome AS cliente_nome
  INTO v_conflito
  FROM public.agendamentos a
  LEFT JOIN public.clientes c ON c.id = a.cliente_id
  WHERE a.profissional_id = NEW.profissional_id
    AND a.data = NEW.data
    AND a.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
    AND a.status NOT IN ('faltou', 'cancelado')
    AND a.horario_inicio < NEW.horario_fim
    AND a.horario_fim > NEW.horario_inicio
  LIMIT 1;

  IF FOUND THEN
    v_cliente_nome := COALESCE(v_conflito.cliente_nome, 'outro cliente');
    RAISE EXCEPTION 'CONFLITO_HORARIO: Já existe agendamento para % das % às % neste profissional. Atualize a grade e escolha outro horário.',
      v_cliente_nome,
      TO_CHAR(v_conflito.horario_inicio, 'HH24:MI'),
      TO_CHAR(v_conflito.horario_fim, 'HH24:MI');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_agendamento_overlap ON public.agendamentos;
CREATE TRIGGER trg_prevent_agendamento_overlap
  BEFORE INSERT OR UPDATE OF profissional_id, data, horario_inicio, horario_fim, status
  ON public.agendamentos
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_agendamento_overlap();

-- =============================================================================
-- FASE 3B: Atualiza finalizar_comanda_atomica para checar TODOS os agendamentos unificados
-- =============================================================================
CREATE OR REPLACE FUNCTION public.finalizar_comanda_atomica(
  p_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_cliente_id UUID;
  v_cliente RECORD;
  v_comanda_id UUID;
  v_numero_seq INT;
  v_comanda_numero TEXT;
  v_possui_cupom_aniversario BOOLEAN := FALSE;
  v_qtd_cupom_aniversario INT := 0;
  v_ano_atual INT := EXTRACT(YEAR FROM NOW() AT TIME ZONE 'America/Recife')::INT;
  v_mes_atual INT := EXTRACT(MONTH FROM NOW() AT TIME ZONE 'America/Recife')::INT;
  v_item JSONB;
  v_pg JSONB;
  v_subtotal NUMERIC(10,2);
  v_desconto_total NUMERIC(10,2);
  v_valor_total NUMERIC(10,2);
  v_item_valor_bruto NUMERIC(10,2);
  v_item_desconto_valor NUMERIC(10,2);
  v_item_valor_liquido NUMERIC(10,2);
  v_desc_tipo TEXT;
  v_desc_origem TEXT;
  v_desc_val NUMERIC(10,2);
  v_pct_comissao NUMERIC(5,2);
  v_val_comissao NUMERIC(10,2);
  v_agendamento_id UUID;
  v_agendamento_ids UUID[];
  v_comanda_existente RECORD;
  v_ag_tag_existente RECORD;
BEGIN
  v_cliente_id := (p_payload->>'cliente_id')::UUID;
  v_subtotal := COALESCE((p_payload->>'subtotal')::NUMERIC, 0.00);
  v_desconto_total := COALESCE((p_payload->>'desconto')::NUMERIC, 0.00);
  v_valor_total := COALESCE((p_payload->>'valor_total')::NUMERIC, 0.00);
  v_agendamento_id := NULLIF(p_payload->>'agendamento_id', '')::UUID;

  -- Consolida agendamento_id + agendamento_ids[] para travar todos em comandas unificadas
  SELECT ARRAY(
    SELECT DISTINCT elem_id
    FROM (
      SELECT v_agendamento_id AS elem_id WHERE v_agendamento_id IS NOT NULL
      UNION ALL
      SELECT NULLIF(val, '')::UUID AS elem_id
      FROM jsonb_array_elements_text(COALESCE(p_payload->'agendamento_ids', '[]'::JSONB)) AS val
      WHERE NULLIF(val, '') IS NOT NULL
    ) sub
    ORDER BY elem_id
  ) INTO v_agendamento_ids;

  -- 1. Bloqueia o registro do cliente (FOR UPDATE) para prevenir concorrência no cupom de aniversário
  SELECT * INTO v_cliente
  FROM public.clientes
  WHERE id = v_cliente_id AND (removido_em IS NULL)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente com ID % não encontrado ou inativo.', v_cliente_id;
  END IF;

  -- 1.5 Bloqueia e valida TODOS os agendamentos vinculados (evita finalização duplicada entre 2 PCs)
  IF array_length(v_agendamento_ids, 1) > 0 THEN
    PERFORM 1
    FROM public.agendamentos
    WHERE id = ANY(v_agendamento_ids)
    ORDER BY id
    FOR UPDATE;

    SELECT id, numero_sequencial INTO v_comanda_existente
    FROM public.comandas
    WHERE agendamento_id = ANY(v_agendamento_ids)
      AND status = 'finalizada'
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'COMANDA_DUPLICADA: Um ou mais agendamentos já foram finalizados na Comanda #%.',
        LPAD(COALESCE(v_comanda_existente.numero_sequencial, 1)::TEXT, 4, '0');
    END IF;

    SELECT id, observacoes INTO v_ag_tag_existente
    FROM public.agendamentos
    WHERE id = ANY(v_agendamento_ids)
      AND observacoes LIKE '%[COMANDA:%'
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'COMANDA_DUPLICADA: Um ou mais agendamentos unificados já foram vinculados a outra comanda finalizada.';
    END IF;
  END IF;

  -- 2. Inspeção dos itens da comanda
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'itens')
  LOOP
    v_desc_origem := v_item->>'desconto_origem';
    IF v_desc_origem = 'aniversario' THEN
      v_qtd_cupom_aniversario := v_qtd_cupom_aniversario + 1;
      v_possui_cupom_aniversario := TRUE;
    END IF;
  END LOOP;

  IF v_qtd_cupom_aniversario > 1 THEN
    RAISE EXCEPTION 'O cupom de aniversário só pode ser aplicado em um único serviço por comanda.';
  END IF;

  IF v_possui_cupom_aniversario THEN
    IF v_cliente.data_nascimento IS NULL OR TRIM(v_cliente.data_nascimento::TEXT) = '' THEN
      RAISE EXCEPTION 'Cliente não possui data de nascimento cadastrada para utilizar o cupom de aniversário.';
    END IF;

    IF EXTRACT(MONTH FROM v_cliente.data_nascimento::DATE) != v_mes_atual THEN
      RAISE EXCEPTION 'Cliente não é aniversariante do mês atual.';
    END IF;

    IF v_cliente.cupom_aniversario_usado_em IS NOT NULL AND
       EXTRACT(YEAR FROM v_cliente.cupom_aniversario_usado_em AT TIME ZONE 'America/Recife')::INT = v_ano_atual THEN
      RAISE EXCEPTION 'O cupom de aniversário deste cliente já foi utilizado no ano de %.', v_ano_atual;
    END IF;
  END IF;

  -- 3. Inserção do cabeçalho da Comanda
  INSERT INTO public.comandas (
    cliente_id,
    agendamento_id,
    caixa_id,
    status,
    subtotal,
    desconto,
    valor_total,
    finalizada_em
  ) VALUES (
    v_cliente_id,
    v_agendamento_id,
    NULLIF(p_payload->>'caixa_id', '')::UUID,
    'finalizada',
    v_subtotal,
    v_desconto_total,
    v_valor_total,
    NOW()
  )
  RETURNING id, numero_sequencial INTO v_comanda_id, v_numero_seq;

  v_comanda_numero := '#' || LPAD(v_numero_seq::TEXT, 4, '0');

  -- 4. Inserção dos Itens da Comanda com Desconto e Comissão sobre Valor Líquido
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'itens')
  LOOP
    v_desc_tipo := v_item->>'desconto_tipo';
    v_desc_origem := v_item->>'desconto_origem';
    v_desc_val := NULLIF(v_item->>'desconto_valor', '')::NUMERIC;
    v_pct_comissao := COALESCE((v_item->>'comissao_percentual')::NUMERIC, 50.0);

    v_item_valor_bruto := (v_item->>'valor_unitario')::NUMERIC * (v_item->>'quantidade')::INT;

    IF v_desc_tipo = 'percentual' AND v_desc_val IS NOT NULL THEN
      v_item_desconto_valor := v_item_valor_bruto * (LEAST(100.0, v_desc_val) / 100.0);
    ELSIF v_desc_tipo = 'valor_fixo' AND v_desc_val IS NOT NULL THEN
      v_item_desconto_valor := LEAST(v_item_valor_bruto, v_desc_val);
    ELSE
      v_item_desconto_valor := 0.00;
    END IF;

    v_item_valor_liquido := GREATEST(0.00, v_item_valor_bruto - v_item_desconto_valor);
    v_val_comissao := v_item_valor_liquido * (v_pct_comissao / 100.0);

    INSERT INTO public.comanda_itens (
      comanda_id,
      servico_id,
      profissional_id,
      preco_unitario,
      quantidade,
      comissao_percentual,
      valor_comissao,
      desconto_tipo,
      desconto_valor,
      desconto_origem
    ) VALUES (
      v_comanda_id,
      (v_item->>'servico_id')::UUID,
      (v_item->>'profissional_id')::UUID,
      (v_item->>'valor_unitario')::NUMERIC,
      (v_item->>'quantidade')::INT,
      v_pct_comissao,
      v_val_comissao,
      v_desc_tipo,
      v_desc_val,
      v_desc_origem
    );
  END LOOP;

  -- 5. Inserção dos Pagamentos
  FOR v_pg IN SELECT * FROM jsonb_array_elements(p_payload->'pagamentos')
  LOOP
    INSERT INTO public.comanda_pagamentos (
      comanda_id,
      forma_pagamento,
      valor,
      detalhe_conta
    ) VALUES (
      v_comanda_id,
      (v_pg->>'forma_pagamento')::enum_forma_pagamento,
      (v_pg->>'valor')::NUMERIC,
      NULLIF(v_pg->>'detalhe_conta', '')
    );
  END LOOP;

  -- 6. Marca auditoria do cupom de aniversário
  IF v_possui_cupom_aniversario THEN
    UPDATE public.clientes
    SET cupom_aniversario_usado_em = NOW(),
        updated_at = NOW()
    WHERE id = v_cliente_id;
  END IF;

  -- 7. Marca todos os agendamentos vinculados como concluídos
  IF array_length(v_agendamento_ids, 1) > 0 THEN
    UPDATE public.agendamentos
    SET status = 'concluido',
        updated_at = NOW()
    WHERE id = ANY(v_agendamento_ids);
  END IF;

  RETURN jsonb_build_object(
    'sucesso', true,
    'comanda_id', v_comanda_id,
    'comanda_numero', v_comanda_numero
  );
END;
$$;
