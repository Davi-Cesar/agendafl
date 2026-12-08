-- Migration SQL: Habilita Supabase Realtime para uso simultâneo em múltiplos computadores (Fase 2)
-- Segura e idempotente: pode ser executada com a v1.2.2 em produção sem quebrar nada.

-- 1. REPLICA IDENTITY FULL nas tabelas operacionais principais para eventos UPDATE/DELETE completos
ALTER TABLE IF EXISTS public.agendamentos REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.caixas REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.comandas REPLICA IDENTITY FULL;

-- 2. Garante que todas as tabelas relevantes estejam na publicação `supabase_realtime`
DO $$
DECLARE
  tabela TEXT;
  tabelas TEXT[] := ARRAY[
    'agendamentos',
    'comandas',
    'comanda_itens',
    'caixas',
    'clientes',
    'profissionais',
    'profissionais_horarios',
    'profissionais_excecoes',
    'servicos',
    'profissionais_servicos'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tabela IN ARRAY tabelas
    LOOP
      IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = tabela
      ) AND NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tabela
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tabela);
      END IF;
    END LOOP;
  END IF;
END
$$;
