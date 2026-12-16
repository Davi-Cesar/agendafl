import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useAgendaStore } from '../../store/agenda.store';
import { useStatusCoresStore, STATUS_PADRAO } from '../../store/statusCores.store';
import { useProfissionaisStore } from '@modules/profissionais';
import { useCaixaStore } from '@modules/caixa';
import { gerarSlots, calcGeometry } from '@shared/lib/utils';
import { getDataHojeLocal } from '@shared/lib/formatters';
import { useThemeStore } from '@shared/lib/theme.store';
import type { Agendamento, Profissional } from '../../schemas/agendamento.schema';

const GRADE_INICIO = '07:00';
const GRADE_FIM = '20:30';
const SLOT_MIN = 30;
const SLOT_HEIGHT = 44;
const CLOCK_COL_WIDTH = 48;
const MIN_COL_WIDTH = 56;

function darkenHexForLightMode(hex: string): string {
  const clean = (hex || '#3b82f6').replace('#', '').trim();
  if (clean.length !== 6) return '#1d4ed8';
  const r = Math.max(0, Math.round((parseInt(clean.slice(0, 2), 16) || 0) * 0.56));
  const g = Math.max(0, Math.round((parseInt(clean.slice(2, 4), 16) || 0) * 0.56));
  const b = Math.max(0, Math.round((parseInt(clean.slice(4, 6), 16) || 0) * 0.56));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function parseTimeToMins(tStr: string): number {
  if (!tStr) return 0;
  const [h, m] = tStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function parseMinsToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface AgendamentoComLayout {
  apt: Agendamento;
  colIndex: number;
  totalCols: number;
  proxInicioNaSubColunaMin?: number;
}

/**
 * Calcula colunas lado a lado para agendamentos sobrepostos (encaixes) de um mesmo profissional.
 * Agrupa intervalos que se sobrepõem (direta ou transitivamente) e aloca cada card em uma sub-coluna,
 * preservando também o próximo agendamento da mesma sub-coluna para evitar colisão vertical.
 */
function calcularLayoutSobreposicao(apts: Agendamento[]): AgendamentoComLayout[] {
  if (apts.length === 0) return [];

  const itens = apts
    .map((apt) => {
      const ini = parseTimeToMins(apt.horarioInicio);
      const fimRaw = parseTimeToMins(apt.horarioFim);
      const fim = fimRaw > ini ? fimRaw : ini + 30;
      return { apt, ini, fim };
    })
    .sort((a, b) => a.ini - b.ini || b.fim - a.fim || a.apt.id.localeCompare(b.apt.id));

  // 1. Particiona em clusters de sobreposição
  const clusters: Array<typeof itens> = [];
  let clusterAtual: typeof itens = [];
  let maxFimCluster = -1;

  for (const item of itens) {
    if (clusterAtual.length === 0) {
      clusterAtual.push(item);
      maxFimCluster = item.fim;
    } else if (item.ini < maxFimCluster) {
      clusterAtual.push(item);
      if (item.fim > maxFimCluster) maxFimCluster = item.fim;
    } else {
      clusters.push(clusterAtual);
      clusterAtual = [item];
      maxFimCluster = item.fim;
    }
  }
  if (clusterAtual.length > 0) {
    clusters.push(clusterAtual);
  }

  // 2. Aloca sub-colunas em cada cluster
  const resultado: Array<{
    apt: Agendamento;
    ini: number;
    fim: number;
    colIndex: number;
    totalCols: number;
  }> = [];

  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const alocados: Array<{ item: (typeof itens)[number]; colIndex: number }> = [];

    for (const item of cluster) {
      let chosenCol = colEnds.findIndex((endMin) => endMin <= item.ini);
      if (chosenCol === -1) {
        chosenCol = colEnds.length;
        colEnds.push(item.fim);
      } else {
        colEnds[chosenCol] = item.fim;
      }
      alocados.push({ item, colIndex: chosenCol });
    }

    const totalCols = Math.max(1, colEnds.length);
    for (const { item, colIndex } of alocados) {
      resultado.push({
        apt: item.apt,
        ini: item.ini,
        fim: item.fim,
        colIndex,
        totalCols,
      });
    }
  }

  // 3. Calcula o próximo agendamento abaixo na mesma sub-coluna (ou ocupando mesma faixa horizontal)
  return resultado.map((cur) => {
    const curLeft = cur.colIndex / cur.totalCols;
    const curRight = (cur.colIndex + 1) / cur.totalCols;

    const proxInicioNaSubColunaMin = resultado
      .filter((other) => {
        if (other.apt.id === cur.apt.id) return false;
        if (other.ini < cur.fim) return false;
        const otherLeft = other.colIndex / other.totalCols;
        const otherRight = (other.colIndex + 1) / other.totalCols;
        // Só considera se houver interseção horizontal entre as sub-colunas
        return otherLeft < curRight - 0.001 && otherRight > curLeft + 0.001;
      })
      .map((other) => other.ini)
      .sort((a, b) => a - b)[0];

    return {
      apt: cur.apt,
      colIndex: cur.colIndex,
      totalCols: cur.totalCols,
      proxInicioNaSubColunaMin,
    };
  });
}

export function useGradeHorariosController() {
  const profissionais = useAgendaStore((s) => s.profissionais);
  const agendamentos = useAgendaStore((s) => s.agendamentos);
  const horariosMap = useAgendaStore((s) => s.horariosMap);
  const excecoesMap = useAgendaStore((s) => s.excecoesMap);
  const dataSelecionada = useAgendaStore((s) => s.dataSelecionada);
  const filtro = useAgendaStore((s) => s.filtroProfissional);
  const abrirModalNovo = useAgendaStore((s) => s.abrirModalNovo);
  const selecionarAgendamento = useAgendaStore((s) => s.selecionarAgendamento);
  const movimentoAnimacao = useAgendaStore((s) => s.movimentoAnimacao);
  const statusList = useStatusCoresStore((s) => s.statusList);
  const theme = useThemeStore((s) => s.theme);
  const isLightTheme = theme === 'light';
  const isDataPassada = dataSelecionada < getDataHojeLocal();
  const movingCardRef = useRef<HTMLDivElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  const getStatusTextColor = useCallback(
    (corHex: string) => (isLightTheme ? darkenHexForLightMode(corHex) : corHex),
    [isLightTheme]
  );

  const getStatusConfig = useCallback(
    (statusId: string) => {
      return statusList.find((item) => item.id === statusId) || STATUS_PADRAO[0];
    },
    [statusList]
  );

  const slots = useMemo(() => gerarSlots(GRADE_INICIO, GRADE_FIM, SLOT_MIN), []);

  const profFiltrados = useMemo(() => {
    if (!filtro.trim()) return profissionais;
    const f = filtro.toLowerCase();
    return profissionais.filter(
      (p) => p.nome.toLowerCase().includes(f) || p.especialidade.toLowerCase().includes(f)
    );
  }, [profissionais, filtro]);

  const gradeAltura = slots.length * SLOT_HEIGHT;

  const setComandaAtivaView = useAgendaStore((s) => s.setComandaAtivaView);
  const abrirAlertaCaixaFechado = useAgendaStore((s) => s.abrirAlertaCaixaFechado);
  const ordemPersonalizadaAtiva = useAgendaStore((s) => s.ordemPersonalizadaAtiva);
  const reordenarProfissionais = useAgendaStore((s) => s.reordenarProfissionais);
  const resetarOrdemProfissionais = useAgendaStore((s) => s.resetarOrdemProfissionais);

  const [draggedProfId, setDraggedProfId] = useState<string | null>(null);
  const [dragOverProfId, setDragOverProfId] = useState<string | null>(null);
  const [dropIndicatorSide, setDropIndicatorSide] = useState<'left' | 'right' | null>(null);

  const handleDragStart = useCallback((e: React.DragEvent, profId: string) => {
    e.dataTransfer.setData('text/plain', profId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedProfId(profId);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, targetProfId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const midX = rect.left + rect.width / 2;
    const side: 'left' | 'right' = e.clientX < midX ? 'left' : 'right';

    setDragOverProfId(targetProfId);
    setDropIndicatorSide(side);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent, targetProfId: string) => {
    const related = e.relatedTarget as Node | null;
    if (related && (e.currentTarget as HTMLElement).contains(related)) {
      return;
    }
    if (dragOverProfId === targetProfId) {
      setDragOverProfId(null);
      setDropIndicatorSide(null);
    }
  }, [dragOverProfId]);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetProfId: string) => {
      e.preventDefault();
      const sourceProfId = e.dataTransfer.getData('text/plain') || draggedProfId;

      if (sourceProfId && targetProfId && sourceProfId !== targetProfId) {
        reordenarProfissionais(sourceProfId, targetProfId, dropIndicatorSide || 'left');
      }

      setDraggedProfId(null);
      setDragOverProfId(null);
      setDropIndicatorSide(null);
    },
    [draggedProfId, dropIndicatorSide, reordenarProfissionais]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedProfId(null);
    setDragOverProfId(null);
    setDropIndicatorSide(null);
  }, []);

  const disponibilidadePorProfSlot = useMemo(() => {
    const partes = dataSelecionada.split('-');
    const diaSemana =
      partes.length === 3
        ? new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2])).getDay()
        : 1;

    const mapa = new Map<
      string,
      Record<
        string,
        {
          disponivel: boolean;
          atendePadrao: boolean;
          isExcecao: boolean;
          isAtendimentoExtra: boolean;
          isBloqueado: boolean;
          motivoExcecao: string;
        }
      >
    >();

    for (const prof of profFiltrados) {
      const profId = prof.id;
      const profHorarios = horariosMap[profId] || [];
      const profExcecoes = excecoesMap[profId] || [];
      const hDia = profHorarios.find((h: any) => h.diaSemana === diaSemana);
      const isDiaAtivo = hDia ? Boolean(hDia.ativo) : diaSemana !== 0;

      const mInicio = parseTimeToMins(hDia?.manhaInicio || '08:00');
      const mFim = parseTimeToMins(hDia?.manhaFim || '11:00');
      const tInicio = parseTimeToMins(hDia?.tardeInicio || '13:30');
      const tFim = parseTimeToMins(hDia?.tardeFim || '17:00');

      const excecoesData = profExcecoes
        .filter((e: any) => e.data === dataSelecionada)
        .map((exc: any) => ({
          incM: parseTimeToMins(exc.inicio),
          fimM: parseTimeToMins(exc.fim),
          tipo: exc.tipo,
          motivo: exc.motivo,
        }));

      const slotsProf: Record<
        string,
        {
          disponivel: boolean;
          atendePadrao: boolean;
          isExcecao: boolean;
          isAtendimentoExtra: boolean;
          isBloqueado: boolean;
          motivoExcecao: string;
        }
      > = {};

      for (const slotStr of slots) {
        const slotMin = parseTimeToMins(slotStr);
        let disponivel = false;
        let atendePadrao = false;
        let isAtendimentoExtra = false;
        let isBloqueado = false;
        let motivoExcecao = '';

        if (isDiaAtivo) {
          if ((slotMin >= mInicio && slotMin < mFim) || (slotMin >= tInicio && slotMin < tFim)) {
            disponivel = true;
            atendePadrao = true;
          }
        }

        for (const exc of excecoesData) {
          if (slotMin >= exc.incM && slotMin < exc.fimM) {
            if (exc.tipo === 'atendimento_extra') {
              disponivel = true;
              isAtendimentoExtra = true;
              motivoExcecao = exc.motivo || 'Atendimento Extra';
            } else if (exc.tipo === 'indisponibilidade' || exc.tipo === 'bloqueio') {
              disponivel = false;
              isBloqueado = true;
              motivoExcecao = exc.motivo || 'Indisponível (Exceção)';
            }
          }
        }

        const isExcecao = !atendePadrao || isAtendimentoExtra || isBloqueado;
        slotsProf[slotStr] = {
          disponivel,
          atendePadrao,
          isExcecao,
          isAtendimentoExtra,
          isBloqueado,
          motivoExcecao,
        };
      }

      mapa.set(profId, slotsProf);
    }

    return mapa;
  }, [profFiltrados, slots, dataSelecionada, horariosMap, excecoesMap]);

  const getDisponibilidadeProfissionalNoSlot = useCallback(
    (profId: string, slotStr: string) => {
      const cached = disponibilidadePorProfSlot.get(profId)?.[slotStr];
      if (cached) return cached;
      return {
        disponivel: false,
        atendePadrao: false,
        isExcecao: true,
        isAtendimentoExtra: false,
        isBloqueado: false,
        motivoExcecao: '',
      };
    },
    [disponibilidadePorProfSlot]
  );

  const handleSlotClick = useCallback(
    (profissionalId: string, horario: string, disponivel: boolean) => {
      if (!disponivel || isDataPassada) return; // Não abre se não tiver atendimento disponível ou se a data já passou
      const caixaAtivo = useCaixaStore.getState().caixaAtivo;
      if (!caixaAtivo) {
        abrirAlertaCaixaFechado();
        return;
      }

      // Se já houver um agendamento curto dentro deste slot de 30min (ex: 08:00 às 08:10),
      // sugere automaticamente o horário de término dele (ex: 08:10) para facilitar encaixes seguidos
      const slotInicioMin = parseTimeToMins(horario);
      const slotFimMin = slotInicioMin + SLOT_MIN;
      const aptsNoSlot = agendamentos
        .filter((a) => a.profissionalId === profissionalId && a.status !== 'faltou')
        .map((a) => ({
          ini: parseTimeToMins(a.horarioInicio),
          fim: parseTimeToMins(a.horarioFim),
        }))
        .filter((a) => a.ini >= slotInicioMin && a.ini < slotFimMin)
        .sort((a, b) => b.fim - a.fim);

      let horarioSugerido = horario;
      if (aptsNoSlot.length > 0 && aptsNoSlot[0].fim < slotFimMin) {
        horarioSugerido = parseMinsToTime(aptsNoSlot[0].fim);
      }

      abrirModalNovo({ profissionalId, horario: horarioSugerido });
    },
    [isDataPassada, agendamentos, abrirModalNovo, abrirAlertaCaixaFechado]
  );

  const handleCardClick = useCallback(
    (apt: Agendamento) => {
      selecionarAgendamento(apt);
    },
    [selecionarAgendamento]
  );

  const handleAbrirComandaDireta = useCallback(
    (apt: Agendamento) => {
      if (!apt.comandaId) return;
      const profissional = profissionais.find((p) => p.id === apt.profissionalId);
      setComandaAtivaView({
        tipo: 'detalhes',
        dados: {
          agendamentoId: apt.id,
          clienteId: apt.clienteId,
          clienteNome: apt.clienteNome,
          profissionalId: apt.profissionalId,
          profissionalNome: profissional?.nome || 'Profissional',
          servicoId: apt.servicoId,
          servico: apt.servico,
          horarioInicio: apt.horarioInicio,
          horarioFim: apt.horarioFim,
          observacoes: apt.observacoes,
          comandaId: apt.comandaId,
          comandaNumero: apt.comandaNumero || '#0001',
          comandaStatus: apt.comandaStatus || 'finalizada',
          valorTotal: apt.isRetorno ? 0 : (apt.valor || 0),
          subtotal: apt.isRetorno ? 0 : (apt.valor || 0),
          desconto: 0,
          itens: [
            {
              id: `item-${apt.id}`,
              servicoId: apt.servicoId,
              descricao: apt.isRetorno ? `${apt.servico} (Retorno)` : apt.servico,
              profissionalId: apt.profissionalId,
              profissional: profissional?.nome || 'Profissional',
              quantidade: 1,
              valorUnitario: apt.isRetorno ? 0 : (apt.valor || 0),
              desconto: null,
            },
          ],
        },
      });
    },
    [profissionais, setComandaAtivaView]
  );

  const layoutPorProfissional = useMemo(() => {
    const porProf = new Map<string, Agendamento[]>();
    for (const apt of agendamentos) {
      const lista = porProf.get(apt.profissionalId);
      if (lista) lista.push(apt);
      else porProf.set(apt.profissionalId, [apt]);
    }

    const layoutMapa = new Map<string, AgendamentoComLayout[]>();
    porProf.forEach((lista, profId) => {
      layoutMapa.set(profId, calcularLayoutSobreposicao(lista));
    });
    return layoutMapa;
  }, [agendamentos]);

  const getAgendamentosDoProf = useCallback(
    (profId: string) => {
      return agendamentos.filter((a) => a.profissionalId === profId);
    },
    [agendamentos]
  );

  const getAgendamentosComLayoutDoProf = useCallback(
    (profId: string): AgendamentoComLayout[] => {
      return layoutPorProfissional.get(profId) || [];
    },
    [layoutPorProfissional]
  );

  const [confirmModalData, setConfirmModalData] = useState<{
    profId: string;
    profNome: string;
    horario: string;
  } | null>(null);

  const handleDisabledSlotClick = useCallback(
    (prof: Profissional, slotStr: string) => {
      if (isDataPassada) return;
      const caixaAtivo = useCaixaStore.getState().caixaAtivo;
      if (!caixaAtivo) {
        abrirAlertaCaixaFechado();
        return;
      }
      setConfirmModalData({
        profId: prof.id,
        profNome: prof.nome,
        horario: slotStr,
      });
    },
    [isDataPassada, abrirAlertaCaixaFechado]
  );

  const handleCancelarConfirmacao = useCallback(() => {
    setConfirmModalData(null);
  }, []);

  const handleConfirmarCriarExcecao = useCallback(() => {
    if (!confirmModalData) return;
    const { profId, profNome, horario } = confirmModalData;
    const dataAtual = useAgendaStore.getState().dataSelecionada;

    setConfirmModalData(null);

    useProfissionaisStore.getState().setModalExcecaoConfig({
      aberto: true,
      profissionalId: profId,
      profissionalNome: profNome,
      dataStr: dataAtual,
      inicio: horario,
      fim: '',
      tipo: 'atendimento_extra',
      tipoTravado: true,
      onSalvarSuccess: (dataStr, inicio) => {
        useAgendaStore.getState().abrirModalNovo({
          profissionalId: profId,
          horario: inicio,
        });
      },
    });
  }, [confirmModalData]);

  useEffect(() => {
    if (!movimentoAnimacao) return;
    const rafId = window.requestAnimationFrame(() => {
      movingCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [movimentoAnimacao]);

  const getCardMoveAnimation = useCallback(
    (apt: Agendamento, newTop: number) => {
      if (!movimentoAnimacao || movimentoAnimacao.agendamentoId !== apt.id) {
        return { isMoving: false, moveFromX: 0, moveFromY: 0 };
      }

      const fromIdx = profFiltrados.findIndex(
        (p) => p.id === movimentoAnimacao.origemProfissionalId
      );
      const toIdx = profFiltrados.findIndex((p) => p.id === apt.profissionalId);

      const containerWidth = gridContainerRef.current?.clientWidth ?? 0;
      const activeColWidth =
        containerWidth > CLOCK_COL_WIDTH && profFiltrados.length > 0
          ? (containerWidth - CLOCK_COL_WIDTH) / profFiltrados.length
          : MIN_COL_WIDTH;

      const moveFromX =
        fromIdx !== -1 && toIdx !== -1 ? (fromIdx - toIdx) * activeColWidth : 0;
      const oldTop = calcGeometry(
        movimentoAnimacao.origemHorarioInicio,
        movimentoAnimacao.origemHorarioFim,
        GRADE_INICIO,
        SLOT_MIN,
        SLOT_HEIGHT
      ).top;
      const moveFromY = oldTop - newTop;

      return { isMoving: true, moveFromX, moveFromY };
    },
    [movimentoAnimacao, profFiltrados]
  );

  return {
    slots,
    profFiltrados,
    gradeAltura,
    slotHeight: SLOT_HEIGHT,
    clockColWidth: CLOCK_COL_WIDTH,
    minColWidth: MIN_COL_WIDTH,
    gridContainerRef,
    movimentoAnimacao,
    movingCardRef,
    getCardMoveAnimation,
    confirmModalData,
    draggedProfId,
    dragOverProfId,
    dropIndicatorSide,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
    ordemPersonalizadaAtiva,
    resetarOrdemProfissionais,
    getDisponibilidadeProfissionalNoSlot,
    handleSlotClick,
    handleDisabledSlotClick,
    handleCancelarConfirmacao,
    handleConfirmarCriarExcecao,
    handleCardClick,
    handleAbrirComandaDireta,
    getAgendamentosDoProf,
    getAgendamentosComLayoutDoProf,
    getStatusConfig,
    isLightTheme,
    isDataPassada,
    getStatusTextColor,
    calcGeometry: (inicio: string, fim: string) => calcGeometry(inicio, fim, GRADE_INICIO, SLOT_MIN, SLOT_HEIGHT),
  };
}

export type GradeHorariosController = ReturnType<typeof useGradeHorariosController>;
