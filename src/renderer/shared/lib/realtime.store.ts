import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@shared/supabase/client';
import { useRouterStore } from '@shared/router/router.store';
import { useAgendaStore } from '@modules/agenda/store/agenda.store';
import { useCaixaStore } from '@modules/caixa';
import { useComandasStore } from '@modules/comandas/store/comandas.store';
import { useClientesStore } from '@modules/clientes';
import { useProfissionaisStore } from '@modules/profissionais';
import { useServicosStore } from '@modules/servicos';
import { sincronizarStatusCoresRemoto } from '@modules/agenda/store/statusCores.store';

export type RealtimeSyncStatus = 'desconectado' | 'conectando' | 'conectado' | 'reconectando';

interface RealtimeState {
  status: RealtimeSyncStatus;
  ultimaSincronizacaoEm: number | null;
}

export const useRealtimeStore = create<RealtimeState>(() => ({
  status: 'desconectado',
  ultimaSincronizacaoEm: null,
}));

type DominioSync =
  | 'agenda'
  | 'caixa'
  | 'comandas'
  | 'clientes'
  | 'profissionais'
  | 'servicos'
  | 'configuracoes';

const DEBOUNCE_MS = 300;
const REVALIDACAO_COOLDOWN_CONECTADO_MS = 15000;
const REVALIDACAO_COOLDOWN_DESCONECTADO_MS = 3000;

const TABELA_DOMINIOS: Record<string, DominioSync[]> = {
  agendamentos: ['agenda', 'comandas'],
  caixas: ['caixa'],
  comandas: ['comandas', 'caixa', 'agenda'],
  comanda_itens: ['comandas', 'caixa'],
  profissionais: ['agenda', 'profissionais'],
  profissionais_horarios: ['agenda', 'profissionais'],
  profissionais_excecoes: ['agenda', 'profissionais'],
  profissionais_servicos: ['agenda', 'profissionais', 'servicos'],
  servicos: ['servicos', 'agenda'],
  clientes: ['clientes', 'agenda'],
  configuracoes_app: ['configuracoes'],
};

const RECARREGADORES: Record<DominioSync, () => void> = {
  agenda: () => {
    void useAgendaStore.getState().carregarAgenda({ silencioso: true });
  },
  caixa: () => {
    const caixaState = useCaixaStore.getState();
    void caixaState.carregarCaixa({ silencioso: true });
    if (caixaState.abaAtiva === 'anteriores') {
      void caixaState.carregarHistorico({ silencioso: true });
    }
  },
  comandas: () => {
    const comandasState = useComandasStore.getState();
    if (useRouterStore.getState().currentRoute === '/comandas' || comandasState.comandas.length > 0) {
      void comandasState.carregarComandas({ silencioso: true });
    }
  },
  clientes: () => {
    if (useRouterStore.getState().currentRoute === '/clientes') {
      void useClientesStore.getState().carregarClientes({ silencioso: true });
    }
  },
  profissionais: () => {
    if (useRouterStore.getState().currentRoute === '/profissionais') {
      void useProfissionaisStore.getState().carregarProfissionais({ silencioso: true });
    }
  },
  servicos: () => {
    if (useRouterStore.getState().currentRoute === '/servicos') {
      const servicosState = useServicosStore.getState();
      void servicosState.carregarServicos({ silencioso: true });
      void servicosState.carregarCategorias();
    }
  },
  configuracoes: () => {
    void sincronizarStatusCoresRemoto();
    void useAgendaStore.getState().sincronizarOrdemRemota();
  },
};

let canalAtivo: RealtimeChannel | null = null;
let listenersRegistrados = false;
let ultimaRevalidacaoEm = 0;
const timersDebounce = new Map<DominioSync, ReturnType<typeof setTimeout>>();

function agendarRecarga(dominio: DominioSync): void {
  const anterior = timersDebounce.get(dominio);
  if (anterior) clearTimeout(anterior);

  const timer = setTimeout(() => {
    timersDebounce.delete(dominio);
    useRealtimeStore.setState({ ultimaSincronizacaoEm: Date.now() });
    RECARREGADORES[dominio]();
  }, DEBOUNCE_MS);

  timersDebounce.set(dominio, timer);
}

function revalidarAoRetomar(): void {
  const agora = Date.now();
  const conectado = useRealtimeStore.getState().status === 'conectado';
  const cooldown = conectado
    ? REVALIDACAO_COOLDOWN_CONECTADO_MS
    : REVALIDACAO_COOLDOWN_DESCONECTADO_MS;
  if (agora - ultimaRevalidacaoEm < cooldown) return;
  ultimaRevalidacaoEm = agora;

  const rota = useRouterStore.getState().currentRoute;
  if (rota === '/agenda') agendarRecarga('agenda');
  if (rota === '/caixa' || !useCaixaStore.getState().caixaAtivo) agendarRecarga('caixa');
  if (!conectado) agendarRecarga('configuracoes');

  if (rota === '/comandas') agendarRecarga('comandas');
  else if (rota === '/clientes') agendarRecarga('clientes');
  else if (rota === '/profissionais') agendarRecarga('profissionais');
  else if (rota === '/servicos') agendarRecarga('servicos');
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    revalidarAoRetomar();
  }
}

/**
 * Inicia a assinatura de eventos do Supabase Realtime e a revalidação ao focar/reconectar
 * a janela (essencial para notebook ao sair de suspensão ou alternar entre os 2 PCs).
 * Chamada uma única vez no bootstrap da aplicação, fora de componentes React.
 */
export function iniciarSincronizacaoRealtime(): void {
  if (canalAtivo || typeof window === 'undefined') return;

  const supabaseUrl = process.env.SUPABASE_URL || '';
  if (!supabaseUrl || supabaseUrl.includes('placeholder-url')) return;

  useRealtimeStore.setState({ status: 'conectando' });

  let canal = supabase.channel('agendafl-sync-global');
  for (const tabela of Object.keys(TABELA_DOMINIOS)) {
    canal = canal.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: tabela },
      () => {
        const dominios = TABELA_DOMINIOS[tabela] || [];
        for (const dominio of dominios) {
          agendarRecarga(dominio);
        }
      }
    );
  }

  canalAtivo = canal.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      useRealtimeStore.setState({ status: 'conectado' });
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      useRealtimeStore.setState({ status: 'reconectando' });
    } else if (status === 'CLOSED') {
      useRealtimeStore.setState({ status: 'desconectado' });
    }
  });

  // Carrega preferências compartilhadas ao iniciar o app
  RECARREGADORES.configuracoes();

  if (!listenersRegistrados) {
    listenersRegistrados = true;
    window.addEventListener('focus', revalidarAoRetomar);
    window.addEventListener('online', revalidarAoRetomar);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
}

/** Encerra o canal Realtime e limpa timers/listeners ativos. */
export function pararSincronizacaoRealtime(): void {
  for (const timer of timersDebounce.values()) {
    clearTimeout(timer);
  }
  timersDebounce.clear();

  if (canalAtivo) {
    void supabase.removeChannel(canalAtivo);
    canalAtivo = null;
  }

  if (listenersRegistrados && typeof window !== 'undefined') {
    listenersRegistrados = false;
    window.removeEventListener('focus', revalidarAoRetomar);
    window.removeEventListener('online', revalidarAoRetomar);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }

  useRealtimeStore.setState({ status: 'desconectado' });
}
