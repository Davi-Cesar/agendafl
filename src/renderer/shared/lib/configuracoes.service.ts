import { supabase } from '@shared/supabase/client';

export const CHAVE_STATUS_CORES = 'agenda_status_cores';
export const CHAVE_ORDEM_PROFISSIONAIS = 'agenda_profissionais_ordem';

let tabelaIndisponivel = false;

function isTabelaAusente(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

export async function buscarConfiguracaoRemota<T>(
  chave: string
): Promise<{ encontrada: boolean; valor: T | null }> {
  if (tabelaIndisponivel) return { encontrada: false, valor: null };

  try {
    const { data, error } = await supabase
      .from('configuracoes_app')
      .select('valor')
      .eq('chave', chave)
      .maybeSingle();

    if (error) {
      if (isTabelaAusente(error)) {
        tabelaIndisponivel = true;
        console.warn('Tabela configuracoes_app ainda não criada no Supabase; usando cache local.');
      }
      return { encontrada: false, valor: null };
    }

    if (!data) return { encontrada: false, valor: null };
    return { encontrada: true, valor: data.valor as T };
  } catch {
    return { encontrada: false, valor: null };
  }
}

export async function salvarConfiguracaoRemota<T>(chave: string, valor: T): Promise<void> {
  if (tabelaIndisponivel) return;

  try {
    const { error } = await supabase
      .from('configuracoes_app')
      .upsert(
        {
          chave,
          valor,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'chave' }
      );

    if (error && isTabelaAusente(error)) {
      tabelaIndisponivel = true;
      console.warn('Tabela configuracoes_app ainda não criada no Supabase; mantendo apenas localStorage.');
    }
  } catch {
    // Fallback silencioso para não interromper operação local
  }
}
