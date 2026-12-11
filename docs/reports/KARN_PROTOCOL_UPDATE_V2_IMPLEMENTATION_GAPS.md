# Karn Protocol Update v2.0 — Gaps de Implementacao

**Data da analise:** 2026-04-01  
**Documento base:** `docs/karn-protocol-update-v2.md`  
**Conclusao:** a atualizacao v2 esta **parcialmente implementada**. O nucleo on-chain do Valocracy avancou bastante, mas ainda existem lacunas importantes de onboarding, enforcement, SDK, deploy, documentacao e backend.

## Resumo executivo

O contrato `Valocracy` ja contem a maior parte das mudancas arquiteturais centrais da v2:

- `Valor` com `secondary_rarity` e `track_id`
- `UserStats` com `credential_*`, `activity_*`, `primary_*`
- `guardian_mint` com derivacao automatica de rarity por dominio
- `credit_activity` com cap de 30 dias e circuit breaker
- `update_primary`
- novo calculo de Mana com componente de atividade
- testes unitarios cobrindo os principais fluxos v2

Mesmo assim, **nem tudo esta implementado** no repositorio atual. Os principais gaps sao:

1. o onboarding ainda nao grava `primary_track_id` / `primary_valor_id`
2. a restricao `guardian != account` descrita no documento nao existe no contrato
3. os bindings gerados do SDK continuam em v1
4. scripts de deploy/inicializacao e docs de referencia continuam no modelo antigo
5. o pacote `contracts/tests` esta fora do workspace e usa APIs antigas
6. toda a parte backend descrita na v2 nao existe neste repositorio

## O que ja esta implementado

### 1. Mudancas on-chain no Valocracy

As mudancas abaixo estao presentes no contrato:

- `initialize`, `set_valor`, `guardian_mint` e `self_register` em [`contracts/valocracy/src/lib.rs`](../../contracts/valocracy/src/lib.rs)
- `credit_activity`, `update_primary`, `set_guardian_tracks`, `set_credit_authority`, `pause_credit` e `resume_credit` em [`contracts/valocracy/src/lib.rs`](../../contracts/valocracy/src/lib.rs)
- queries para `secondary_rarity`, `track_id`, `activity_level`, `activity_expiry`, `primary_track_id` e `primary_valor_id` em [`contracts/valocracy/src/lib.rs`](../../contracts/valocracy/src/lib.rs)
- tipos `UserStats`, `Valor` e `CreditWindow` em [`contracts/valocracy/src/types.rs`](../../contracts/valocracy/src/types.rs)
- storage para Guardian tracks, credit authorities, janela de creditos e circuit breaker em [`contracts/valocracy/src/storage.rs`](../../contracts/valocracy/src/storage.rs)

### 2. Formula de Mana v2

O calculo atual ja soma:

- floor de membro
- bonus de credenciais com decay de 180 dias
- bonus de atividade com decay de 90 dias

Implementado em [`contracts/valocracy/src/lib.rs`](../../contracts/valocracy/src/lib.rs) e espelhado em [`sdk/src/utils/decay.ts`](../../sdk/src/utils/decay.ts).

### 3. Cobertura de testes do contrato

O workspace Rust principal passou na verificacao local:

- `cargo test --workspace` em `contracts/` -> OK
- `cargo test -p valocracy --lib` -> OK

Os testes do Valocracy cobrem os fluxos v2 mais importantes:

- mint por track correto/incorreto
- rarity primaria vs secundaria
- `credit_activity`
- cap de 30 dias
- circuit breaker
- `update_primary`
- Mana com atividade

## O que ainda precisa ser implementado

### P0. Fluxo de onboarding para identidade profissional

O documento v2 diz que, quando a participante entra no ecossistema, sua area principal ja deve ser registrada on-chain como `primary_track_id` e `primary_valor_id` (`docs/karn-protocol-update-v2.md`, secao 4.1).

Hoje isso **nao acontece**:

- `self_register` apenas valida assinatura e faz mint do badge de membro
- os campos `primary_track_id` e `primary_valor_id` continuam `None`
- a unica forma de preencher esses campos e chamando `update_primary` depois, via Governor

Evidencia:

- `self_register` em `contracts/valocracy/src/lib.rs:320-347`
- inicializacao de `UserStats` sem primario em `contracts/valocracy/src/lib.rs:236-245`
- `update_primary` separado em `contracts/valocracy/src/lib.rs:501-525`

**O que falta implementar:**

- definir o fluxo oficial de onboarding para setar o dominio principal inicial
- decidir se isso entra em `self_register`, em uma nova funcao dedicada, ou em um fluxo backend + governanca inicial
- adicionar testes cobrindo esse caminho

### P0. Bloqueio de self-mint por Guardian

O documento v2 afirma explicitamente que Guardian nao pode mintar badge para si mesma.

Hoje o contrato **nao rejeita** `guardian == account`. Ele apenas exige auth de ambas as partes.

Evidencia:

- regra descrita em `docs/karn-protocol-update-v2.md:916`
- implementacao atual em `contracts/valocracy/src/lib.rs:354-377`

**O que falta implementar:**

- adicionar `if guardian == account { ... }` em `guardian_mint`
- introduzir erro especifico ou reutilizar um erro existente
- adicionar teste para o caso de self-mint

### P0. Bindings gerados do SDK ainda estao em v1

O wrapper `sdk/src/clients/ValocracyClient.ts` ja tenta expor a API v2, mas o client gerado ainda descreve o contrato antigo.

Problemas observados:

- `Valor` gerado ainda tem apenas `rarity` e `metadata`
- `UserStats` gerado ainda usa `level` e `expiry`
- `set_valor` gerado ainda aceita so `valor_id`, `rarity` e `metadata`
- o arquivo gerado nao expoe os metodos novos da v2
- o wrapper depende de casts com `as any`, o que indica drift entre wrapper e bindings reais

Evidencia:

- wrapper v2 em `sdk/src/clients/ValocracyClient.ts:6-243`
- observacao manual sobre necessidade de regenerar bindings em `sdk/src/clients/ValocracyClient.ts:9-14`
- bindings antigos em `sdk/src/generated/valocracy/src/index.ts:37-140`
- `set_valor` antigo em `sdk/src/generated/valocracy/src/index.ts:427-469`

**O que falta implementar:**

- regenerar `sdk/src/generated/valocracy` a partir do WASM atual
- remover o uso de `as any` do wrapper
- validar build do SDK com os bindings regenerados

### P0. Migracao/configuracao real da taxonomia v2

O contrato suporta `track_id` e `secondary_rarity`, mas o repositorio ainda nao entrega um fluxo completo para aplicar a taxonomia v2 em ambiente real.

Hoje:

- `initialize` cria badges genesis com `track_id = 0` e `secondary_rarity = 0`
- o proprio comentario do contrato diz que a taxonomia deve ser configurada depois, via governanca
- nao existe no repositorio um pacote de propostas, manifest, seed script ou runbook v2 para:
  - cadastrar badges 20-59 com `track_id` e `secondary_rarity`
  - registrar Guardians por dominio
  - registrar credit authorities
  - popular `primary_track_id` / `primary_valor_id` das participantes ja existentes

Evidencia:

- comportamento de `initialize` em `contracts/valocracy/src/lib.rs:212-225`
- script antigo de inicializacao em `scripts/initialize-contracts.sh:95-189`

**O que falta implementar:**

- um plano/migracao de governanca para a taxonomia v2
- scripts ou manifests reprodutiveis para inicializar badges e autoridades v2
- runbook para migrar usuarios existentes

### P1. Scripts de deploy e inicializacao estao no modelo antigo

O script `scripts/initialize-contracts.sh` ainda assume a API antiga do Valocracy e ainda carrega semantica de Founder permanente.

Problemas observados:

- usa parametros antigos como `--founder` e `--founder_valor_id`
- nao contempla `secondary_rarity`, `track_id`, Guardian tracks nem credit authorities
- tenta validar `founder` e Mana de Founder, conceitos que nao batem com a proposta v2
- contem erro de sintaxe em `ASSET_TOKEN` com aspas sobrando

Evidencia:

- `scripts/initialize-contracts.sh:64-67`
- `scripts/initialize-contracts.sh:101-114`
- `scripts/initialize-contracts.sh:169-189`

**O que falta implementar:**

- reescrever o script de inicializacao para o contrato atual
- separar claramente bootstrap do contrato, configuracao da taxonomia e configuracao operacional
- atualizar ou substituir os guias de deploy relacionados

### P1. Documentacao de contrato esta desatualizada e com conflito de merge

`docs/contracts/CONTRACT_REFERENCE.md` ainda documenta a API antiga.

Problemas observados:

- `initialize` documentado com assinatura antiga
- access control de `mint` ainda reflete o modelo antigo
- referencias a Founder permanente
- conflito de merge visivel no arquivo

Evidencia:

- assinatura antiga em `docs/contracts/CONTRACT_REFERENCE.md:90-156`
- conflito de merge em `docs/contracts/CONTRACT_REFERENCE.md:134-143`
- matrix antiga de mint em `docs/contracts/CONTRACT_REFERENCE.md:187-196`

**O que falta implementar:**

- atualizar toda a referencia do Valocracy para v2
- revisar exemplos, erros e eventos
- remover conflito de merge

### P1. SDK README e hooks React nao acompanham a v2

Problemas observados:

- o README importa `calculateManaAtTimestamp`, mas a utilidade exportada e `calculateMana`
- o exemplo de `useValocracy` assume `getLevel` / `getMana`, mas o hook atual retorna valores (`level`, `mana`) e `refetch`
- o hook React nao expoe ainda `activityLevel`, `primaryTrackId` ou `primaryValorId`

Evidencia:

- imports/exemplos antigos em `sdk/README.md:36-45`, `sdk/README.md:126-167`
- implementacao real do hook em `sdk/src/react/hooks/useValocracy.ts:4-65`
- utilidade real em `sdk/src/utils/decay.ts:25-56`

**O que falta implementar:**

- alinhar README com a API real
- decidir se o hook React deve expor os dados novos da v2
- adicionar exemplos usando `activity_level` e identidade profissional

### P1. Suite `contracts/tests` esta quebrada e antiga

Existe um pacote separado em `contracts/tests`, mas ele nao participa do workspace e ainda usa interfaces antigas.

Problemas observados:

- `contracts/Cargo.toml` nao inclui `tests` no workspace
- `contracts/tests/Cargo.toml` depende de `workspace = true`, mas esta fora do workspace
- `contracts/tests/integration_tests.rs` chama assinaturas antigas de `initialize`, `self_register` e `mint`
- o README dessa suite ensina comandos que hoje nao funcionam como documentado

Evidencia:

- workspace sem `tests` em `contracts/Cargo.toml:1-7`
- crate separada em `contracts/tests/Cargo.toml:1-32`
- README antigo em `contracts/tests/README.md:24-63`
- codigo de teste antigo em `contracts/tests/integration_tests.rs:78-123`
- execucao local falhou com erro de workspace ao rodar `cargo test --manifest-path contracts/tests/Cargo.toml --tests`

**O que falta implementar:**

- decidir se essa suite sera mantida ou arquivada
- se for mantida, incluir no workspace ou isolá-la corretamente
- portar os testes para a API atual

### P2. Backend/application layer descrita na v2 nao existe neste repositorio

O proprio documento v2 move varias responsabilidades para backend. Elas **nao estao implementadas neste repositorio**, porque o repositorio atual nao contem essa camada.

Itens ausentes:

- catalogo de atividades com `peso`, `frequencia_max`, `validacao` e `checkpoints`
- fluxo de validacao em duas etapas para `guardian_mint`
- agregacao/batching de `credit_activity`
- monitoramento de abuso por autoridade
- rotacao operacional de chaves
- workflow de criacao/conclusao de atividades
- mapeamento modulo -> badge e regras de pre-requisito

Base no documento:

- separacao protocolo vs backend em `docs/karn-protocol-update-v2.md`, secao 9
- politica de Credential Level em secao 11
- politica de Activity Level em secao 12
- fluxo operacional de `credit_activity` em secao 13.4-13.5

**O que falta implementar:**

- criar o backend ou um repositorio complementar que execute essas responsabilidades
- definir contratos de integracao entre backend, Guardians, Mentoras e Governor

## Inconsistencias do proprio documento v2

Estas decisoes precisam ser fechadas antes de considerar a v2 completamente concluida:

### 1. Founder permanente vs Fundadora decadente

O documento se contradiz:

- secao 3.2 mantem `ID 1 -> Founder (genesis, permanente)` em `docs/karn-protocol-update-v2.md:83-90`
- secao 14.2 diz que `Fundadora` e `Co-fundadora` sao badges `10` e `11`, com decay normal em `docs/karn-protocol-update-v2.md:809-822`

O codigo ainda preserva vestigios do modelo antigo:

- `permanent_level` continua existindo
- `calculate_mana` ainda contem fallback para `permanent_level`
- docs e scripts antigos ainda falam em Founder permanente

**Decisao pendente:** a v2 elimina de vez o conceito de Founder permanente ou ele continua existindo como excecao historica?

### 2. Quem autoriza `credit_activity`

O documento tambem muda de direcao ao longo do texto:

- secao 8.5 fala em "Guardians autorizados (ou backend assinado)"
- secao 13 define o modelo final com `CreditAuthority(Address) -> Vec<u64>` para Mentoras/autoras de credito

O contrato atual segue a secao 13, nao a 8.5.

**Decisao pendente:** consolidar a documentacao para refletir um unico modelo de autorizacao.

## Validacao executada nesta analise

Executado localmente:

- `cargo test -p valocracy --lib` -> OK
- `cargo test --workspace` em `contracts/` -> OK
- `cargo test --manifest-path contracts/tests/Cargo.toml --tests` -> FALHA por configuracao de workspace

Nao executado:

- testes do SDK em Node/Jest, porque `npm` nao esta disponivel neste ambiente

## Ordem sugerida de implementacao

1. Fechar as ambiguidades de produto/documento (Founder e modelo de `credit_activity`)
2. Completar o contrato onde ainda ha gap real: onboarding primario e bloqueio de self-mint
3. Regenerar bindings do SDK e alinhar wrapper/hook/README
4. Atualizar scripts de deploy, runbooks e referencia de contrato
5. Corrigir ou remover `contracts/tests`
6. Implementar a camada backend prevista na v2
