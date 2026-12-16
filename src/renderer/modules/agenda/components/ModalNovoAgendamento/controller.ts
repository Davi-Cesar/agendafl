import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAgendaStore } from '../../store/agenda.store';
import { CriarAgendamentoDTO, type CriarAgendamentoInput, type ServicoItem } from '../../schemas/agendamento.schema';
import * as agendaService from '../../services/agenda.service';
import { calcularHorarioFim } from '@shared/lib/utils';
import { getDataHojeLocal } from '@shared/lib/formatters';

function parseTimeToMins(tStr: string): number {
  if (!tStr) return 0;
  const [h, m] = tStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function useModalNovoAgendamentoController() {
  const aberto = useAgendaStore((s) => s.modalNovoAberto);
  const prefill = useAgendaStore((s) => s.modalNovoPrefill);
  const agendamentos = useAgendaStore((s) => s.agendamentos);
  const profissionais = useAgendaStore((s) => s.profissionais);
  const horariosMap = useAgendaStore((s) => s.horariosMap);
  const excecoesMap = useAgendaStore((s) => s.excecoesMap);
  const dataSelecionada = useAgendaStore((s) => s.dataSelecionada);
  const fecharModal = useAgendaStore((s) => s.fecharModalNovo);
  const criarAgendamento = useAgendaStore((s) => s.criarAgendamento);
  const carregando = useAgendaStore((s) => s.carregando);

  const [clienteIdSelecionado, setClienteIdSelecionado] = useState<string | undefined>(undefined);
  const [clienteNome, setClienteNomeState] = useState('');
  const [servico, setServico] = useState('');
  const [profissionalId, setProfissionalId] = useState('');
  const [data, setData] = useState(dataSelecionada);
  const [horarioInicio, setHorarioInicio] = useState('09:00');
  const [isRetorno, setIsRetorno] = useState(false);
  const [observacoes, setObservacoes] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [servicosList, setServicosList] = useState<ServicoItem[]>([]);
  const [carregandoServicos, setCarregandoServicos] = useState(false);
  const [clientesList, setClientesList] = useState<Array<{ id: string; nome: string; telefone: string }>>([]);
  const [buscandoClientes, setBuscandoClientes] = useState(false);
  const [autocompleteVisible, setAutocompleteVisible] = useState(false);
  const servicosReqIdRef = useRef(0);
  const clientesReqIdRef = useRef(0);

  const hojeStr = getDataHojeLocal();
  const hojeDate = useMemo(() => {
    const partes = hojeStr.split('-');
    return new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
  }, [hojeStr]);

  const setClienteNome = useCallback((valor: string) => {
    setClienteNomeState(valor);
    setClienteIdSelecionado(undefined);
  }, []);

  const carregarServicosDoProfissional = useCallback(async (profId: string, manterSeExistir?: string) => {
    const reqId = ++servicosReqIdRef.current;
    if (!profId) {
      setServicosList([]);
      setServico('');
      setCarregandoServicos(false);
      return;
    }

    setCarregandoServicos(true);
    try {
      const list = await agendaService.buscarServicosPorProfissional(profId);
      if (servicosReqIdRef.current !== reqId) return;

      setServicosList(list);
      if (list.length === 0) {
        setServico('');
      } else if (manterSeExistir && list.some((s) => s.nome === manterSeExistir)) {
        setServico(manterSeExistir);
      } else {
        setServico(list[0].nome);
      }
    } finally {
      if (servicosReqIdRef.current === reqId) {
        setCarregandoServicos(false);
      }
    }
  }, []);

  useEffect(() => {
    if (aberto) {
      const profInicial = prefill?.profissionalId || (profissionais[0]?.id ?? '');
      setClienteNomeState(prefill?.clienteNome || '');
      setClienteIdSelecionado(prefill?.clienteId || undefined);
      setClientesList([]);
      setServico(prefill?.servico || '');
      setServicosList([]);
      setIsRetorno(Boolean(prefill?.isRetorno));
      setObservacoes('');
      setErro(null);
      const hoje = getDataHojeLocal();
      const dataInicial = prefill?.data || dataSelecionada;
      setProfissionalId(profInicial);
      setHorarioInicio(prefill?.horario || '09:00');
      setData(dataInicial < hoje ? hoje : dataInicial);

      // Carrega apenas serviços vinculados ao profissional selecionado
      carregarServicosDoProfissional(profInicial, prefill?.servico);
    }
  }, [aberto, prefill, profissionais, dataSelecionada, carregarServicosDoProfissional]);

  // Busca sob demanda no Supabase conforme o usuário digita no campo de cliente (suporta 9.000+ clientes sem corte)
  useEffect(() => {
    if (!aberto) return;
    const termo = clienteNome.trim();
    if (!termo || clienteIdSelecionado) {
      setClientesList([]);
      setBuscandoClientes(false);
      return;
    }

    const reqId = ++clientesReqIdRef.current;
    setBuscandoClientes(true);

    const timer = setTimeout(() => {
      agendaService
        .buscarClientesPorTermo(termo, 25)
        .then((res) => {
          if (clientesReqIdRef.current === reqId) {
            setClientesList(res);
          }
        })
        .finally(() => {
          if (clientesReqIdRef.current === reqId) {
            setBuscandoClientes(false);
          }
        });
    }, 200);

    return () => clearTimeout(timer);
  }, [aberto, clienteNome, clienteIdSelecionado]);

  const handleProfissionalChange = useCallback(
    (novoProfId: string) => {
      setProfissionalId(novoProfId);
      carregarServicosDoProfissional(novoProfId, servico);
    },
    [carregarServicosDoProfissional, servico]
  );

  // Identifica se já há agendamentos no mesmo profissional/horário (sinalização de encaixe)
  const encaixesNoHorario = useMemo(() => {
    if (!profissionalId || !data || !horarioInicio || data !== dataSelecionada) return [];
    const servicoObj = servicosList.find((s) => s.nome === servico);
    const duracao = servicoObj ? servicoObj.duracaoMinutos : 60;
    const horarioFim = calcularHorarioFim(horarioInicio, duracao);
    const novoIni = parseTimeToMins(horarioInicio);
    const novoFim = parseTimeToMins(horarioFim);

    return agendamentos.filter((a) => {
      if (a.profissionalId !== profissionalId) return false;
      if (a.status === 'faltou' || a.status === 'cancelado') return false;
      const aIni = parseTimeToMins(a.horarioInicio);
      const aFim = parseTimeToMins(a.horarioFim);
      return aIni < novoFim && aFim > novoIni;
    });
  }, [profissionalId, data, dataSelecionada, horarioInicio, servico, servicosList, agendamentos]);

  // Verifica se o profissional atende normalmente no horário e data selecionados
  const isHorarioExcecao = useMemo(() => {
    if (!profissionalId || !data || !horarioInicio) return false;
    const partes = data.split('-');
    const diaSemana =
      partes.length === 3
        ? new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2])).getDay()
        : 1;

    const profHorarios = horariosMap[profissionalId] || [];
    const profExcecoes = excecoesMap[profissionalId] || [];
    const hDia = profHorarios.find((h: any) => h.diaSemana === diaSemana);
    const isDiaAtivo = hDia ? Boolean(hDia.ativo) : diaSemana !== 0;

    const slotMin = parseTimeToMins(horarioInicio);
    let atendePadrao = false;

    if (isDiaAtivo) {
      const mInicio = parseTimeToMins(hDia?.manhaInicio || '08:00');
      const mFim = parseTimeToMins(hDia?.manhaFim || '11:00');
      const tInicio = parseTimeToMins(hDia?.tardeInicio || '13:30');
      const tFim = parseTimeToMins(hDia?.tardeFim || '17:00');

      if ((slotMin >= mInicio && slotMin < mFim) || (slotMin >= tInicio && slotMin < tFim)) {
        atendePadrao = true;
      }
    }

    const excecoesData = profExcecoes.filter((e: any) => e.data === data);
    let isBloqueadoOuExtra = false;
    excecoesData.forEach((exc: any) => {
      const incM = parseTimeToMins(exc.inicio);
      const fimM = parseTimeToMins(exc.fim);
      if (slotMin >= incM && slotMin < fimM) {
        isBloqueadoOuExtra = true;
      }
    });

    return !atendePadrao || isBloqueadoOuExtra;
  }, [profissionalId, data, horarioInicio, horariosMap, excecoesMap]);

  const matchesAutocomplete = clienteNome.trim() ? clientesList : [];

  const handleSelectCliente = useCallback((item: { id: string; nome: string }) => {
    setClienteNomeState(item.nome);
    setClienteIdSelecionado(item.id);
    setAutocompleteVisible(false);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setErro(null);

      if (data < getDataHojeLocal()) {
        setErro('Não é possível criar agendamentos em datas anteriores à data atual.');
        return;
      }

      const servicoObj = servicosList.find((s) => s.nome === servico);
      const duracao = servicoObj ? servicoObj.duracaoMinutos : 60;
      const horarioFim = calcularHorarioFim(horarioInicio, duracao);

      const inputRaw: CriarAgendamentoInput = {
        clienteId: clienteIdSelecionado,
        clienteNome,
        servico,
        profissionalId,
        data,
        horarioInicio,
        horarioFim,
        isRetorno,
        observacoes,
      };

      try {
        const valid = CriarAgendamentoDTO.parse(inputRaw);
        await criarAgendamento(valid);
      } catch (err: any) {
        if (err.errors && err.errors.length > 0) {
          setErro(err.errors[0].message);
        } else {
          setErro(err instanceof Error ? err.message : 'Erro ao validar formulário');
        }
      }
    },
    [clienteIdSelecionado, clienteNome, servico, profissionalId, data, horarioInicio, isRetorno, observacoes, servicosList, criarAgendamento]
  );

  return {
    aberto,
    profissionais,
    servicosList,
    carregandoServicos,
    buscandoClientes,
    clienteNome,
    setClienteNome,
    servico,
    setServico,
    profissionalId,
    setProfissionalId,
    handleProfissionalChange,
    data,
    setData,
    hojeDate,
    horarioInicio,
    setHorarioInicio,
    isHorarioExcecao,
    encaixesNoHorario,
    isRetorno,
    setIsRetorno,
    observacoes,
    setObservacoes,
    erro,
    carregando,
    autocompleteVisible,
    setAutocompleteVisible,
    matchesAutocomplete,
    handleSelectCliente,
    handleSubmit,
    fecharModal,
  };
}

export type ModalNovoAgendamentoController = ReturnType<typeof useModalNovoAgendamentoController>;
