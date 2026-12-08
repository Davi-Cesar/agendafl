import type { Profissional } from '../schemas/agendamento.schema';
import {
  CHAVE_ORDEM_PROFISSIONAIS,
  buscarConfiguracaoRemota,
  salvarConfiguracaoRemota,
} from '@shared/lib/configuracoes.service';

const STORAGE_KEY_ORDEM = 'agendafl_profissionais_ordem';

export function obterOrdemSalva(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ORDEM);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Erro ao ler ordem de profissionais do localStorage:', err);
    return [];
  }
}

function salvarOrdemLocal(ordemIds: string[]): void {
  try {
    if (ordemIds.length === 0) {
      localStorage.removeItem(STORAGE_KEY_ORDEM);
    } else {
      localStorage.setItem(STORAGE_KEY_ORDEM, JSON.stringify(ordemIds));
    }
  } catch (err) {
    console.error('Erro ao salvar ordem de profissionais no localStorage:', err);
  }
}

export function salvarOrdem(ordemIds: string[]): void {
  salvarOrdemLocal(ordemIds);
  void salvarConfiguracaoRemota(CHAVE_ORDEM_PROFISSIONAIS, ordemIds);
}

export function limparOrdemSalva(): void {
  salvarOrdemLocal([]);
  void salvarConfiguracaoRemota(CHAVE_ORDEM_PROFISSIONAIS, []);
}

export async function sincronizarOrdemProfissionaisRemota(): Promise<string[] | null> {
  const { encontrada, valor } = await buscarConfiguracaoRemota<string[]>(CHAVE_ORDEM_PROFISSIONAIS);
  if (encontrada && Array.isArray(valor)) {
    const limpa = valor.filter((id) => typeof id === 'string');
    salvarOrdemLocal(limpa);
    return limpa;
  }

  const local = obterOrdemSalva();
  if (local.length > 0) {
    await salvarConfiguracaoRemota(CHAVE_ORDEM_PROFISSIONAIS, local);
  }
  return null;
}

export function aplicarOrdemSalva(profs: Profissional[], ordemIds?: string[]): Profissional[] {
  const ids = ordemIds ?? obterOrdemSalva();
  if (!ids || ids.length === 0) return profs;

  const profsMap = new Map<string, Profissional>();
  profs.forEach((p) => profsMap.set(p.id, p));

  const resultado: Profissional[] = [];

  // 1. Adiciona os profissionais na ordem salva
  ids.forEach((id) => {
    const p = profsMap.get(id);
    if (p) {
      resultado.push(p);
      profsMap.delete(id);
    }
  });

  // 2. Adiciona os profissionais restantes (novos ou que não estavam no localStorage)
  profsMap.forEach((p) => {
    resultado.push(p);
  });

  return resultado;
}
