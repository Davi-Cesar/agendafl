-- Migration SQL: Permitir Encaixe de Clientes no Mesmo Horário
-- Data: 2026-12-15
-- IMPORTANTE: Aplicar no SQL Editor do Supabase para liberar encaixes na grade.
-- Segura e idempotente (pode ser executada mais de uma vez sem erro).

-- =============================================================================
-- Atualiza a função prevent_agendamento_overlap() da trigger trg_prevent_agendamento_overlap
-- Comportamento novo:
--   - Permite encaixe de clientes DIFERENTES no mesmo profissional, data e horário.
--   - Mantém a trava atômica (Multi-PC) apenas contra duplicidade exata do MESMO cliente
--     no mesmo profissional, data e horário de início (evita clique duplo simultâneo).
-- =============================================================================
CREATE OR REPLACE FUNCTION public.prevent_agendamento_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_duplicado RECORD;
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

  -- Bloqueia apenas se o MESMO cliente já estiver agendado no mesmo profissional, data e horário exato
  IF NEW.cliente_id IS NOT NULL THEN
    SELECT a.id, a.horario_inicio, a.horario_fim, c.nome AS cliente_nome
    INTO v_duplicado
    FROM public.agendamentos a
    LEFT JOIN public.clientes c ON c.id = a.cliente_id
    WHERE a.profissional_id = NEW.profissional_id
      AND a.data = NEW.data
      AND a.cliente_id = NEW.cliente_id
      AND a.horario_inicio = NEW.horario_inicio
      AND a.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
      AND a.status NOT IN ('faltou', 'cancelado')
    LIMIT 1;

    IF FOUND THEN
      v_cliente_nome := COALESCE(v_duplicado.cliente_nome, 'Este cliente');
      RAISE EXCEPTION 'CONFLITO_HORARIO: % já está agendado(a) às % com este profissional nesta data.',
        v_cliente_nome,
        TO_CHAR(v_duplicado.horario_inicio, 'HH24:MI');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_agendamento_overlap ON public.agendamentos;
CREATE TRIGGER trg_prevent_agendamento_overlap
  BEFORE INSERT OR UPDATE OF profissional_id, data, horario_inicio, horario_fim, status, cliente_id
  ON public.agendamentos
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_agendamento_overlap();
