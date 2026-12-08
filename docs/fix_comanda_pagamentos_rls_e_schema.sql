-- Migration SQL: Correção de Pagamentos no Caixa (RLS + Schema) e Desconto Geral na Comanda
-- Data: 2026-12-08
-- Segura e idempotente (pode ser executada mais de uma vez sem erro no SQL Editor do Supabase).

-- =============================================================================
-- 1. Garantir coluna detalhe_conta em comanda_pagamentos e colunas de desconto
-- =============================================================================
ALTER TABLE public.comanda_pagamentos
  ADD COLUMN IF NOT EXISTS detalhe_conta TEXT DEFAULT NULL;

ALTER TABLE public.comanda_itens
  ADD COLUMN IF NOT EXISTS desconto_tipo TEXT
    CHECK (desconto_tipo IS NULL OR desconto_tipo IN ('percentual', 'valor_fixo')),
  ADD COLUMN IF NOT EXISTS desconto_valor NUMERIC(10,2)
    CHECK (desconto_valor IS NULL OR desconto_valor >= 0),
  ADD COLUMN IF NOT EXISTS desconto_origem TEXT
    CHECK (desconto_origem IS NULL OR desconto_origem IN ('aniversario', 'manual'));

-- =============================================================================
-- 2. Garantir políticas RLS de leitura e escrita para comandas, itens, pagamentos e caixas
--    (Corrige o cenário em que a RPC SECURITY DEFINER insere em comanda_pagamentos,
--     mas o SELECT da tela de Caixa retorna [] por falta de política RLS)
-- =============================================================================
ALTER TABLE public.comandas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Acesso total comandas" ON public.comandas;
CREATE POLICY "Acesso total comandas"
  ON public.comandas
  FOR ALL
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.comanda_itens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Acesso total comanda_itens" ON public.comanda_itens;
CREATE POLICY "Acesso total comanda_itens"
  ON public.comanda_itens
  FOR ALL
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.comanda_pagamentos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Acesso total comanda_pagamentos" ON public.comanda_pagamentos;
CREATE POLICY "Acesso total comanda_pagamentos"
  ON public.comanda_pagamentos
  FOR ALL
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.caixas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Acesso total caixas" ON public.caixas;
CREATE POLICY "Acesso total caixas"
  ON public.caixas
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- =============================================================================
-- 3. Atualiza RPC finalizar_comanda_atomica:
--    - Mantém travas Multi-PC para agendamentos unificados e cupom de aniversário
--    - Suporta desconto_geral na comanda com rateio proporcional na comissão (Opção B)
--    - Garante ao menos um pagamento registrado quando valor_total > 0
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
  v_desconto_geral NUMERIC(10,2);
  v_valor_total NUMERIC(10,2);
  v_base_pos_itens NUMERIC(10,2) := 0.00;
  v_fator_liquido_geral NUMERIC := 1.0;
  v_item_valor_bruto NUMERIC(10,2);
  v_item_desconto_valor NUMERIC(10,2);
  v_item_valor_liquido NUMERIC(10,2);
  v_item_valor_liquido_final NUMERIC(10,2);
  v_desc_tipo TEXT;
  v_desc_origem TEXT;
  v_desc_val NUMERIC(10,2);
  v_pct_comissao NUMERIC(5,2);
  v_val_comissao NUMERIC(10,2);
  v_agendamento_id UUID;
  v_agendamento_ids UUID[];
  v_comanda_existente RECORD;
  v_ag_tag_existente RECORD;
  v_qtd_pagamentos INT := 0;
BEGIN
  v_cliente_id := (p_payload->>'cliente_id')::UUID;
  v_subtotal := COALESCE((p_payload->>'subtotal')::NUMERIC, 0.00);
  v_desconto_total := COALESCE((p_payload->>'desconto')::NUMERIC, 0.00);
  v_desconto_geral := GREATEST(0.00, COALESCE((p_payload->>'desconto_geral')::NUMERIC, 0.00));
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

  -- 2. Inspeção dos itens da comanda (cupom aniversário + base pós-itens para rateio do desconto geral)
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'itens', '[]'::JSONB))
  LOOP
    v_desc_tipo := v_item->>'desconto_tipo';
    v_desc_origem := v_item->>'desconto_origem';
    v_desc_val := NULLIF(v_item->>'desconto_valor', '')::NUMERIC;

    IF v_desc_origem = 'aniversario' THEN
      v_qtd_cupom_aniversario := v_qtd_cupom_aniversario + 1;
      v_possui_cupom_aniversario := TRUE;
    END IF;

    v_item_valor_bruto := (v_item->>'valor_unitario')::NUMERIC * (v_item->>'quantidade')::INT;
    IF v_desc_tipo = 'percentual' AND v_desc_val IS NOT NULL THEN
      v_item_desconto_valor := v_item_valor_bruto * (LEAST(100.0, v_desc_val) / 100.0);
    ELSIF v_desc_tipo = 'valor_fixo' AND v_desc_val IS NOT NULL THEN
      v_item_desconto_valor := LEAST(v_item_valor_bruto, v_desc_val);
    ELSE
      v_item_desconto_valor := 0.00;
    END IF;

    v_base_pos_itens := v_base_pos_itens + GREATEST(0.00, v_item_valor_bruto - v_item_desconto_valor);
  END LOOP;

  IF v_base_pos_itens > 0 AND v_desconto_geral > 0 THEN
    v_fator_liquido_geral := GREATEST(0.0, (v_base_pos_itens - LEAST(v_base_pos_itens, v_desconto_geral)) / v_base_pos_itens);
  END IF;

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

  -- Valida presença de pagamento quando valor_total > 0
  SELECT COUNT(*)::INT
  INTO v_qtd_pagamentos
  FROM jsonb_array_elements(COALESCE(p_payload->'pagamentos', '[]'::JSONB)) AS pg
  WHERE COALESCE((pg->>'valor')::NUMERIC, 0) > 0;

  IF v_valor_total > 0 AND v_qtd_pagamentos = 0 THEN
    RAISE EXCEPTION 'É obrigatório informar pelo menos uma forma de pagamento para finalizar a comanda.';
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

  -- 4. Inserção dos Itens da Comanda com Desconto e Comissão sobre Valor Líquido Final (Opção B)
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'itens', '[]'::JSONB))
  LOOP
    v_desc_tipo := v_item->>'desconto_tipo';
    v_desc_origem := v_item->>'desconto_origem';
    v_desc_val := NULLIF(v_item->>'desconto_valor', '')::NUMERIC;
    v_pct_comissao := COALESCE((v_item->>'comissao_percentual')::NUMERIC, 60.0);

    v_item_valor_bruto := (v_item->>'valor_unitario')::NUMERIC * (v_item->>'quantidade')::INT;

    IF v_desc_tipo = 'percentual' AND v_desc_val IS NOT NULL THEN
      v_item_desconto_valor := v_item_valor_bruto * (LEAST(100.0, v_desc_val) / 100.0);
    ELSIF v_desc_tipo = 'valor_fixo' AND v_desc_val IS NOT NULL THEN
      v_item_desconto_valor := LEAST(v_item_valor_bruto, v_desc_val);
    ELSE
      v_item_desconto_valor := 0.00;
    END IF;

    v_item_valor_liquido := GREATEST(0.00, v_item_valor_bruto - v_item_desconto_valor);
    v_item_valor_liquido_final := ROUND((v_item_valor_liquido * v_fator_liquido_geral)::NUMERIC, 2);
    v_val_comissao := ROUND((v_item_valor_liquido_final * (v_pct_comissao / 100.0))::NUMERIC, 2);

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
  FOR v_pg IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'pagamentos', '[]'::JSONB))
  LOOP
    IF COALESCE((v_pg->>'valor')::NUMERIC, 0) > 0 THEN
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
    END IF;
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

-- =============================================================================
-- 4. Consulta de Diagnóstico (opcional — descomente para inspecionar no SQL Editor)
-- =============================================================================
-- SELECT
--   c.id,
--   c.numero_sequencial,
--   c.valor_total,
--   c.finalizada_em,
--   COUNT(cp.id) AS qtd_pagamentos,
--   STRING_AGG(cp.forma_pagamento::TEXT || COALESCE(' (' || cp.detalhe_conta || ')', ''), ', ') AS pagamentos
-- FROM public.comandas c
-- LEFT JOIN public.comanda_pagamentos cp ON cp.comanda_id = c.id
-- WHERE c.status = 'finalizada'
-- GROUP BY c.id, c.numero_sequencial, c.valor_total, c.finalizada_em
-- ORDER BY c.finalizada_em DESC
-- LIMIT 30;
