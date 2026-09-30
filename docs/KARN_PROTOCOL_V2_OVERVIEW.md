# Karn Protocol v2 — Novas Features para Users e Devs

**Última atualização:** 2026-04-01  
**Público:** users, devs, operadores e contribuidores do ecossistema  
**Status:** visão geral da v2; parte do core on-chain já está implementada, enquanto onboarding, SDK, docs operacionais e backend ainda têm lacunas

---

## O que muda na v2

A v2 do Karn Protocol expande o protocolo de uma lógica centrada apenas em trilhas técnicas para um modelo de reputação mais amplo, multidisciplinar e orientado por contribuição contínua.

Na prática, isso significa cinco mudanças principais:

1. o protocolo passa a suportar múltiplos domínios profissionais com regras próprias de reputação
2. a identidade profissional principal da participante passa a existir on-chain
3. reputação por atividade recorrente entra no modelo, além das badges formais
4. o cálculo de Mana passa a combinar credenciais e atividade recente
5. Guardians e autoridades operacionais passam a ter escopo por domínio

Mesmo com essas mudanças, a premissa central continua a mesma: **poder vem de contribuição verificável, não de capital**.

---

## Para users

### 1. O protocolo agora reconhece mais de um tipo de contribuição

Antes, a reputação do protocolo era fortemente associada a trilhas técnicas. Na v2, o modelo passa a representar diferentes áreas do ecossistema:

- Tech
- Design
- Marketing
- Legal
- Finance

Isso permite que contribuições relevantes fora da engenharia também façam parte do currículo on-chain e do poder de voto da participante.

### 2. Cada participante passa a ter uma identidade profissional principal

A v2 introduz os campos `primary_track_id` e `primary_valor_id` no perfil on-chain da usuária.

Esses campos servem para duas coisas:

- registrar a área principal da participante como parte verificável do seu histórico
- definir automaticamente quando uma badge deve usar `rarity` completa ou `secondary_rarity`

Em termos práticos, isso diferencia especialização principal de conhecimento cross-domain sem depender de julgamento manual no momento do mint.

### 3. Atividade recorrente passa a contar como reputação

Na v1, a reputação vinha principalmente de badges formais. Na v2, entra uma segunda dimensão: **Activity Level**.

Essa camada foi desenhada para capturar contribuições recorrentes que não precisam virar uma badge individual, como:

- participação em sprints, labs e hackathons
- entregas em pods
- mentoria
- participação em governança
- contribuições contínuas para a comunidade

O objetivo é refletir não apenas "o que você conquistou", mas também "o que você está fazendo agora".

### 4. O Mana fica mais sensível à presença atual no ecossistema

Na v2, o Mana continua tendo um piso de membro, mas passa a somar dois componentes:

- `Credential Bonus`: reputação formal vinda de badges e especializações
- `Activity Bonus`: reputação recente vinda de participação recorrente

O componente de atividade tem decay mais curto, então presença atual passa a influenciar mais rapidamente o poder de voto. Isso favorece membros ativos sem abandonar o reconhecimento de credenciais já conquistadas.

### 5. Cada domínio pode ter Guardians especializados

Guardians deixam de ser uma autoridade genérica e passam a operar por domínio. Isso significa, por exemplo, que uma Guardian de Design pode ser autorizada para badges de Design, sem automaticamente ganhar permissão para emitir badges de Tech ou Legal.

Para users, isso torna o processo de reconhecimento mais coerente com a área de atuação de cada participante e reduz o risco de emissão fora de contexto.

---

## Para devs

### Mudanças principais no modelo de dados

O core da v2 está concentrado no contrato `Valocracy`.

`Valor` agora suporta:

- `rarity`
- `secondary_rarity`
- `metadata`
- `track_id`

`UserStats` agora suporta:

- `credential_level`
- `permanent_level`
- `credential_expiry`
- `verified`
- `primary_track_id`
- `primary_valor_id`
- `activity_level`
- `activity_expiry`

Essa mudança separa explicitamente reputação por credencial de reputação por atividade, além de introduzir identidade profissional e regras de peso por domínio.

### Mudanças principais na lógica on-chain

O contrato já contém a base da lógica v2 para:

- derivar automaticamente `rarity` ou `secondary_rarity` em `guardian_mint`, conforme o `track_id` principal da participante
- creditar atividade recorrente via `credit_activity`
- aplicar cap de 30 dias para activity credits
- pausar e retomar créditos com circuit breaker
- registrar Guardians por domínio
- registrar credit authorities por domínio
- atualizar identidade principal via `update_primary`
- calcular Mana com componente de credencial e componente de atividade

Também já existem queries v2 para ler dados como:

- `activity_level`
- `activity_expiry`
- `primary_track_id`
- `primary_valor_id`
- tracks autorizados de Guardians
- tracks autorizados de credit authorities

### O que muda para SDK e integração

Do ponto de vista de integração, a v2 exige alinhamento entre contrato, bindings gerados, wrapper TypeScript e backend operacional.

Os pontos mais importantes são:

- `set_valor` agora precisa considerar `secondary_rarity` e `track_id`
- clientes precisam lidar com `UserStats` expandido, e não apenas `level` e `expiry`
- o cálculo local de Mana precisa somar reputação formal e reputação de atividade
- o backend continua responsável por definir o significado das atividades e seus pesos
- o contrato fica responsável por enforcement, escopo de autoridade, decay e limites operacionais

Em outras palavras: a regra de negócio fina continua fora do contrato, mas a integridade do modelo fica ancorada on-chain.

### O que não mudou

Os princípios estruturais do protocolo permanecem:

- governança continua sendo baseada em Mana, não em saldo de token
- Treasury continua controlado por governança
- Governor continua sendo a camada que formaliza propostas, votação e execução

A maior mudança da v2 está na qualidade e na granularidade da camada de reputação.

---

## Status atual no repositório

### Já implementado no core

- campos v2 em `Valor` e `UserStats`
- taxonomia por `track_id` e suporte a `secondary_rarity`
- distinção entre reputação de credencial e reputação de atividade
- `credit_activity` com cap de 30 dias
- circuit breaker para atividade
- Guardian scoping por domínio
- credit authority scoping por domínio
- `update_primary`
- fórmula de Mana com piso de membro, decay de credenciais e decay de atividade

### Parcial ou ainda pendente

- onboarding ainda não grava a identidade principal no fluxo normal de `self_register`
- a restrição explícita contra self-mint por Guardian ainda não está aplicada
- os bindings gerados do SDK ainda refletem o contrato antigo em vários pontos
- scripts de deploy e inicialização ainda não foram totalmente alinhados à taxonomia v2
- parte da documentação de referência ainda descreve a API anterior
- a camada de backend e operação descrita para a v2 não existe neste repositório

### Como ler esse status

Este overview descreve a **direção oficial da v2** e o que já está materializado no repositório hoje. Onde ainda houver diferença entre visão de produto e estado de implementação, o documento técnico e o gap analysis devem ser tratados como fonte de verdade operacional.

---

## Leitura complementar

- [Atualização arquitetural v2](karn-protocol-update-v2.md)
- [Remaining work da v2](V2_REMAINING_WORK.md)
- [Gap analysis de implementação](reports/KARN_PROTOCOL_UPDATE_V2_IMPLEMENTATION_GAPS.md)

---

## Resumo em uma frase

A v2 do Karn Protocol transforma reputação em um sistema multidimensional: mais domínios, identidade profissional verificável, atividade recorrente como sinal on-chain e Mana mais alinhado com contribuição presente.
