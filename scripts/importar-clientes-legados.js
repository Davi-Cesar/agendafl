/**
 * Script de Importação Segura de Clientes Extraídos - Agenda FL
 * Lê docs/data/clientes_extraidos.json e insere na tabela `clientes` do Supabase via REST API.
 * (Usa `fetch` nativo do Node 20 para não depender de WebSocket/Realtime.)
 *
 * Uso:
 *   node scripts/importar-clientes-legados.js --dry-run   (apenas simula e valida contra o banco)
 *   node scripts/importar-clientes-legados.js --executar  (grava no Supabase em lotes)
 */
const fs = require('node:fs');
const path = require('node:path');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://jwtvrbifxeaudizamunl.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp3dHZyYmlmeGVhdWRpemFtdW5sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYyODM0NzgsImV4cCI6MjEwMTg1OTQ3OH0.D1S4YxbvcXDvZ0_Pdc0kR6vkBmXvdpZ8ID3zKaW7TbA';

const ARQUIVO_EXTRAIDOS = path.join(__dirname, '..', 'docs', 'data', 'clientes_extraidos.json');
const TAMANHO_LOTE = 250;

function apenasDigitos(val) {
  return String(val || '').replace(/\D/g, '');
}

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function buscarClientesExistentes() {
  const todos = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/clientes?select=id,nome,telefone,cpf&removido_em=is.null&order=created_at.asc&offset=${offset}&limit=${pageSize}`;
    const res = await fetch(url, { headers: supabaseHeaders() });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Erro ao consultar clientes existentes no Supabase (${res.status}): ${txt}`);
    }
    const lote = await res.json();
    todos.push(...lote);
    if (lote.length < pageSize) break;
    offset += pageSize;
  }

  return todos;
}

async function inserirLoteClientes(lote) {
  const url = `${SUPABASE_URL}/rest/v1/clientes`;
  const res = await fetch(url, {
    method: 'POST',
    headers: supabaseHeaders({ Prefer: 'return=minimal' }),
    body: JSON.stringify(lote),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`HTTP ${res.status}: ${txt}`);
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const executar = args.has('--executar');

  if (!fs.existsSync(ARQUIVO_EXTRAIDOS)) {
    throw new Error(
      'Arquivo docs/data/clientes_extraidos.json não encontrado. Rode antes: node scripts/extrair-clientes-legados.js'
    );
  }

  const clientes = JSON.parse(fs.readFileSync(ARQUIVO_EXTRAIDOS, 'utf8'));
  console.log(`Registros carregados de clientes_extraidos.json: ${clientes.length}`);

  const existentes = await buscarClientesExistentes();
  console.log(`Clientes ativos/não-removidos já existentes no banco: ${existentes.length}`);

  const cpfsExistentes = new Set(
    existentes.map((c) => apenasDigitos(c.cpf)).filter(Boolean)
  );
  const nomeTelExistentes = new Set(
    existentes.map((c) => `${String(c.nome || '').trim().toLowerCase()}|${apenasDigitos(c.telefone)}`)
  );

  let cpfsPuladosPorJaExistir = 0;
  let jaExistentesPorNomeTel = 0;
  const payloadFinal = [];

  for (const c of clientes) {
    const chave = `${String(c.nome || '').trim().toLowerCase()}|${apenasDigitos(c.telefone)}`;
    if (nomeTelExistentes.has(chave)) {
      jaExistentesPorNomeTel += 1;
      continue;
    }

    let cpf = c.cpf || null;
    if (cpf && cpfsExistentes.has(cpf)) {
      cpf = null;
      cpfsPuladosPorJaExistir += 1;
    }

    payloadFinal.push({
      nome: c.nome,
      telefone: c.telefone ?? '',
      data_nascimento: c.data_nascimento || null,
      cpf,
      observacoes: c.observacoes || null,
      status: c.status || 'ativo',
      created_at: c.created_at,
      updated_at: c.updated_at,
    });
  }

  if (!executar) {
    console.log('\n[MODO SIMULAÇÃO / DRY-RUN] Nenhum registro foi gravado no banco.');
    console.log(`Registros prontos para inserção:            ${payloadFinal.length}`);
    console.log(`Pulados por já existirem (nome+telefone):   ${jaExistentesPorNomeTel}`);
    console.log(`CPFs zerados por já existirem no banco:     ${cpfsPuladosPorJaExistir}`);
    console.log('\nPara gravar no Supabase após revisar, execute:');
    console.log('  node scripts/importar-clientes-legados.js --executar');
    return;
  }

  let inseridos = 0;
  for (let i = 0; i < payloadFinal.length; i += TAMANHO_LOTE) {
    const lote = payloadFinal.slice(i, i + TAMANHO_LOTE);
    try {
      await inserirLoteClientes(lote);
    } catch (err) {
      throw new Error(`Falha ao inserir lote ${i}..${i + lote.length - 1}: ${err.message}`);
    }
    inseridos += lote.length;
    console.log(`Inseridos ${inseridos}/${payloadFinal.length}...`);
  }

  console.log('\nImportação concluída com sucesso!');
}

main().catch((err) => {
  console.error('ERRO:', err.message);
  process.exit(1);
});
