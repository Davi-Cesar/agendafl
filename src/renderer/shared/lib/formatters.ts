/**
 * Utilitários compartilhados de formatação para CPF, Celular/Telefone e Datas.
 */

/**
 * Extrai apenas os dígitos numéricos (0-9) de uma string.
 */
export function apenasDigitos(val?: string | null): string {
  if (!val) return '';
  return val.replace(/\D/g, '');
}

/**
 * Formata CPF para o padrão 000.000.000-00.
 * Aceita até 11 dígitos numéricos e aceita entrada já formatada ou crua.
 */
export function formatarCPF(val?: string | null): string {
  const digits = apenasDigitos(val).slice(0, 11);
  if (!digits) return '';

  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

/**
 * Formata celular/telefone para o padrão (00) 00000-0000 ou (00) 0000-0000.
 * Aceita até 11 dígitos numéricos.
 */
export function formatarCelular(val?: string | null): string {
  const digits = apenasDigitos(val).slice(0, 11);
  if (!digits) return '';

  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Formata data de nascimento no formato ISO (YYYY-MM-DD) para o formato brasileiro (DD/MM/AAAA).
 * Retorna 'Não informada' se o parâmetro estiver vazio ou nulo.
 */
export function formatarDataBR(dataIso?: string | null): string {
  if (!dataIso) return 'Não informada';
  const limpo = dataIso.trim();
  if (!limpo) return 'Não informada';

  // Se já for DD/MM/YYYY
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(limpo)) return limpo;

  // Formato YYYY-MM-DD ou ISO datetime
  const partes = limpo.split('T')[0].split('-');
  if (partes.length === 3) {
    const [ano, mes, dia] = partes;
    if (ano.length === 4 && mes.length === 2 && dia.length === 2) {
      return `${dia}/${mes}/${ano}`;
    }
  }

  return limpo;
}

/**
 * Formata data de nascimento para exibição (`DD/MM`), omitindo o ano,
 * e retorna `"-"` quando não houver data cadastrada.
 */
export function formatarDataNascimentoBR(dataIso?: string | null): string {
  const formatada = formatarDataBR(dataIso);
  if (formatada === 'Não informada') return '-';

  const match = formatada.match(/^(\d{2}\/\d{2})\/\d{4}$/);
  return match ? match[1] : formatada;
}

/**
 * Aplica máscara DD/MM para entrada de aniversário (apenas dia e mês, até 4 dígitos).
 */
export function formatarDiaMesInput(val?: string | null): string {
  const digits = apenasDigitos(val).slice(0, 4);
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}`;
}

/**
 * Extrai "DD/MM" a partir de uma data ISO (YYYY-MM-DD), DD/MM/AAAA ou DD/MM.
 * Retorna string vazia se ausente ou inválida.
 */
export function extrairDiaMesDeISO(dataIso?: string | null): string {
  if (!dataIso) return '';
  const limpo = dataIso.trim();
  if (!limpo) return '';

  if (/^\d{2}\/\d{2}$/.test(limpo)) return limpo;

  const formatada = formatarDataBR(limpo);
  const match = formatada.match(/^(\d{2}\/\d{2})\/\d{4}$/);
  return match ? match[1] : '';
}

/**
 * Converte aniversário "DD/MM" para ISO "YYYY-MM-DD" utilizando o ano bissexto sentinela 2000
 * (ou preserva um ano válido informado), validando mês (01-12) e dia real do calendário (inclui 29/02).
 * Retorna null se a entrada estiver incompleta ou inválida.
 */
export function converterDiaMesParaISO(diaMes?: string | null, anoPreservado?: number): string | null {
  if (!diaMes) return null;
  const limpo = diaMes.trim();
  const match = limpo.match(/^(\d{2})\/(\d{2})$/);
  if (!match) return null;

  const dia = Number(match[1]);
  const mes = Number(match[2]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;

  // Valida o dia no ano bissexto sentinela 2000 (permite 29/02)
  const dataTeste = new Date(2000, mes - 1, dia);
  if (dataTeste.getMonth() !== mes - 1 || dataTeste.getDate() !== dia) {
    return null;
  }

  let anoFinal = 2000;
  if (anoPreservado && Number.isInteger(anoPreservado) && anoPreservado >= 1900 && anoPreservado <= 2100) {
    const dataPreservada = new Date(anoPreservado, mes - 1, dia);
    if (dataPreservada.getMonth() === mes - 1 && dataPreservada.getDate() === dia) {
      anoFinal = anoPreservado;
    }
  }

  const mm = String(mes).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  return `${String(anoFinal).padStart(4, '0')}-${mm}-${dd}`;
}

/**
 * Converte data no formato brasileiro DD/MM/AAAA para formato ISO (YYYY-MM-DD).
 */
export function formatarDataISO(dataBR?: string | null): string | null {
  if (!dataBR) return null;
  const limpo = dataBR.trim();
  if (!limpo) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return limpo;

  const partes = limpo.split('/');
  if (partes.length === 3) {
    const [dia, mes, ano] = partes;
    if (dia.length === 2 && mes.length === 2 && ano.length === 4) {
      return `${ano}-${mes}-${dia}`;
    }
  }

  return null;
}

/** Ligações do português que permanecem em minúsculo no meio de um nome (ex.: "Pé e Mão", "Maria da Silva"). */
const LIGACOES_MINUSCULAS = new Set(['e', 'de', 'da', 'do', 'das', 'dos']);

/**
 * Coloca a primeira letra de cada palavra em maiúscula e as demais em minúscula
 * (ex.: "pé e mão" -> "Pé e Mão", "JOÃO DA SILVA" -> "João da Silva").
 * Preserva os espaços digitados, inclusive o espaço final, para não atrapalhar a digitação.
 */
export function formatarNomeProprio(val?: string | null): string {
  if (!val) return '';

  let indicePalavra = 0;
  return val
    .toLowerCase()
    .split(/(\s+)/)
    .map((trecho) => {
      if (trecho === '' || /^\s+$/.test(trecho)) return trecho;

      const ehPrimeira = indicePalavra === 0;
      indicePalavra += 1;

      if (!ehPrimeira && LIGACOES_MINUSCULAS.has(trecho)) return trecho;
      return trecho.charAt(0).toUpperCase() + trecho.slice(1);
    })
    .join('');
}

/**
 * Retorna a data atual no fuso local do usuário no formato ISO 'YYYY-MM-DD'.
 * Evita o bug de conversão UTC onde horários noturnos (após 21h em UTC-3) pulam para o dia seguinte.
 */
export function getDataHojeLocal(): string {
  const d = new Date();
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}
