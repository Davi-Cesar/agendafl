# Controle de Versões e Releases — Agenda FL

> Documento de referência para consulta rápida da versão atual, histórico de mudanças por release e procedimento de geração/distribuição de novas versões.

---

## 1. Versão Atual

| Campo | Valor |
| :--- | :--- |
| **Versão atual (`package.json`)** | `1.2.6` |
| **Data do último build** | `2026-12-16` |
| **Instalador Windows (NSIS oneClick)** | `release/Agenda-FL-Setup-1.2.6.exe` (~76 MB) |
| **Manifesto OTA** | `release/latest.yml` (GitHub Releases: `Davi-Cesar/agendafl`) |
| **Banco de dados** | Supabase (`https://jwtvrbifxeaudizamunl.supabase.co`) |

---

## 2. Histórico de Versões (Changelog)

### `v1.2.6` — 2026-12-16 *(Retorno sem Cobrança R$ 0,00, Serviço no Card 44px, Ícone Natalino Redondo e Otimização de Performance)*
* **Retorno sem Cobrança (`R$ 0,00`) e Suporte a Serviços Gratuitos (`agenda` + `servicos` + `comandas`):**
  * Adicionada opção **Marcar como Retorno (não cobrado — R$ 0,00)** no `ModalNovoAgendamento` e na edição em `ModalDetalhesAgendamento`, além do atalho rápido **Agendar Retorno** nos detalhes de qualquer atendimento (inclusive dias anteriores e concluídos).
  * Persistência via tag estruturada `[RETORNO]` sem necessidade de migration no banco, preservada em atualizações de status, edições e finalizações de comanda.
  * Corrigido suporte completo a valor `R$ 0,00` na edição de serviços (`ModalNovoServico`), adição de item (`ModalAdicionarServico`), criação de comanda (`CriarComandaView`, finalizando sem exigir forma de pagamento quando total = `R$ 0,00`) e detalhes da comanda (`DetalhesComandaView`).
* **Serviço Exibido no Card da Agenda (`agenda`):**
  * Ajustada a altura do slot para `44px` em `GradeHorarios`, exibindo **Nome da cliente + selo Retorno + Comanda** na 1ª linha e **Serviço agendado** na 2ª linha, compatível com encaixes lado a lado.
* **Ícone Especial de Natal (Redondo):**
  * Atualizados `assets/icon.png`, `src/renderer/assets/icon.png`, `assets/icon.ico` e `SidebarBrand.tsx` (`56x56`, sem sombra) para o ícone redondo com gorro do Papai Noel; ícone principal preservado em `assets/icon-original.png` (e `scripts/generate-icons.js`) para restauração pós-Natal.
* **Otimização de Performance da Interface (`agenda` + `realtime`):**
  * Memoizados o mapa de disponibilidade de todos os slots e o layout de sobreposição por profissional em `GradeHorarios/controller.ts`, com `React.memo` em `GradeHorarios`.
  * Removidos ~160 SVGs repetidos nos slots de exceção, `transition-all` em massa nas colunas/cards, `animate-pulse` contínuo no cabeçalho e `backdrop-blur` nos overlays de modais.
  * Ajustada a revalidação ao focar janela em `realtime.store.ts` (cooldown de 15 s quando Realtime está conectado e recarga apenas da rota ativa).

---

### `v1.2.5` — 2026-12-15 *(Grade 07:00–20:00 Compacta, Histórico de Dias Anteriores, Encaixe no Mesmo Horário e Pagamento em até 3 Formas)*
* **Grade de Horários Compacta e Expandida das 07:00 às 20:00 (`agenda`):**
  * Estendida a grade até `20:00` (`GRADE_INICIO = '07:00'`, `GRADE_FIM = '20:30'`) e reduzida a altura das linhas de `66px` para `34px` (`GradeHorarios/controller.ts`).
  * Simplificados os cards de agendamento para exibir apenas **Nome da cliente** (fonte aumentada para `12px`/`13px`), badge clicável da **Comanda** (quando criada) e cor/borda do status (`GradeHorarios/index.tsx`).
  * Adaptado o layout da `AgendaView` e `app.tsx` para scroll contínuo na tela inteira em janela maximizada, mantendo cabeçalho dos profissionais fixo no topo (`sticky top-0`) e coluna de horários fixa à esquerda (`sticky left-0`).
* **Acesso a Dias Anteriores em Modo Somente Leitura (`agenda`):**
  * Liberada a navegação para datas anteriores no seletor de data e botão "Dia anterior" (`AgendaView`), exibindo selo **Histórico • Somente leitura**.
  * Mantido o bloqueio de criação/edição de agendamentos em datas passadas na grade, FAB `+`, modais, store e serviço.
* **Encaixe de Cliente no Mesmo Horário (`agenda` + `docs/permitir_encaixe_agendamento_migration.sql`):**
  * Adicionado botão **+ Encaixe** no `ModalDetalhesAgendamento`, aviso informativo de encaixe nos modais e distribuição automática lado a lado (`calcularLayoutSobreposicao`) na `GradeHorarios`.
  * Atualizada a validação de `agenda.service.ts` e criada a migration `docs/permitir_encaixe_agendamento_migration.sql` para liberar encaixes de clientes diferentes mantendo proteção contra duplicidade exata do mesmo cliente.
* **Pagamento em até 3 Formas Diferentes (`comandas` + `caixa`):**
  * Refatorada a seção de pagamento em `CriarComandaView` com seletor de **1 Forma**, **2 Formas** ou **3 Formas**, recálculo automático do restante, validação de fechamento e trava contra formas repetidas.
  * Melhorada a exibição de múltiplos métodos de pagamento em tags organizadas no `ResumoCaixa`.

---

### `v1.2.4` — 2026-12-08 *(Grade 07:00, Aniversário DD/MM, Desconto na Comanda e Correção de Pagamentos no Caixa)*
* **Grade de Horários a partir das 07:00 (`agenda`):**
  * Atualizado `GRADE_INICIO` em `GradeHorarios/controller.ts` e o padrão de `calcGeometry` em `shared/lib/utils.ts` de `08:00` para `07:00`, exibindo os slots `07:00` e `07:30` na grade da Agenda.
* **Aniversário apenas Dia e Mês (`clientes` + `comandas`):**
  * Substituído o `DatePicker` anual no `ModalNovoCliente` por entrada mascarada `DD/MM` com validação de calendário (incluindo `29/02`), persistida na coluna `DATE` com ano bissexto sentinela `2000` (preservando anos já existentes na edição).
  * Padronizada a exibição do aniversário em `CriarComandaView` com `formatarDataNascimentoBR` (`DD/MM`).
* **Desconto Geral na Comanda antes de Finalizar (`comandas`):**
  * Adicionado controle de **Desconto na Comanda** (`R$` ou `%`) no card *Resumo de Valores* de `CriarComandaView`, integrado a `calcularTotaisComanda`, sincronização automática de pagamento dividido e rateio proporcional na comissão líquida (Opção B).
* **Correção do Método de Pagamento no Caixa (`caixa` + `comandas` + `docs/fix_comanda_pagamentos_rls_e_schema.sql`):**
  * Removido o fallback silencioso de `caixa.service.ts` que atribuía `'DINHEIRO'` (e somava em `dinheiroTotal`) quando `comanda_pagamentos` retornava vazio; registros sem pagamento visível passam a ser sinalizados como `'NÃO INFORMADO'` com alerta no log, e comandas pagas com 2 formas passam a exibir ambos os métodos consolidados na mesma linha do Caixa (ex.: `PIX BRICIA (R$ 15,00) + DINHEIRO (R$ 10,00)`).
  * Reforçada a persistência em `comandas.service.ts` (validação obrigatória de forma de pagamento quando `valorTotal > 0` e lançamento explícito de erro em falhas no insert de `comanda_pagamentos`).
  * Criada a migration SQL idempotente `docs/fix_comanda_pagamentos_rls_e_schema.sql` garantindo coluna `detalhe_conta`, políticas RLS completas em `comanda_pagamentos`/`comanda_itens`/`comandas`/`caixas` e atualização da RPC `finalizar_comanda_atomica`.

---

### `v1.2.3` — 2026-12-07 *(Suporte Multi-PC em Tempo Real & Escala de 9.214+ Clientes)*
* **Fase 1 — Busca e Paginação para 9.214+ Clientes:**
  * Autocomplete de clientes no `ModalNovoAgendamento` (`agenda.service.ts` -> `buscarClientesPorTermo`) passando a pesquisar sob demanda direto no Supabase (sem o limite de `1.000` registros) e preservando o `clienteId` exato ao selecionar.
  * Paginação completa em `buscarAniversariantes` (`clientes.service.ts`) e `buscarComandas` (`comandas.service.ts`), além de coluna `DATA DE ANIVERSÁRIO` (`DD/MM`, com `"-"` quando sem data) e correção do fuso local (`getDataHojeLocal`) na aba Aniversariantes do Dia.
* **Fase 2 — Sincronização em Tempo Real (`docs/realtime_migration.sql`):**
  * Adicionado `src/renderer/shared/lib/realtime.store.ts` no bootstrap da aplicação (`app.tsx`), assinando eventos `postgres_changes` com debounce (`300ms`) e revalidação ao focar/reconectar a janela (`focus`, `visibilitychange`, `online`).
  * Adicionada recarga silenciosa (`{ silencioso: true }`) nos stores para atualizar a tela sem piscar spinners ou fechar modais de edição abertos.
* **Fase 3 — Travas de Concorrência (`docs/multi_pc_fase3_4_migration.sql`):**
  * Validação de sobreposição de horário no mesmo profissional/data na criação e edição de agendamentos (no serviço e na trigger `trg_prevent_agendamento_overlap`), exibindo aviso claro e recarregando a grade automaticamente.
  * Trava completa para comandas unificadas considerando todos os `agendamento_ids` selecionados (`comandas.service.ts` e `finalizar_comanda_atomica`) e recarga automática do `useCaixaStore` em falhas de concorrência ao abrir/fechar caixa.
* **Fase 4 — Preferências Compartilhadas (`docs/multi_pc_fase3_4_migration.sql`):**
  * Tabela `configuracoes_app` com Realtime para sincronizar cores/status personalizados (`statusCores.store.ts`) e ordem das colunas de profissionais (`ordemProfissionais.ts` / `agenda.store.ts`) entre os 2 computadores, mantendo fallback em `localStorage`.
* **Fase 5 — Segurança e OTA via GitHub Releases:**
  * Protegidos `docs/clientes_supabase_todos.json` e `docs/data/clientes_extraidos.json` no `.gitignore`.
  * Configurado `build.publish` para **GitHub Releases** (`Davi-Cesar/agendafl`), eliminando o limite de 50 MB do plano Free do Supabase Storage.

---

### `v1.2.2` — 2026-11-26 *(Build local em `release/Agenda-FL-Setup-1.2.2.exe`)*
* **Grade de Horários Responsiva (sem rolagem horizontal excessiva):**
  * Substituída a largura fixa (`240px`) das colunas de profissionais em `src/renderer/modules/agenda/components/GradeHorarios/` por colunas proporcionais (`flex-1 min-w-0`, largura mínima `56px` por coluna e `48px` na coluna de horários), exibindo todos os profissionais simultaneamente na largura da tela.
  * Ajustada a altura dos slots de 30 min (`76px` → `66px`) e compactada a tipografia, badges de status/exceção e botão de comanda nos cards para manter a leitura limpa mesmo com muitos profissionais visíveis.
  * Atualizado o cálculo de deslocamento horizontal (`gridContainerRef` / `activeColWidth`) na animação de movimentação de cards entre colunas.

---

### `v1.2.1` — 2026-11-21 *(Build local em `release/Agenda-FL-Setup-1.2.1.exe`)*
* **Modo Claro e Transição de Tema:**
  * Corrigido o contraste dos cards de agendamento na grade no Modo Claro (`src/renderer/modules/agenda/components/GradeHorarios/`), passando a usar base clara em marfim suave (`#fcfaf5`) com degradê pastel leve, texto escuro legível (`#1f1b13` / `#4a4233`) e cor escurecida automática no texto das tags de status.
  * Suavizada a paleta clara global (`#f5f2eb`, `#fcfaf5`, `#f7f4ec`, `#ebe5d7`) e adicionada transição animada (`theme-transitioning`) entre os modos Escuro e Claro (`src/renderer/shared/lib/theme.store.ts` e `src/renderer/shared/styles/global.css`).
* **Barra de Progressão Padronizada (`ModalProgressBar`):**
  * Criado o componente `src/renderer/shared/ui/ModalProgressBar/index.tsx` e aplicado no topo de todos os modais e fluxos de criação, edição, exclusão e salvamento nos módulos **Agenda**, **Clientes**, **Profissionais**, **Serviços**, **Caixa** e **Comandas**.
* **Tamanho Padrão de Cards Curtos na Grade:**
  * Ajustada a altura mínima dos cards curtos (ex.: 10/15 min) em `GradeHorarios/index.tsx` para manter a altura padrão completa (`71px`, igual ao card de 30 min) sempre que houver espaço livre abaixo, compactando apenas quando houver outro agendamento encaixado logo em seguida no mesmo bloco.

---

### `v1.2.0` — 2026-11-19 *(Commit `3d7870d` em `origin/main`)*
* **Grade de Agendamentos & Visual:**
  * Espaçamento ampliado na grade (`76px` por slot de 30 min e `240px` por coluna de profissional), fundo opaco nos cards e efeito suave de *scale* no hover.
  * Suporte a horários de 5 em 5 minutos (`step="300"`) e sugestão automática de encaixe logo após agendamentos curtos.
  * Removida a especialidade/categoria do `<select>` de profissional no modal de agendamento, exibindo apenas nome e sobrenome.
* **Observações na Comanda:**
  * Observações preenchidas no agendamento passaram a ser exibidas no modal de detalhes (`ModalDetalhesAgendamento`), transportadas automaticamente para a tela de criação da comanda (`CriarComandaView`) como campo editável e exibidas em `DetalhesComandaView`.
* **Unificação de Comanda por Cliente no Dia (estilo Beleza Soft):**
  * Ao abrir a comanda de um agendamento, todos os agendamentos em aberto da mesma cliente naquela data (mesmo em profissionais diferentes) são agrupados e somados automaticamente em uma única comanda, mantendo o cálculo de comissão individual por item.
  * Baixa conjunta de todos os agendamentos vinculados ao finalizar a comanda, com proteção contra criação de clientes duplicados e trava contra finalização duplicada.
* **Alteração de Agendamento com Animação:**
  * Adicionado modo **Alterar** em `ModalDetalhesAgendamento` (para agendamentos com comanda ainda não finalizada), permitindo trocar profissional, serviço, horário e observações.
  * Adicionada animação de deslocamento (`agendaCardGlide` / `agendaDestPulse`) movendo visualmente o card até a coluna e célula do novo profissional.
* **Filtro de Serviços por Profissional:**
  * Criação e alteração de agendamentos passam a listar exclusivamente os serviços vinculados ao profissional selecionado na tabela `profissionais_servicos`.

---

### `v1.1.0` — 2026-10-29 *(Base pós-commit `a88e99e`)*
* Histórico de serviços no perfil do cliente e relatório de atendimentos (`a88e99e`).
* Customização de cores e status da agenda (`ModalCoresStatus`), reordenação de colunas de profissionais por arraste (`ordemProfissionais.ts`), seletor de tema Claro/Escuro, `NumberInput` customizado, ajustes em `DatePicker`, ícones do app e auto-updater (`electron-updater`).

---

### `v1.0.0` — 2026-10-11 / 2026-10-12 *(Commits `d4e9610` a `7ea253a`)*
* Primeira versão empacotada do **Agenda FL** (`FL-Agenda-Setup-1.0.0.exe` / `Agenda-FL-Setup-1.0.0.exe`).
* Módulos base: **Agenda**, **Comandas** (com cupom de aniversário e formas de pagamento), **Caixa**, **Clientes**, **Profissionais** e **Serviços**.
* Carga inicial de serviços e profissionais legados (`50b268c`) e barra de título customizada (`ee81b71`).

---

## 3. Como Gerar e Lançar uma Nova Versão

### 3.1 Checklist antes de gerar o executável
1. Atualizar `"version"` em `package.json` seguindo SemVer (`MAJOR.MINOR.PATCH` — ex.: `1.2.1` → `1.2.2`).
   > **Importante:** O `electron-updater` só reconhece uma atualização online se a nova versão for estritamente maior que a instalada na máquina da cliente.
2. Registrar as mudanças da versão neste arquivo (`docs/versoes.md`).
3. Validar compilação e tipos TypeScript com:
   ```powershell
   npm run build
   ```
4. Gerar o instalador Windows na pasta `release/`:
   ```powershell
   npm run dist
   ```
   Serão gerados `release/Agenda-FL-Setup-<versao>.exe`, `.blockmap` e `release/latest.yml`.
5. Salvar e enviar o código-fonte para o Git:
   ```powershell
   git add -A
   git commit -m "chore(release): publica versao <versao>"
   git push origin main
   ```

### 3.2 Distribuição no computador da cliente
* **Instalação / atualização direta (manual):** Enviar `release/Agenda-FL-Setup-<versao>.exe` para a máquina da cliente, fechar o Agenda FL e executar o instalador (`oneClick: true` substitui a versão anterior preservando todos os dados do Supabase e preferências locais).
* **Publicação OTA (atualização automática dentro do app):**
  * Requer `SUPABASE_SERVICE_ROLE_KEY` definida no `.env` local (nunca commitar `.env`).
  * Executar `npm run publish:update` (ou `npm run release` para empacotar e publicar em seguida).
  * **Observação sobre tamanho:** O instalador `.exe` tem ~76 MB. No plano Free do Supabase Storage o limite padrão por arquivo é de 50 MB (erro `413` documentado em `scripts/publish-update.js`); para publicar OTA acima de 50 MB é necessário limite maior no Storage (plano Pro) ou migrar `build.publish` em `package.json` para GitHub Releases.

---

## 4. Próximas Melhorias Mapeadas (Backlog)
* **Uso compartilhado simultâneo (Computador + Notebook — Tópico 4):**
  * Assinatura de eventos **Supabase Realtime** (`agendamentos`, `comandas`, `caixas`) nos stores seguindo o fluxo unidirecional da arquitetura.
  * Sincronização compartilhada no banco de preferências hoje salvas em `localStorage` (status/cores personalizadas e ordem das colunas).
  * Validação de conflito de horário no mesmo profissional e trava completa de concorrência para comandas unificadas abertas simultaneamente em dois aparelhos.
