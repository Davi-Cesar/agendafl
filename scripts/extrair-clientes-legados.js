/**
 * Extrai e normaliza os clientes do sistema antigo (docs/clientes_supabase_todos.json)
 * mantendo estritamente apenas as colunas compatíveis com a tabela `clientes` do Agenda FL.
 *
 * Uso: node scripts/extrair-clientes-legados.js
 * Saída: docs/data/clientes_extraidos.json
 */
const fs = require('node:fs');
const path = require('node:path');

const DDD_PADRAO = '84';
const ANO_SENTINELA_ANIVERSARIO = '2000'; // Ano bissexto para suportar 29/02 na coluna DATE

const ORIGEM_PATH = path.join(__dirname, '..', 'docs', 'clientes_supabase_todos.json');
const DESTINO_PATH = path.join(__dirname, '..', 'docs', 'data', 'clientes_extraidos.json');

const REGEX_EXCLUIDO = /\(excluido\d*\)/i;
const REGEX_TELEFONE_NO_NOME = /\d{4}[-.\s]?\d{4}/;
const REGEX_CPF_EM_OBS = /(?:cpf\s*[:;.-]?\s*)?(\d{3}[.\s]*\d{3}[.\s]*\d{3}[.\s/-]*\d{2})/i;

function apenasDigitos(val) {
  return String(val || '').replace(/\D/g, '');
}

function limparEspacos(val) {
  return String(val || '').replace(/\s+/g, ' ').trim();
}

function contarLetras(val) {
  const m = String(val || '').match(/[a-zA-ZÀ-ÿ]/g);
  return m ? m.length : 0;
}

function normalizarChaveNome(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pontuacaoNomeLimpo(nome) {
  const s = String(nome || '').trim();
  let score = 0;

  // Penaliza símbolos de ruído no início ou fim (*, /, ., -, ~, !, @)
  if (/^[*\/.\-~!@]+|[*\/.\-~!@]+$/.test(s)) score -= 100;
  // Penaliza parênteses desbalanceados (ex.: "Murilo (Vanessa")
  const abre = (s.match(/\(/g) || []).length;
  const fecha = (s.match(/\)/g) || []).length;
  if (abre !== fecha) score -= 50;
  // Premia espaço antes de '(' (ex.: "Francisca (Tica)" > "Francisca(tica)")
  if (/\s\(/.test(s)) score += 10;
  // Premia acentuação preservada e inicial maiúscula
  if (/[À-ÿ]/.test(s)) score += 5;
  if (/^[A-ZÀ-Ý]/.test(s)) score += 3;

  return score;
}

function mesclarObservacoes(obsA, obsB) {
  const partes = [];
  for (const obs of [obsA, obsB]) {
    if (!obs) continue;
    for (const p of String(obs).split(' | ')) {
      const limpo = p.trim();
      if (limpo && !partes.includes(limpo)) {
        partes.push(limpo);
      }
    }
  }
  return partes.length > 0 ? partes.join(' | ') : null;
}

function mesclarRegistrosDuplicados(atual, novo) {
  const scoreAtual = pontuacaoNomeLimpo(atual.nome);
  const scoreNovo = pontuacaoNomeLimpo(novo.nome);

  let nomeEscolhido = atual.nome;
  if (scoreNovo > scoreAtual || (scoreNovo === scoreAtual && novo.updated_at > atual.updated_at)) {
    nomeEscolhido = novo.nome;
  }

  return {
    nome: nomeEscolhido,
    telefone: atual.telefone || novo.telefone,
    data_nascimento:
      novo.updated_at >= atual.updated_at
        ? novo.data_nascimento || atual.data_nascimento
        : atual.data_nascimento || novo.data_nascimento,
    cpf: atual.cpf || novo.cpf,
    observacoes: mesclarObservacoes(atual.observacoes, novo.observacoes),
    status: 'ativo',
    created_at: atual.created_at <= novo.created_at ? atual.created_at : novo.created_at,
    updated_at: atual.updated_at >= novo.updated_at ? atual.updated_at : novo.updated_at,
  };
}

function resolverNomeETelefoneResgatado(registro) {
  const nomeOriginal = limparEspacos(registro.nome);
  const nomeCadastro = limparEspacos(registro.nome_cadastro);

  if (REGEX_TELEFONE_NO_NOME.test(nomeOriginal) && contarLetras(nomeCadastro) >= 2) {
    return {
      nome: nomeCadastro,
      telefoneResgatado: nomeOriginal,
    };
  }

  if (contarLetras(nomeOriginal) < 2 && contarLetras(nomeCadastro) >= 2) {
    return {
      nome: nomeCadastro,
      telefoneResgatado: null,
    };
  }

  return {
    nome: nomeOriginal,
    telefoneResgatado: null,
  };
}

function separarCandidatosTelefone(texto) {
  if (!texto) return [];
  const bruto = String(texto).trim();
  if (!bruto) return [];

  // Divide por '/', 'ou', ou padrão de dois celulares juntos tipo "9.8875-0487-9.8838-6488", "9.8671-0345-98757-1131" ou "9.9809-8503 9.9837-2984"
  const partes = bruto
    .split(/\s*(?:\/|\bou\b)\s*|(?<=\d{4})\s*-\s*(?=9[\d.]*\d{4}\s*-\s*\d{4})|(?<=\d{4})\s+(?=(?:\(\d{2,3}\)\s*)?9[\d.\s-]{7,})/i)
    .map((p) => p.trim())
    .filter(Boolean);

  return partes.length > 0 ? partes : [bruto];
}

function normalizarNumeroIndividual(bruto) {
  let digits = apenasDigitos(bruto);
  if (!digits) return '';

  // Remove código do país +55 quando vier em número brasileiro (12 ou 13 dígitos começando com 55)
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }

  // Remove zero à esquerda do DDD (ex.: 011, 013, 015 -> 11, 13, 15)
  if ((digits.length === 11 || digits.length === 12) && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  // Números locais sem DDD (8 ou 9 dígitos) recebem o DDD padrão
  if (digits.length === 8 || digits.length === 9) {
    return `${DDD_PADRAO}${digits}`;
  }

  // Números válidos com DDD (10 ou 11 dígitos) ou internacionais (>11)
  if (digits.length >= 10) {
    return digits;
  }

  // Menos de 8 dígitos (ex.: "9", "9.", "-.", "9160-") é dado inválido/incompleto
  return '';
}

function normalizarTelefones(registro, telefoneResgatado) {
  const fontes = [
    registro.telefone_principal,
    registro.celular,
    registro.telefone,
    telefoneResgatado,
  ].filter(Boolean);

  const candidatos = [];
  for (const fonte of fontes) {
    for (const parte of separarCandidatosTelefone(fonte)) {
      const norm = normalizarNumeroIndividual(parte);
      if (norm && !candidatos.includes(norm)) {
        candidatos.push(norm);
      }
    }
  }

  return {
    principal: candidatos[0] || '',
    secundarios: candidatos.slice(1),
  };
}

function converterAniversario(aniversario) {
  if (!aniversario) return null;
  const match = String(aniversario).trim().match(/^(\d{2})\/(\d{2})$/);
  if (!match) return null;

  const dia = Number(match[1]);
  const mes = Number(match[2]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;

  const diasPorMes2000 = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (dia > diasPorMes2000[mes - 1]) return null;

  return `${ANO_SENTINELA_ANIVERSARIO}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function extrairCpfBrutoDeObservacao(observacao) {
  if (!observacao) return { cpf: null, observacaoRestante: null };

  const texto = String(observacao);
  const match = texto.match(REGEX_CPF_EM_OBS);
  let cpf = null;
  let restante = texto;

  if (match) {
    const digits = apenasDigitos(match[1]);
    // Só extrai como CPF se tiver exatamente 11 dígitos e não for sequência repetida (ex.: 00000000000)
    if (digits.length === 11 && !/^(\d)\1{10}$/.test(digits)) {
      cpf = digits;
      restante = (texto.slice(0, match.index) + ' ' + texto.slice(match.index + match[0].length)).trim();
    }
  }

  // Limpa restos soltos como apenas "CPF" sem número ou pontuações sobrando
  restante = restante
    .replace(/^\s*cpf\s*[:;.-]?\s*$/i, '')
    .replace(/^\s*cpf\s*\n+/i, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return {
    cpf,
    observacaoRestante: restante || null,
  };
}

function formatarTimestampLocal(valor, isDateOnly) {
  if (!valor) return new Date().toISOString();
  const s = String(valor).trim();
  if (isDateOnly && /^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return `${s}T00:00:00-03:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) {
    return `${s}-03:00`;
  }
  return s;
}

function main() {
  const raw = JSON.parse(fs.readFileSync(ORIGEM_PATH, 'utf8'));

  const stats = {
    totalOrigem: raw.length,
    descartadosExcluidoNoNome: 0,
    descartadosOcupado: 0,
    descartadosNomeInvalido: 0,
    descartadosTeste: 0,
    duplicadosRemovidos: 0,
    convertidosDeInativoParaAtivo: 0,
    nomesCorrigidosDeCadastro: 0,
    totalAtivos: 0,
    totalInativos: 0,
    comTelefone: 0,
    semTelefone: 0,
    telefonesComDddPrefixado: 0,
    telefonesSecundariosPreservadosEmObs: 0,
    comDataNascimento: 0,
    cpfsExtraidos: 0,
    cpfsDuplicadosIgnorados: 0,
    comObservacoes: 0,
  };

  // 1ª passada: filtrar registros válidos (ativos e inativos não-excluídos) e extrair CPF candidato
  const candidatos = [];
  const melhorPorCpf = new Map(); // cpf -> { belezasoftId, ultimaVenda }

  for (const r of raw) {
    if (REGEX_EXCLUIDO.test(String(r.nome || ''))) {
      stats.descartadosExcluidoNoNome += 1;
      continue;
    }

    if (r.belezasoft_id === 4659) {
      stats.descartadosTeste += 1;
      continue;
    }

    const { nome, telefoneResgatado } = resolverNomeETelefoneResgatado(r);
    if (nome !== limparEspacos(r.nome)) {
      stats.nomesCorrigidosDeCadastro += 1;
    }

    if (nome.toLowerCase() === 'ocupado') {
      stats.descartadosOcupado += 1;
      continue;
    }

    if (contarLetras(nome) < 2) {
      stats.descartadosNomeInvalido += 1;
      continue;
    }

    const { cpf, observacaoRestante } = extrairCpfBrutoDeObservacao(r.observacao);
    if (cpf) {
      const atual = melhorPorCpf.get(cpf);
      const chaveAtual = atual ? `${atual.ultimaVenda || ''}|${String(atual.belezasoftId).padStart(8, '0')}` : '';
      const chaveNova = `${r.ultima_venda || ''}|${String(r.belezasoft_id).padStart(8, '0')}`;
      if (!atual || chaveNova > chaveAtual) {
        melhorPorCpf.set(cpf, {
          belezasoftId: r.belezasoft_id,
          ultimaVenda: r.ultima_venda || '',
        });
      }
    }

    candidatos.push({
      original: r,
      nome,
      telefoneResgatado,
      cpfCandidato: cpf,
      observacaoRestante,
    });
  }

  // 2ª passada: montar objetos finais estritamente compatíveis com a tabela `clientes`
  // e mesclar duplicados idênticos e evidentes (mesmo nome normalizado ignorando acentos/símbolos + mesmo telefone).
  const mapaUnicos = new Map();
  const extraidos = [];

  for (const item of candidatos) {
    const r = item.original;
    const { principal, secundarios } = normalizarTelefones(r, item.telefoneResgatado);

    let recebeuDddPadrao = false;
    if (principal) {
      const fonteBruta = r.telefone_principal || r.celular || r.telefone || item.telefoneResgatado || '';
      const primeiraParte = separarCandidatosTelefone(fonteBruta)[0] || '';
      const digitosOriginais = apenasDigitos(primeiraParte);
      if (digitosOriginais.length === 8 || digitosOriginais.length === 9) {
        recebeuDddPadrao = true;
      }
    }

    const dataNascimento = converterAniversario(r.aniversario);

    let cpfFinal = null;
    let cpfDuplicadoIgnorado = false;
    const obsPartes = [];
    if (item.observacaoRestante) {
      obsPartes.push(item.observacaoRestante);
    }

    if (item.cpfCandidato) {
      const vencedor = melhorPorCpf.get(item.cpfCandidato);
      if (vencedor && vencedor.belezasoftId === r.belezasoft_id) {
        cpfFinal = item.cpfCandidato;
      } else {
        cpfDuplicadoIgnorado = true;
        obsPartes.push(`CPF (${item.cpfCandidato}) mantido apenas no cadastro mais recente`);
      }
    }

    if (secundarios.length > 0) {
      obsPartes.push(`Tel. secundário: ${secundarios.join(' / ')}`);
    }

    const observacoes = obsPartes.length > 0 ? obsPartes.join(' | ') : null;

    const registroFinal = {
      nome: item.nome,
      telefone: principal,
      data_nascimento: dataNascimento,
      cpf: cpfFinal,
      observacoes,
      status: 'ativo',
      created_at: formatarTimestampLocal(r.data_cadastro, true),
      updated_at: formatarTimestampLocal(r.ultima_atualizacao_belezasoft, false),
    };

    const chaveEvidente = `${normalizarChaveNome(registroFinal.nome)}|${registroFinal.telefone}`;
    const existente = mapaUnicos.get(chaveEvidente);
    if (existente) {
      stats.duplicadosRemovidos += 1;
      extraidos[existente.index] = mesclarRegistrosDuplicados(extraidos[existente.index], registroFinal);
      if (recebeuDddPadrao) existente.recebeuDddPadrao = true;
      if (cpfDuplicadoIgnorado) existente.cpfDuplicadoIgnorado = true;
      if (r.ativo === false) existente.veioDeInativo = true;
      continue;
    }

    const meta = {
      index: extraidos.length,
      recebeuDddPadrao,
      cpfDuplicadoIgnorado,
      veioDeInativo: r.ativo === false,
    };
    mapaUnicos.set(chaveEvidente, meta);
    extraidos.push(registroFinal);
  }

  for (const meta of mapaUnicos.values()) {
    const reg = extraidos[meta.index];
    if (reg.status === 'ativo') stats.totalAtivos += 1;
    else stats.totalInativos += 1;
    if (meta.veioDeInativo) stats.convertidosDeInativoParaAtivo += 1;
    if (reg.telefone) {
      stats.comTelefone += 1;
      if (meta.recebeuDddPadrao) stats.telefonesComDddPrefixado += 1;
    } else {
      stats.semTelefone += 1;
    }
    if (reg.data_nascimento) stats.comDataNascimento += 1;
    if (reg.cpf) stats.cpfsExtraidos += 1;
    if (meta.cpfDuplicadoIgnorado) stats.cpfsDuplicadosIgnorados += 1;
    if (reg.observacoes) {
      stats.comObservacoes += 1;
      if (reg.observacoes.includes('Tel. secundário:')) {
        stats.telefonesSecundariosPreservadosEmObs += 1;
      }
    }
  }

  fs.mkdirSync(path.dirname(DESTINO_PATH), { recursive: true });
  fs.writeFileSync(DESTINO_PATH, JSON.stringify(extraidos, null, 2), 'utf8');

  console.log('================================================================');
  console.log('   EXTRAÇÃO DE CLIENTES CONCLUÍDA (SEM ALTERAR O BANCO DE DADOS)');
  console.log('================================================================');
  console.log(`Arquivo gerado: ${path.relative(path.join(__dirname, '..'), DESTINO_PATH)}`);
  console.log(`Total no JSON original:                 ${stats.totalOrigem}`);
  console.log(`Descartados ((excluido...) no nome):    ${stats.descartadosExcluidoNoNome}`);
  console.log(`Descartados ("ocupado"):                ${stats.descartadosOcupado}`);
  console.log(`Descartados (nome < 2 letras):          ${stats.descartadosNomeInvalido}`);
  console.log(`Descartados (cadastro de teste):        ${stats.descartadosTeste}`);
  console.log(`Removidos (duplicados idênt./evidentes):${stats.duplicadosRemovidos}`);
  console.log('----------------------------------------------------------------');
  console.log(`TOTAL EXTRAÍDO PARA IMPORTAÇÃO:         ${extraidos.length}`);
  console.log(`  - Status "ativo":                     ${stats.totalAtivos} (${stats.convertidosDeInativoParaAtivo} convertidos de inativo)`);
  console.log(`  - Status "inativo":                   ${stats.totalInativos}`);
  console.log(`  - Nomes corrigidos via nome_cadastro: ${stats.nomesCorrigidosDeCadastro}`);
  console.log(`  - Com telefone válido:                ${stats.comTelefone} (${stats.telefonesComDddPrefixado} receberam DDD ${DDD_PADRAO})`);
  console.log(`  - Sem telefone (telefone = ""):       ${stats.semTelefone}`);
  console.log(`  - Com data_nascimento (${ANO_SENTINELA_ANIVERSARIO}-MM-DD):   ${stats.comDataNascimento}`);
  console.log(`  - Com CPF extraído e único:           ${stats.cpfsExtraidos} (${stats.cpfsDuplicadosIgnorados} duplicados preservados como null)`);
  console.log(`  - Com observações:                    ${stats.comObservacoes} (${stats.telefonesSecundariosPreservadosEmObs} com tel. secundário)`);
  console.log('================================================================');
}

main();
