# Karn Protocol — Atualização Arquitetural v2.0

**Data:** 2026-03-30
**Status:** Proposta — Em revisão
**Autora:** Thais (Fundadora, Instituto Karn)
**Escopo:** Expansão do ecossistema para domínios múltiplos e redesign do sistema de reputação

---

## Sumário

1. [Contexto e motivação](#1-contexto-e-motivação)
2. [Visão geral das mudanças](#2-visão-geral-das-mudanças)
3. [Expansão de domínios — Badge Taxonomy v2](#3-expansão-de-domínios--badge-taxonomy-v2)
4. [Badge Principal e Identidade Profissional](#4-badge-principal-e-identidade-profissional)
5. [Sistema de Activity Level](#5-sistema-de-activity-level)
6. [Novo cálculo de Mana](#6-novo-cálculo-de-mana)
7. [Guardians por domínio](#7-guardians-por-domínio)
8. [Mudanças nos contratos](#8-mudanças-nos-contratos)
9. [Separação de responsabilidades: protocolo vs. backend](#9-separação-de-responsabilidades-protocolo-vs-backend)
10. [Resumo das decisões de design](#10-resumo-das-decisões-de-design)
11. [Política do Credential Level](#11-política-do-credential-level)
12. [Política do Activity Level](#12-política-do-activity-level)
13. [Mecanismo de autorização do credit_activity](#13-mecanismo-de-autorização-do-credit_activity)
14. [Arquitetura de papéis do ecossistema](#14-arquitetura-de-papéis-do-ecossistema)

---

## 1. Contexto e motivação

O Instituto Karn foi originalmente concebido como uma comunidade de desenvolvedoras Web3. O protocolo foi desenhado com esse perfil em mente: trilhas técnicas de aprendizado, badges de habilidade em Rust e Solidity, e verificação baseada em evidências de desenvolvimento de software.

A evolução estratégica do Instituto para um **ecossistema multidisciplinar** — abrangendo profissionais de marketing, design, direito, finanças e tecnologia — exige que o protocolo seja capaz de representar, com fidelidade e equidade, jornadas de contribuição fundamentalmente diferentes. Uma advogada especialista em Web3 e uma desenvolvedora Soroban contribuem de formas distintas, mas ambas são igualmente essenciais para o ecossistema.

Adicionalmente, a jornada de uma participante vai muito além do estudo. Ela envolve mentoria, participação em hackathons, entrega de projetos em Pods, contribuição com a governança do Instituto e do protocolo, participação em Labs e atividades comunitárias. O modelo atual de reputação, baseado exclusivamente no mint de badges, não captura adequadamente a dimensão de presença ativa e contribuição contínua.

Estas atualizações mantêm o compromisso central do protocolo — **reputação baseada em contribuição verificável, não em capital** — enquanto expandem sua expressividade para acomodar um ecossistema multidisciplinar e participativo.

---

## 2. Visão geral das mudanças

As atualizações se organizam em quatro eixos principais:

**Eixo 1 — Taxonomia de domínios:** Expansão do espaço de IDs de badges (range 20–59) para cobrir múltiplos domínios profissionais, cada um com suas próprias trilhas de especialização.

**Eixo 2 — Identidade profissional:** Introdução de um campo `primary_track_id` no perfil on-chain do usuário, tornando a badge principal uma parte verificável e permanente do currículo — mutável apenas via proposta de governança.

**Eixo 3 — Activity Level:** Criação de uma segunda dimensão de reputação, independente das badges, que captura contribuições recorrentes e participação ativa no ecossistema. Esta dimensão tem decay mais rápido, refletindo a natureza de presença contínua.

**Eixo 4 — Guardians especializados:** Introdução de autoridade de mintagem escopo por domínio, de modo que um Guardian de Design só possa emitir badges de Design, e assim por diante.

Todas as mudanças foram projetadas para manter o protocolo lean: a lógica de negócio sobre o que cada atividade representa e quanto vale fica no backend, não nos contratos.

---

## 3. Expansão de domínios — Badge Taxonomy v2

### 3.1 Estrutura de track_ids

Cada domínio recebe um identificador numérico (`track_id`) que é registrado on-chain em cada badge durante sua criação via proposta de governança. Este campo é imutável após a criação da badge.

| track_id | Domínio | Descrição |
|----------|---------|-----------|
| 1 | Tech | Desenvolvimento, smart contracts, infraestrutura |
| 2 | Design | UX/UI, identidade visual, motion, ilustração |
| 3 | Marketing | Growth, conteúdo, social media, community |
| 4 | Legal | Web3 law, propriedade intelectual, compliance, regulatório |
| 5 | Finance | DeFi, tokenomics, contabilidade, modelagem financeira |

### 3.2 Mapeamento de IDs de badges por domínio

O range de Track Badges (IDs 20–59), anteriormente subutilizado, é reorganizado para acomodar todos os domínios:

```
IDs 20–29  →  Tech
IDs 30–39  →  Design
IDs 40–49  →  Marketing
IDs 50–54  →  Legal
IDs 55–59  →  Finance
```

Os demais ranges permanecem inalterados:

```
ID 0       →  Member (onboarding automático)
ID 1       →  Founder (genesis, permanente)
IDs 10–19  →  Leadership (papéis formais, Governor-only)
IDs 60–69  →  Community (contribuições sociais)
IDs 70–79  →  Governance (papéis institucionais)
```

### 3.3 Exemplos de badges por domínio

**Tech (IDs 20–29)**

| ID | Badge | Rarity | Secondary Rarity |
|----|-------|--------|-----------------|
| 20 | Rust Developer | 25 | 8 |
| 21 | Soroban Smart Contracts | 30 | 10 |
| 22 | Frontend Web3 | 20 | 7 |
| 23 | Backend & APIs | 20 | 7 |
| 24 | DeFi Development | 25 | 8 |

**Design (IDs 30–39)**

| ID | Badge | Rarity | Secondary Rarity |
|----|-------|--------|-----------------|
| 30 | UX/UI Design | 22 | 7 |
| 31 | Brand Identity | 20 | 7 |
| 32 | Web3 Product Design | 25 | 8 |

**Marketing (IDs 40–49)**

| ID | Badge | Rarity | Secondary Rarity |
|----|-------|--------|-----------------|
| 40 | Growth Marketing | 20 | 7 |
| 41 | Content Strategy | 18 | 6 |
| 42 | Community Building | 20 | 7 |

**Legal (IDs 50–54)**

| ID | Badge | Rarity | Secondary Rarity |
|----|-------|--------|-----------------|
| 50 | Web3 Legal Foundations | 22 | 7 |
| 51 | Smart Contract Law | 28 | 9 |
| 52 | Compliance & Regulatório | 25 | 8 |

**Finance (IDs 55–59)**

| ID | Badge | Rarity | Secondary Rarity |
|----|-------|--------|-----------------|
| 55 | DeFi Finance | 22 | 7 |
| 56 | Tokenomics | 25 | 8 |
| 57 | Financial Modeling Web3 | 22 | 7 |

> **Nota:** Todos os valores de rarity são sugestões iniciais. A definição formal de cada badge ocorre via proposta de governança, que especifica `rarity`, `secondary_rarity`, `track_id` e `metadata`.

---

## 4. Badge Principal e Identidade Profissional

### 4.1 Conceito

Quando uma participante entra no ecossistema, ela declara sua área de atuação principal. Essa escolha é formalizada on-chain como `primary_track_id` no seu perfil (`UserStats`). A badge específica recebida no onboarding é registrada como `primary_valor_id`.

Esse registro serve dois propósitos distintos. O primeiro é funcional: o contrato usa o `primary_track_id` para calcular automaticamente o peso correto de cada badge mintada — rarity completa para badges do domínio primário, `secondary_rarity` para badges de domínios cruzados. O segundo é identitário: o `primary_valor_id` é parte do currículo on-chain verificável por qualquer contrato ou aplicação externa.

### 4.2 Rarity completa vs. secondary rarity

Badges do domínio primário da participante utilizam a `rarity` completa, definida no momento de criação da badge via governança. Badges de domínios cruzados utilizam `secondary_rarity`, um valor menor também definido na mesma proposta.

A distinção reflete uma premissa pedagógica: uma advogada que conclui o módulo de DeFi Development adquire conhecimento relevante, mas não o mesmo nível de proficiência que uma desenvolvedora cujo track principal é Tech. O protocolo registra essa diferença de forma transparente e automática, sem depender de julgamento do Guardian no momento do mint.

**Exemplo:**

```
Advogada (primary_track_id = 4, Legal):

  → Conclui "Smart Contract Law" (track_id = 4)
     Mesmos domínios → rarity completa: level += 28

  → Conclui "DeFi Development" (track_id = 1)
     Domínios diferentes → secondary_rarity: level += 8
```

### 4.3 Mutabilidade da badge principal

O `primary_track_id` e `primary_valor_id` são imutáveis por operações normais. A única forma de alterá-los é via proposta de governança aprovada, executada pelo Governor que chama a função `update_primary`.

Essa restrição protege a integridade do currículo on-chain: nenhuma participante pode reclassificar sua identidade profissional unilateralmente.

---

## 5. Sistema de Activity Level

### 5.1 Motivação

O modelo de badges captura bem conquistas formais e verificáveis — trilhas concluídas, especializações, papéis nomeados. Porém, a jornada de uma participante inclui formas de contribuição recorrentes e de granularidade menor que não justificam um mint individual de badge, mas que são igualmente essenciais para o ecossistema.

Participar de uma sessão de mentoria, votar em uma proposta, entregar um milestone em Pod, contribuir em um hackathon — todas essas atividades representam presença ativa e engajamento real. Ignorá-las no cálculo de reputação criaria um sistema que recompensa marcos formais mas não o dia a dia de contribuição.

A solução é introduzir uma segunda dimensão de reputação: o **Activity Level**.

### 5.2 Estrutura

O `UserStats` passa a ter dois conjuntos independentes de campos de reputação:

```
Credential Level (existente, renomeado)
  → atualizado via guardian_mint (badges formais)
  → decay em 180 dias
  → representa o que você é: suas credenciais e especializações

Activity Level (novo)
  → atualizado via credit_activity (contribuições recorrentes)
  → decay em 90 dias
  → representa o que você está fazendo: sua presença ativa no ecossistema
```

O decay mais curto do Activity Level é intencional. Uma participante que para de contribuir deve perder poder de voto mais rapidamente na dimensão de atividade — o sistema favorece estruturalmente quem está presente agora, não quem esteve ativo no passado distante.

### 5.3 Atividades e pesos sugeridos

Os pesos abaixo são definidos no backend e podem ser ajustados pela comunidade sem modificar os contratos. O protocolo recebe apenas o valor numérico creditado; a lógica de o que cada atividade vale é responsabilidade da camada de aplicação.

| Atividade | Peso | Observações |
|-----------|------|-------------|
| Completar módulo de estudo | 8 | Por módulo, validado pelo backend |
| Participar de hackathon | 15 | Por evento, verificação de participação |
| Sessão como mentorada (validada) | 5 | Por sessão registrada |
| Sessão como mentora (validada) | 12 | Por sessão validada pelo Guardian |
| Entregar milestone em Pod | 20 | Por entrega aprovada |
| Participar de sprint em Lab | 10 | Por sprint concluído |
| Votar em proposta de governança | 3 | Por voto registrado on-chain |
| Submeter proposta aprovada | 25 | Por proposta que passou na votação |
| Contribuir com o protocolo (PR merged) | 18 | Por contribuição verificada |
| Participar de evento do Instituto | 6 | Por evento com check-in validado |

### 5.4 Mecanismo de crédito

O backend não emite um crédito por atividade individual. Em vez disso, agrega as atividades de um período e emite créditos em lote via a função `credit_activity`. Isso reduz o número de transações on-chain e o custo operacional.

Cada chamada a `credit_activity` renova o `activity_expiry` do usuário para 90 dias a partir do timestamp atual. Ou seja, participantes que contribuem regularmente mantêm o Activity Level próximo ao máximo acumulado; participantes que param perdem gradualmente essa dimensão de reputação ao longo de 90 dias.

---

## 6. Novo cálculo de Mana

### 6.1 Fórmula

```
Mana = MemberFloor
     + CredentialBonus
     + ActivityBonus

Onde:

  MemberFloor    = 5 (constante para todos os membros registrados)

  CredentialBonus = credential_level × (credential_expiry − now) / 180 dias
                    (0 se credential_expiry ≤ now)

  ActivityBonus   = activity_level × (activity_expiry − now) / 90 dias
                    (0 se activity_expiry ≤ now)
```

### 6.2 Comportamento esperado

A tabela abaixo ilustra como diferentes perfis de participação resultam em Mana distintos, capturando com fidelidade o nível real de contribuição de cada participante.

| Perfil | Credential Level | Activity Level | Mana Aproximado |
|--------|-----------------|---------------|-----------------|
| Nova participante (recém registrada) | 0 | 0 | 5 (floor) |
| Participante ativa, sem badges | 0 | 60 (recente) | 5 + 60 = 65 |
| Especialista recente, inativa | 80 (recente) | 0 | 5 + 80 = 85 |
| Especialista ativa | 80 (recente) | 60 (recente) | 5 + 80 + 60 = 145 |
| Especialista com badges antigas (170d) | 80 × (10/180) ≈ 4 | 0 | 5 + 4 = 9 |
| Veterana presente, badges decaindo | 80 × (90/180) = 40 | 50 (recente) | 5 + 40 + 50 = 95 |

### 6.3 Propriedades do sistema

O novo modelo mantém todas as garantias do modelo anterior e adiciona novas:

**Presença ativa é recompensada diretamente.** Uma participante sem badges formais mas altamente ativa no ecossistema tem poder de voto significativo. O sistema deixa de ser exclusivo para especialistas formalmente credenciadas.

**Ausência penaliza progressivamente.** Parar de contribuir significa perder o Activity Level em 90 dias e o Credential Level em 180 dias. Sem renovação contínua, qualquer participante — incluindo fundadoras — converge ao MemberFloor de 5 Mana.

**Nenhuma dimensão cancela a outra.** Uma participante pode ter alto Activity Level compensando um Credential Level em decay, ou vice-versa. Isso modela bem a realidade de pessoas que alternam entre períodos de estudo intenso e períodos de contribuição operacional.

**O protocolo permanece auditável.** Dado um endereço e um timestamp, qualquer um pode calcular o Mana exato de uma participante a partir dos campos on-chain, sem depender de dados off-chain.

---

## 7. Guardians por domínio

### 7.1 Problema do modelo atual

O papel de Guardian é atualmente genérico: qualquer Guardian autorizado pode mintar qualquer badge. Em um ecossistema multidisciplinar, isso cria dois problemas. Uma Guardian de Design que avalia evidências de uma trilha de Legal não tem a capacidade técnica para fazer esse julgamento. E não há segregação de responsabilidade — um Guardian comprometido poderia mintar badges em qualquer domínio.

### 7.2 Solução proposta

Introduzir um mapeamento `guardian_address → allowed_track_id` no Valocracy. No momento do mint, o contrato verifica se o Guardian solicitante está autorizado para aquele `track_id` específico.

```
Guardian Dev     → autorizado para track_id = 1 (Tech)
Guardian Design  → autorizado para track_id = 2 (Design)
Guardian Legal   → autorizado para track_id = 4 (Legal)
```

Guardians podem ser autorizados para múltiplos domínios, mas a autorização é sempre explícita e registrada on-chain. A atribuição e remoção de Guardians permanece restrita ao Governor.

### 7.3 Benefícios

A especialização dos Guardians garante que cada badge é emitida por alguém com competência técnica para avaliar a evidência correspondente. Isso fortalece a credibilidade do currículo on-chain — um recrutador ou parceiro que verifica uma badge de Legal sabe que foi emitida por uma Guardian especializada naquele domínio.

---

## 8. Mudanças nos contratos

Todas as mudanças se concentram no contrato **Valocracy**. Os contratos Governor e Treasury não são afetados por esta atualização.

### 8.1 Struct `Valor` (badge)

```rust
// Antes
struct Valor {
    rarity: u64,
    metadata: String,
}

// Depois
struct Valor {
    rarity: u64,
    secondary_rarity: u64,   // peso para domínios cruzados
    metadata: String,
    track_id: u64,            // domínio da badge (1=Tech, 2=Design, etc.)
}
```

### 8.2 Struct `UserStats`

```rust
// Antes
struct UserStats {
    level: u64,
    permanent_level: u64,
    expiry: u64,
    verified: bool,
}

// Depois
struct UserStats {
    credential_level: u64,        // renomeado de level
    permanent_level: u64,
    credential_expiry: u64,       // renomeado de expiry
    verified: bool,
    primary_track_id: Option<u64>, // domínio principal da participante
    primary_valor_id: Option<u64>, // badge principal (currículo on-chain)
    activity_level: u64,           // nível de atividade recente
    activity_expiry: u64,          // timestamp de expiração (decay 90 dias)
}
```

### 8.3 Função `set_valor` (criação de badge)

Passa a receber `secondary_rarity` e `track_id` como parâmetros obrigatórios. Esses valores são definidos via proposta de governança e são imutáveis após criação.

```rust
pub fn set_valor(
    env: Env,
    valor_id: u64,
    rarity: u64,
    secondary_rarity: u64,
    track_id: u64,
    metadata: String,
) -> Result<(), ValocracyError>
```

### 8.4 Função `guardian_mint` (emissão de badge)

A principal mudança: o parâmetro `is_primary` é removido. O contrato deriva automaticamente se a badge é primária ou secundária comparando o `track_id` da badge com o `primary_track_id` da participante. Isso elimina erro humano por parte do Guardian.

O contrato também verifica se o Guardian está autorizado para o `track_id` da badge sendo mintada.

```rust
pub fn guardian_mint(
    env: Env,
    guardian: Address,
    account: Address,
    valor_id: u64,
) -> Result<(), ValocracyError> {
    guardian.require_auth();
    account.require_auth();

    let valor = get_valor_data(&env, valor_id)
        .ok_or(ValocracyError::ValorNotFound)?;

    // verifica autorização do Guardian para este track_id
    verify_guardian_track_authorization(&env, &guardian, valor.track_id)?;

    let mut stats = get_user_stats(&env, &account)
        .ok_or(ValocracyError::NotRegistered)?;

    // derivação automática: primário ou secundário?
    let effective_rarity = if Some(valor.track_id) == stats.primary_track_id {
        valor.rarity
    } else {
        valor.secondary_rarity
    };

    stats.credential_level = stats.credential_level.saturating_add(effective_rarity);
    stats.credential_expiry = env.ledger().timestamp() + VACANCY_PERIOD;

    set_user_stats(&env, &account, stats);
    mint_internal(&env, &account, valor_id)?;

    Ok(())
}
```

### 8.5 Nova função `credit_activity` (crédito de atividade)

Função nova, restrita a Guardians autorizados (ou ao backend assinado). Incrementa o `activity_level` e renova o `activity_expiry`.

```rust
pub fn credit_activity(
    env: Env,
    authority: Address,
    account: Address,
    amount: u64,
) -> Result<(), ValocracyError> {
    authority.require_auth();
    verify_credit_authority(&env, &authority)?;

    let mut stats = get_user_stats(&env, &account)
        .ok_or(ValocracyError::NotRegistered)?;

    stats.activity_level = stats.activity_level.saturating_add(amount);
    stats.activity_expiry = env.ledger().timestamp() + ACTIVITY_PERIOD; // 90 dias

    set_user_stats(&env, &account, stats);
    Ok(())
}
```

### 8.6 Nova função `update_primary` (mudança de badge principal)

Restrita ao Governor. Permite alterar o `primary_track_id` e `primary_valor_id` de uma participante após aprovação em proposta de governança.

```rust
pub fn update_primary(
    env: Env,
    account: Address,
    new_track_id: u64,
    new_valor_id: u64,
) -> Result<(), ValocracyError> {
    let governor = get_governor(&env)?;
    governor.require_auth();

    let mut stats = get_user_stats(&env, &account)
        .ok_or(ValocracyError::NotRegistered)?;

    stats.primary_track_id = Some(new_track_id);
    stats.primary_valor_id = Some(new_valor_id);

    set_user_stats(&env, &account, stats);
    Ok(())
}
```

### 8.7 Função `calculate_mana` (atualizada)

```rust
fn calculate_mana(stats: &UserStats, current_time: u64) -> u64 {
    let floor = MEMBER_FLOOR; // 5

    let credential_bonus = if current_time < stats.credential_expiry {
        let time_remaining = stats.credential_expiry - current_time;
        let extra = stats.credential_level.saturating_sub(floor);
        ((u128::from(extra) * u128::from(time_remaining))
            / u128::from(VACANCY_PERIOD)) as u64
    } else {
        0
    };

    let activity_bonus = if current_time < stats.activity_expiry {
        let time_remaining = stats.activity_expiry - current_time;
        ((u128::from(stats.activity_level) * u128::from(time_remaining))
            / u128::from(ACTIVITY_PERIOD)) as u64
    } else {
        0
    };

    floor + credential_bonus + activity_bonus
}
```

### 8.8 Novas constantes

```rust
pub const VACANCY_PERIOD: u64  = 15_552_000; // 180 dias em segundos (inalterado)
pub const ACTIVITY_PERIOD: u64 =  7_776_000; // 90 dias em segundos (novo)
pub const MEMBER_FLOOR: u64    =           5; // (inalterado)
```

---

## 9. Separação de responsabilidades: protocolo vs. backend

Um princípio central desta atualização é manter o protocolo lean. A tabela abaixo documenta explicitamente onde cada tipo de lógica deve residir.

| Responsabilidade | Camada | Justificativa |
|---|---|---|
| Cálculo de Mana com decay | Protocolo (on-chain) | Deve ser auditável e determinístico |
| Derivação primário/secundário via track_id | Protocolo (on-chain) | Elimina erro humano do Guardian |
| Autorização de Guardian por track_id | Protocolo (on-chain) | Controle de acesso verificável |
| Definição de rarity e secondary_rarity | Governança (proposta) | Decisão coletiva, imutável após criação |
| Mapeamento módulo → badge | Backend | Lógica curricular, mutável sem upgrade |
| Pesos de atividades | Backend | Política ajustável pela comunidade |
| Agregação e lote de credit_activity | Backend | Reduz transações on-chain |
| Verificação de evidências por atividade | Backend + Guardian | Combina automação e julgamento humano |
| Critérios de elegibilidade para badges | Backend | Regras de negócio do Instituto |

---

## 10. Resumo das decisões de design

Esta seção documenta as principais decisões arquiteturais e suas justificativas, para referência futura em processos de auditoria e onboarding técnico.

**Derivação automática de primário/secundário via track_id**
A decisão de remover o parâmetro `is_primary` do `guardian_mint` e derivar esse valor automaticamente a partir dos campos on-chain elimina uma categoria inteira de erro humano. Guardians não decidem mais o peso de uma badge — o contrato calcula isso de forma determinística a partir de dados já registrados.

**secondary_rarity fixado no momento de criação da badge**
O peso reduzido para domínios cruzados é definido via proposta de governança no momento de criação da badge, não no momento do mint. Isso garante que todas as participantes que recebem uma mesma badge em contexto secundário recebam exatamente o mesmo peso, independentemente do Guardian que emitiu.

**primary_track_id mutável apenas via governança**
Permitir que uma participante reclassifique seu domínio principal unilateralmente comprometeria a integridade do currículo on-chain. A mudança via proposta adiciona fricção intencional: é possível, mas requer justificativa e aprovação da comunidade.

**Activity Level com decay de 90 dias**
O decay mais rápido do Activity Level reflete sua natureza: presença ativa é válida enquanto recente. O contraste com os 180 dias do Credential Level é deliberado — credenciais têm vida mais longa que a atividade recente no cálculo de influência.

**Pesos de atividades no backend, não no protocolo**
Fixar pesos on-chain exigiria uma proposta de governança para qualquer ajuste fino — overhead desproporcional para uma política que deve evoluir com o ecossistema. O backend é a camada correta para essa lógica, desde que a autorização para emitir créditos seja controlada pelo protocolo.

**Ausência de teto de Mana**
Um teto cria um ponto de saturação onde contribuição adicional deixa de ter retorno — o oposto do comportamento desejado. O decay em 90 e 180 dias cumpre o papel regulatório de forma mais elegante: em vez de bloquear crescimento, exige manutenção contínua. Nenhuma contribuição passada mantém Mana indefinidamente.

**Autorização de crédito individual por Mentora, não chave compartilhada**
Cada Mentora tem sua própria chave registrada on-chain individualmente. Comprometer uma Mentora não compromete as outras, e revogar o acesso é uma operação cirúrgica que não afeta o restante do sistema.

---

## 11. Política do Credential Level

### 11.1 Verificação em duas etapas

O modelo combina validação automática do backend com aprovação humana do Guardian. As duas etapas são obrigatórias — nenhuma delas sozinha autoriza o mint.

**Etapa 1 — Validação automática do backend:**
O sistema verifica condições objetivas antes de liberar a ação para o Guardian:

- Todos os módulos associados à badge foram concluídos
- Badges de pré-requisito estão presentes, quando aplicável
- Evidência submetida dentro do prazo
- Tempo mínimo de engajamento respeitado

Essa etapa gera um sinal de aprovação parcial assinado pelo backend. Sem esse sinal, o Guardian não consegue disparar o mint.

**Etapa 2 — Aprovação humana do Guardian:**
Com o sinal do backend, o Guardian do domínio correspondente avalia a qualidade da evidência — não apenas se os requisitos formais foram cumpridos, mas se o trabalho demonstra a competência que a badge representa. Apenas com ambos os sinais alinhados a chamada `guardian_mint` é executada.

### 11.2 Tipos de evidência por categoria de badge

**Badges de módulo (trilhas de aprendizado)**
Evidência gerada automaticamente pelo sistema: conclusão de todos os conteúdos, nota mínima nas avaliações quando aplicável, timestamp de conclusão. O Guardian confirma ausência de irregularidades apontadas pelo backend. Processo majoritariamente automatizado.

**Badges de especialização e projetos**
A participante submete um artefato verificável — portfólio, documento técnico, relatório, entrega de Pod. O artefato é armazenado com hash registrado off-chain e referenciado no campo `metadata` da badge. O Guardian avalia a qualidade com base em critérios definidos por domínio.

**Badges de liderança e governança (IDs 10–19 e 70–79)**
Aprovação exclusivamente via proposta de governança, sem a etapa de Guardian. A comunidade é quem confere autoridade a papéis institucionais. Não há evidência de módulo — o critério é nomeação coletiva.

### 11.3 Pré-requisitos e progressão

Badges podem exigir outras badges como pré-requisito, criando trilhas de progressão naturais por domínio. Essa relação é definida no backend no momento de criação da badge e verificada na etapa 1 do fluxo de validação. O protocolo não armazena pré-requisitos on-chain — essa é lógica curricular, responsabilidade do backend.

---

## 12. Política do Activity Level

### 12.1 Atividades como entidades do sistema

Cada atividade é uma entidade cadastrada no sistema com atributos próprios definidos antecipadamente. O crédito de Activity Level é uma consequência direta da conclusão validada de uma atividade — não existe crédito sem atividade registrada correspondente.

**Atributos de uma atividade:**

| Atributo | Descrição |
|---|---|
| `id` | Identificador único no backend |
| `nome` | Descrição clara da atividade |
| `track_ids` | Domínios elegíveis (`null` = todos) |
| `peso` | Créditos de activity_level por entrega concluída |
| `frequencia_max` | Limite de créditos da mesma atividade por período |
| `validacao` | Quem confirma: `backend_auto`, `mentor`, `guardian` |
| `evidencia` | Tipo esperado: registro no sistema, artefato, check-in |
| `checkpoints` | Lista de tarefas/marcos necessários para conclusão |

### 12.2 Ciclo de vida de uma atividade

```
CRIADA → ABERTA → EM ANDAMENTO → CONCLUÍDA → CRÉDITOS EMITIDOS
   ↑         ↑           ↑              ↑
Admin/    Participantes  Checkpoints   Mentora fecha
Guardian  se inscrevem  são validados  a atividade
```

O crédito só é emitido após a Mentora marcar a atividade como concluída para a participante. Checkpoints parcialmente completos não geram crédito. A Mentora não pode concluir uma atividade com checkpoints obrigatórios pendentes — o backend bloqueia a ação.

### 12.3 Catálogo inicial de atividades

| Atividade | Peso | Freq. máx. | Validação |
|---|---|---|---|
| Concluir módulo de aprendizado | 8 | Sem limite | Backend automático |
| Participar de hackathon | 15 | 2/mês | Backend (check-in) |
| Sessão como mentorada (≥ 45 min) | 5 | 4/mês | Mentora |
| Sessão como mentora (≥ 45 min) | 12 | 6/mês | Mentora sênior / Guardian |
| Entregar milestone em Pod | 20 | Sem limite | Mentora + backend |
| Participar de sprint em Lab | 10 | 4/mês | Backend (check-in) |
| Votar em proposta de governança | 3 | Sem limite | Backend automático |
| Submeter proposta aprovada | 25 | Sem limite | Backend automático |
| Contribuir com o protocolo (PR merged) | 18 | Sem limite | Backend automático |
| Participar de evento do Instituto | 6 | 4/mês | Backend (check-in) |
| Revisar entrega de outra participante | 8 | 4/mês | Mentora / Guardian |
| Produzir conteúdo publicado pelo Instituto | 10 | 3/mês | Guardian |

> A `frequencia_max` é configuração do backend e pode ser ajustada pela equipe operacional sem modificar o protocolo.

### 12.4 Ausência de teto de Mana

Não existe teto de Mana por camada. O decay em 90 dias (Activity Level) e 180 dias (Credential Level) cumpre o papel regulatório: nenhuma contribuição passada mantém Mana indefinidamente, e participantes que param de contribuir convergem ao MemberFloor naturalmente. Um teto criaria um ponto de saturação que desincentiva participação contínua — o oposto do comportamento desejado.

O mecanismo anti-abuso é a `frequencia_max` por atividade, que limita créditos repetitivos de uma única ação sem restringir o crescimento via diversidade de contribuições.

---

## 13. Mecanismo de autorização do credit_activity

### 13.1 Princípio de design

O `credit_activity` é a função mais chamada no protocolo. Ao contrário do `guardian_mint` — invocado raramente, em marcos formais — o crédito de atividade ocorre múltiplas vezes por semana para dezenas ou centenas de participantes. Isso cria uma tensão entre segurança e operabilidade que exige um modelo de autorização especialmente cuidadoso.

A solução adotada é **defesa em profundidade**: três camadas independentes, cada uma limitando o que a anterior pode fazer sozinha.

### 13.2 As três camadas de proteção

**Camada 1 — Autoridade individual por Mentora**

Cada Mentora tem sua própria chave registrada on-chain, vinculada aos `track_ids` que ela está autorizada a creditar. Não existe chave compartilhada entre Mentoras. Comprometer uma chave individual não compromete o restante do sistema.

O registro de autoridades é mantido no Valocracy sob o mapeamento:
```
CreditAuthority(Address) → Vec<u64>  // endereço → lista de track_ids autorizados
```

A atribuição e remoção de autoridades é restrita ao Governor, garantindo que apenas decisões coletivas podem conceder ou revogar esse poder.

**Camada 2 — Teto de crédito por janela de tempo**

Mesmo que uma chave seja comprometida, o dano é matematicamente limitado. O contrato aplica um teto de `ACTIVITY_CREDIT_CAP` créditos por participante dentro de uma janela de `ACTIVITY_CREDIT_CAP_PERIOD` dias. Créditos além do teto são silenciosamente ignorados — a transação não reverte, mas o excesso não é registrado.

```rust
pub const ACTIVITY_CREDIT_CAP_PERIOD: u64 = 2_592_000; // 30 dias
pub const ACTIVITY_CREDIT_CAP: u64        = 200;        // teto de crédito no período
```

**Camada 3 — Governança como circuit breaker**

Se algo der errado em escala, a comunidade pode agir via proposta de governança antes que o dano se torne irreversível. O Governor pode executar três ações de emergência:

- `pause_credit` — pausa global da função `credit_activity`
- `revoke_credit_authority(address)` — revoga a autoridade de uma Mentora específica
- Proposta de correção retroativa — ajuste manual de activity_level de participantes afetadas

### 13.3 Implementação no contrato

**Função `credit_activity` com as três proteções:**

```rust
pub fn credit_activity(
    env: Env,
    authority: Address,
    account: Address,
    track_id: u64,
    amount: u64,
) -> Result<(), ValocracyError> {
    // Camada 1: verifica autoridade e track_id permitido
    authority.require_auth();
    let allowed_tracks = get_credit_authority(&env, &authority)
        .ok_or(ValocracyError::Unauthorized)?;
    if !allowed_tracks.contains(&track_id) {
        return Err(ValocracyError::Unauthorized);
    }

    // verifica pausa global (circuit breaker)
    if is_credit_paused(&env) {
        return Err(ValocracyError::CreditPaused);
    }

    let mut stats = get_user_stats(&env, &account)
        .ok_or(ValocracyError::NotRegistered)?;

    // Camada 2: teto por período de 30 dias
    let now = env.ledger().timestamp();
    let (period_credits, period_start) = get_credit_window(&env, &account);

    let window_credits = if now - period_start < ACTIVITY_CREDIT_CAP_PERIOD {
        period_credits
    } else {
        0 // janela expirou, reseta
    };

    let creditable = amount.min(
        ACTIVITY_CREDIT_CAP.saturating_sub(window_credits)
    );

    if creditable == 0 {
        return Ok(()); // teto atingido — não reverte, não credita
    }

    // incrementa activity_level e renova expiry
    stats.activity_level = stats.activity_level.saturating_add(creditable);
    stats.activity_expiry = now + ACTIVITY_PERIOD;
    set_user_stats(&env, &account, stats);

    // atualiza janela de crédito
    let new_start = if window_credits == 0 { now } else { period_start };
    set_credit_window(&env, &account, (window_credits + creditable, new_start));

    Ok(())
}
```

**Funções de circuit breaker (Governor only):**

```rust
pub fn pause_credit(env: Env) -> Result<(), ValocracyError> {
    get_governor(&env)?.require_auth();
    set_credit_paused(&env, true);
    Ok(())
}

pub fn resume_credit(env: Env) -> Result<(), ValocracyError> {
    get_governor(&env)?.require_auth();
    set_credit_paused(&env, false);
    Ok(())
}

pub fn revoke_credit_authority(
    env: Env,
    authority: Address,
) -> Result<(), ValocracyError> {
    get_governor(&env)?.require_auth();
    remove_credit_authority(&env, &authority);
    Ok(())
}
```

### 13.4 Fluxo completo — da atividade ao crédito

```
1. Admin/Guardian cria atividade no backend
   → define: nome, track_id, peso, checkpoints, datas, Mentoras responsáveis

2. Participantes entram na atividade
   → se inscrevem ou são convidadas pela Mentora

3. Atividade acontece
   → participante cumpre checkpoints
   → backend registra evidências por checkpoint

4. Mentora conclui a atividade para a participante
   → verifica que todos os checkpoints obrigatórios estão completos
   → backend bloqueia conclusão se houver pendências
   → Mentora assina com sua chave (registrada on-chain como credit_authority)
   → backend chama: credit_activity(mentora, participante, track_id, peso)

5. Contrato valida e credita
   → verifica autoridade da Mentora para aquele track_id ✓
   → verifica circuit breaker (não pausado) ✓
   → verifica teto do período para a participante ✓
   → incrementa activity_level
   → renova activity_expiry por 90 dias

6. Em caso de incidente
   → qualquer membro com Mana suficiente propõe pause_credit ou revoke_credit_authority
   → votação: 7 dias + 2 dias de timelock
   → Governor executa a ação de emergência
```

### 13.5 Processo de rotação de chaves

Como o Instituto ainda não tem processo formal definido, a recomendação de partida é:

**Princípio base:** autoridade individual por Mentora, nunca chave compartilhada. Uma Mentora comprometida é um problema isolado, não sistêmico.

**Quando revogar:** suspeita de chave vazada, saída de Mentora do Instituto, comportamento anômalo detectado pelo backend (ex: volume incomum de créditos em curto período).

**Como revogar:** qualquer membro com Mana suficiente cria proposta `revoke_credit_authority(address)`. Dado que é uma ação de segurança, a proposta pode ter parâmetros diferenciados de urgência — timelock reduzido para 12 horas, por exemplo — a ser definido via proposta de configuração do Governor.

**Monitoramento:** o backend deve alertar automaticamente quando uma autoridade emite créditos acima de um limiar de volume por hora, sinalizando possível comprometimento antes que o teto de 30 dias seja atingido.

---

## 14. Arquitetura de papéis do ecossistema

### 14.1 Princípios que governam todos os papéis

**Nenhum papel concede privilégios de governança permanentes.** Todo poder de voto decai se a pessoa parar de contribuir — incluindo fundadoras e co-fundadoras. O título não protege ninguém da inatividade.

**Papéis formais geram Mana por dois caminhos.** Badge de nomeação (Credential Level) + atividades específicas do papel (Activity Level). Os dois são necessários para manter Mana relevante ao longo do tempo.

**Múltiplos papéis são aditivos.** Uma pessoa pode exercer simultaneamente Mentora + Guardian + Participante. Os Credential Levels e Activity Levels de cada papel se somam, sujeitos apenas às restrições de conflito de interesse descritas na seção 14.5.

**Ninguém tem superpoderes.** Fundadoras, co-fundadoras e admins seguem exatamente as mesmas regras de todas as participantes. A legitimidade vem de contribuição contínua verificável, não de posição hierárquica.

---

### 14.2 Papéis de liderança estratégica

| Papel | Badge ID | Rarity | Observação |
|---|---|---|---|
| Fundadora | 10 | 50 | Nomeação histórica — nenhum superpoder |
| Co-fundadora | 11 | 40 | Nomeação histórica — nenhum superpoder |

A badge de Fundadora/Co-fundadora reconhece a contribuição fundacional com rarity alta, mas decai como qualquer outra badge em 180 dias. Para manter Mana relevante, fundadoras precisam continuar ativas — estudando, mentorando, propondo, contribuindo.

**Exemplo — Fundadora inativa por 6 meses:**
```
Badge Fundadora (ID 10)    → Credential Level ≈ 0 (decaiu 180d)
Activity Level             → 0 (decaiu 90d)
Mana total                 → 5 (apenas o MemberFloor)
```

---

### 14.3 Papéis de aprendizado e desenvolvimento

| Papel | Badge ID | Rarity | Pode acumular com |
|---|---|---|---|
| Participante | 0 (Member) | 5 | Todos os papéis |
| Mentora | 12 | 30 | Participante, Guardian, Embaixadora |
| Mentora Sênior | 13 | 40 | Todos os papéis |
| Tutora de Módulo | 14 | 25 | Participante, Mentora |

Uma Mentora pode exercer o papel de Guardian do seu domínio simultaneamente. O protocolo trata os dois registros de forma independente — a badge de Mentora e a autoridade de Guardian são atribuídas separadamente, ambas via proposta de governança.

---

### 14.4 Papéis de validação e credenciamento

| Papel | Badge ID | Rarity | Restrição on-chain |
|---|---|---|---|
| Guardian de Domínio | 15 | 35 | Autoridade de mint restrita ao `track_id` registrado |
| Revisora de Entrega | 16 | 20 | — |
| Auditora de Atividade | 17 | 25 | Não pode auditar atividades que ela mesma conduziu |

---

### 14.5 Papéis de operação — Admin multidisciplinar

O Admin não é uma pessoa — é uma equipe multidisciplinar. Cada membro tem um papel operacional vinculado ao seu domínio profissional. Uma advogada da equipe admin recebe badge de Legal (track_id = 4) + badge de Admin, acumulando Credential Level nos dois domínios de forma independente.

| Papel | Badge ID | Rarity | Domínio típico |
|---|---|---|---|
| Admin — Operações | 18 | 25 | Qualquer |
| Coordenadora de Pod | 19 | 25 | Qualquer |
| Coordenadora de Lab | 70 | 25 | Qualquer |
| Embaixadora | 71 | 20 | Marketing, Comunidade |

**Embaixadora** é um papel formal com badge de nomeação. Representa o Instituto em eventos externos, parcerias e comunidades. Suas atividades específicas (palestras, representações, onboarding de parceiros) geram Activity Level e estão cadastradas no catálogo de atividades.

---

### 14.6 Papéis de comunidade

Papéis que emergem da participação ativa — não dependem de nomeação formal, mas de critérios objetivos ou reconhecimento de pares.

| Papel | Badge ID | Rarity | Como se obtém |
|---|---|---|---|
| Veterana | 60 | 15 | Critério automático: N meses ativos no ecossistema |
| Contribuidora do Protocolo | 61 | 18 | PR merged no repositório do protocolo |
| Representante de Cohort | 62 | 12 | Votação entre participantes da turma |
| Embaixadora Comunitária | 63 | 10 | Reconhecimento por pares via proposta simples |

---

### 14.7 Caminho de Mana por perfil representativo

**Mentora ativa com papel duplo (Mentora + Guardian de Design):**
```
Badge Mentora (ID 12)             → Credential Level +30
Badge Guardian Design (ID 15)     → Credential Level +35
Sessões de mentoria (6/mês)       → Activity Level +72/mês
Validações de badge (Guardian)    → Activity Level via atividade "Guardian review"
───────────────────────────────────────────────────────
Mana estimado (contribuição recente): 5 + 65 + activity_bonus ≈ 130–160
```

**Fundadora que continua ativa:**
```
Badge Fundadora (ID 10)           → Credential Level +50
Badge de especialização própria   → Credential Level +25
Propostas submetidas e aprovadas  → Activity Level +25/proposta
Sessões de mentoria estratégica   → Activity Level via atividades
───────────────────────────────────────────────────────
Mana estimado (contribuição recente): 5 + 75 + activity_bonus ≈ 150–200
```

**Admin de Marketing ativa:**
```
Badge Admin Operações (ID 18)     → Credential Level +25
Badge Marketing (ID 40)           → Credential Level +20
Campanhas publicadas (3/mês)      → Activity Level +30/mês
Eventos representados             → Activity Level via Embaixadora
───────────────────────────────────────────────────────
Mana estimado (contribuição recente): 5 + 45 + activity_bonus ≈ 100–130
```

---

### 14.8 Restrições de conflito de interesse

#### On-chain (aplicadas pelo protocolo)

Guardian não pode mintar badges para si mesma. O contrato verifica `guardian != account` e rejeita a transação se forem o mesmo endereço.

#### No backend (política operacional)

**Mentora valida entrgas de participantes que ela mentorou.** Isso é permitido e incentivado — a Mentora que acompanhou a participante ao longo da trilha é a pessoa mais qualificada para avaliar a entrega. O risco de favorecimento é mitigado pela transparência: o registro de qual Mentora validou qual badge é auditável por qualquer pessoa, on-chain e no backend.

**Mentora não valida a própria entrega.** Se ela mesma estiver cursando a mesma trilha como participante, outra Guardian ou Mentora Sênior precisa avaliar seu trabalho.

**Coordenadora de Pod não aprova o próprio milestone.** A aprovação de entregas de uma Coordenadora precisa ser feita por outra pessoa com autoridade no mesmo contexto.

**Admin não cria e conclui a própria atividade para si mesma.** A criação de uma atividade e a sua conclusão para a própria criadora precisam ser ações de pessoas distintas.

#### Transparência como mecanismo principal

A restrição mais poderosa não é uma regra técnica — é a visibilidade. Todo mint de badge referencia a Guardian que o emitiu. Todo crédito de activity referencia a Mentora que o autorizou. Se houver padrão sistemático de aprovações sem critério, qualquer membro da comunidade pode identificar e levar à governança via proposta.

---

*Este documento será revisado e versionado após feedback da comunidade técnica e das co-fundadoras do Instituto Karn.*
