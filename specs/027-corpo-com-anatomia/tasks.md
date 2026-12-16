# 027 — Tarefas

Aceite de toda task: `pnpm --filter <pacote> typecheck`, `pnpm --filter <pacote> test`, guardas da spec medidas antes e depois (uma suíte por vez), commit isolado que diz se é
raiz ou remendo, print da sala por câmera quando muda o que se vê (§5). Nenhum teto sobe. Mesmo passo falhou duas vezes pelo mesmo motivo: parar e levar ao dono. Um agente por
task; saída longa em arquivo.

## Fase 0 — Referência e guardas que medem o corpo de hoje
> 🤖 Modelo: `sonnet` (T0.1 é 🧠: escolhe as fontes que viram régua)

- [ ] T0.1 🧠 Tabela de referência com fonte primária conferida: proporções por estatura (adulto M/F, criança por idade), amplitude por junta e eixo, velocidade angular máxima,
      fração de massa e de centro de massa por segmento. Cada número com fonte ou marcado estimativa. `design/T0.1-referencia.md` + `game-characters/src/data/anthropometry.json`.
- [ ] T0.2 Guarda `body-proportions`: todo corpo do catálogo (altura × sexo × idade × tipo), puro e desenhado, contra a tabela; teto no medido de hoje.
- [ ] T0.3 Guarda `body-hit-matches-drawn`: cápsula de acerto contra a malha desenhada, por segmento (distância e cobertura); mede os 14 cm do ombro.
- [ ] T0.4 Guarda `body-joint-limits`: todo clipe e toda pose procedural do catálogo amostrados quadro a quadro contra a amplitude da tabela (joelho para trás, torção etc.).
- [ ] T0.5 Guarda `body-sides`: uma convenção de esquerda/direita; lista o que a contradiz hoje.
- [ ] T0.7 Levantamento (só leitura): quem constrói pessoa, pose ou clipe fora de `game-characters*` (salas, armas, veículos, móveis, multidão, histórias, app de desktop) e por
      que ponto de entrada; vira a lista de pendentes da regra "pessoa só do SDK" no `kit-audit`.
- [ ] T0.6 Sala: `examples/characters-test-area` ganha a varredura de juntas e a grade de corpos, com prints de base (`pnpm check:characters`).

## Fase 1 — Um esqueleto, um tamanho
> 🤖 Modelo: `sonnet` (T1.1 é 🧠)

- [ ] T1.1 🧠 Desenho do esqueleto: juntas, eixos, pais, convenção de lados, como o desenho lê o puro, como a multidão reduz. Resolve as perguntas abertas 1 e 2 com o dono.
- [ ] T1.2 Esqueleto puro novo com as juntas que faltam; `haiku` para os renomes de lado.
- [ ] T1.3 Rig desenhado lê o puro; some `RICH_HEIGHT_NORM`; `body-hit-matches-drawn` a zero.
- [ ] T1.3b **Boneco anatômico** como primeira skin do esqueleto novo e skin padrão da sala: peças rígidas por segmento, juntas à mostra, dedo por dedo; camadas de leitura
      (eixos e limites, centro de massa e apoio, contatos, rastros). Sem z-fighting (§13: `coincidentFacesOf` a zero). É nele que o dono aprova o corpo novo no print.
- [ ] T1.3c Sala: cena de movimentos do boneco em `examples/characters-test-area`: varredura de cada junta de limite a limite, e as sequências de leitura pedidas pelo dono:
      dedos (abrir, fechar, pinça), mãos e punhos, cotovelos, braços, pernas, alongamentos (tocar o pé, abrir as pernas, braço atrás da cabeça, torção de tronco), viradas de
      quadril, corrida. Folha de quadros por sequência, 3 corpos dos extremos.
- [ ] T1.4 Proporções da tabela; roupas, acessórios, armas na mão, assentos: regravar com tabela e print (goldens autorizados caso a caso pelo dono).

## Fase 2 — Juntas com limites e cadeia genérica
> 🤖 Modelo: `sonnet` (T2.1 é 🧠)

- [ ] T2.1 🧠 Desenho da cadeia genérica a partir de `arm-chain.ts` (N ossos, limites por eixo, velocidade, sem alocação) e de como poses e clipes passam por ela.
- [ ] T2.2 Limites como dado; `setPose` e camadas procedurais passam pelos limites; `body-joint-limits` a zero.
- [ ] T2.3 Cadeia genérica; o braço vira um caso dela, com as guardas da 026 sem piora.
- [ ] T2.4 Perna (quadril, joelho, tornozelo, pé no chão) e coluna/pescoço na cadeia, 3ª e 1ª pessoa.

## Fase 3 — Equilíbrio e lados
> 🤖 Modelo: `sonnet` (T3.1 é 🧠)

- [ ] T3.1 🧠 Desenho do equilíbrio: centro de massa, apoio, o que o corpo ajusta e em que ordem.
- [ ] T3.2 Centro de massa e apoio puros; guarda `body-balance` (todo clipe em pé mantém o centro sobre o apoio, ou declara que cai).
- [ ] T3.3 Mão dominante como propriedade do personagem; arma e clipe leem dela.

- [ ] T3.4 🧠 Desenho do ragdoll de vivo: quando entra (impulso, apoio perdido), limites da tabela, mistura com a pose, como levanta, orçamento por faixa.
- [ ] T3.5 Ragdoll de vivo sobre o `game-physics`/Jolt que o cadáver já usa (§1: portar `body/ragdoll.ts`, não refazer); guardas: nenhuma junta passa do limite caindo, nada
      atravessa o chão, mesmo resultado no passo fixo; medição de quadro com 1, 20 e 100 corpos caindo.

## Fase 4 — Vida e reação
> 🤖 Modelo: `sonnet`

- [ ] T4.1 Respiração de tórax e ombros ligada ao fôlego; dado por tipo; 1ª pessoa acompanha.
- [ ] T4.2 Olhos: piscar e olhar com limite; levantar antes o que o rosto desenhado tem.
- [ ] T4.2b 🧠 Desenho do rosto (dono, 2026-12-11: "animações do rosto, piscar, cabelo, falar"): o rosto como parte do esqueleto e não da skin: mandíbula (já existe),
      pálpebras, sobrancelhas, cantos da boca, lábios, bochechas como canais anatômicos (0–1 ou graus, com limite), que toda skin de rosto lê pelo contrato `BodySkin`. Levantar
      antes o que o rosto desenhado tem hoje.
- [ ] T4.2c Piscar (espontâneo, por foco, ao levar susto ou golpe) e expressões base (neutro, dor, esforço, medo, raiva, cansaço) ligadas ao estado do corpo (ferida, fôlego).
- [ ] T4.2d Falar: boca dirigida pelo som (visemas a partir do áudio ou do texto da fala; `game-audio` e `game-stories` são os donos da fala: levantar o que existe), com
      respiração e cabeça acompanhando. Sem voz gravada, a boca segue o ritmo do texto.
- [ ] T4.2e Cabelo: cadeia secundária simulada presa à cabeça (o caso geral de "peça solta" do princípio da skin): balança com o movimento e o vento (`game-weather`), não
      atravessa ombros nem chapéu, comprimento e rigidez como dado do penteado. Orçamento por faixa; a multidão usa cabelo rígido.
- [ ] T4.3 Reação a golpe por zona × lado × força; o jogador apanha com zona; o golpe do jogador alcança as pernas. Guarda: toda combinação tem reação dentro dos limites.

- [ ] T4.4 🧠 Desenho dos órgãos: lista, volumes (elipsoides/cápsulas no quadro do segmento), tabela de posição com fonte, ossos que protegem, consequência por órgão como dado.
- [ ] T4.5 Órgãos puros em `game-characters` + resolução do caminho do acerto dentro do corpo; guardas `organs-inside-body` e `organ-paths`.
- [ ] T4.6 Sala: vista de raio-x do corpo (órgãos e ossos) e trajetórias de teste com print.

## Fase 4b — Animações principais sobre o corpo novo (dono, 2026-12-11)
> 🤖 Modelo: `sonnet` (T4b.1 é 🧠)

Lista do dono: parado, agachar, andar, respirar (parado e em cada uma das outras), movimento do pescoço, braços, pernas, pegar, golpes, cansar, rolar, pular. **Em todas as
anatomias**: força (fraco, médio, forte) × gordura (magro, médio, gordo) × altura (baixo, médio, alto) × sexo (homem, mulher) = 54 corpos, mais crianças e os desvios por tipo.

- [ ] T4b.1 🧠 Desenho: cada animação como alvo anatômico (onde vão pés, bacia, mãos, olhar; tempo; esforço) resolvido pela cadeia sobre as medidas do corpo, e não como ângulos
      gravados para um corpo só: é isso que faz a mesma animação servir ao baixo gordo e à alta magra (passo proporcional à perna, barriga que afasta o braço, agachamento
      limitado pela coxa). O que muda com força e cansaço (velocidade, amplitude, tremor) e com a massa (inércia, oscilação) entra como dado. Levantar antes o que existe
      (14 clipes de corpo, marcha em `gait/`, agachar/sentar no avatar, clipes de ataque do `-people`) e portar (§1).
- [ ] T4b.2 Parado e respiração (parado, andando, agachado, cansado); pescoço e olhar.
- [ ] T4b.3 Andar, correr, agachar e andar agachado, com pé no chão (sem escorregar) e bacia que acompanha.
- [ ] T4b.4 Pular (impulso, voo, queda com amortecimento pelos joelhos) e rolar.
- [ ] T4b.4b Cair (empurrado, tropeço, golpe: para a frente, para trás, de lado, com as mãos amortecendo) e levantar de cada posição; ligado ao ragdoll de vivo (T3.5): a queda
      é física, o amortecimento e o levantar são animação sobre a pose em que caiu.
- [ ] T4b.4c Sentar (cadeira, sofá, banco de veículo, chão; o avatar já resolve as pernas sentado: portar) e deitar (cama, chão; de costas, de lado, de bruços), entrar e sair,
      com a altura do assento e as medidas do corpo decidindo a pose.
- [ ] T4b.5 Pegar (chão, mesa, prateleira alta) com as duas mãos dominantes.
- [ ] T4b.6 Cansar: fôlego do `game-player` muda postura, respiração, velocidade e amplitude de todas as outras.
- [ ] T4b.7 Golpes: os da spec 026 e os clipes de soco e chute do `-people` passam a rodar sobre o corpo novo (a spec de combate continua daí).
- [ ] T4b.7b Levantamento do que falta (dono, 2026-12-11: "se sentir falta de animações e ações, já add"): cruzar o catálogo de ações do kit (`kit-audit`
      `every-action-animated`, usos de mão, objetos interativos, veículos, itens) com o catálogo de animações; o que uma ação precisa e não tem entra aqui sem nova consulta ao
      dono, com a lista no relatório. Candidatas já vistas: correr, andar agachado, subir e descer escada e degrau, escalar/pular obstáculo, nadar, abrir porta, empurrar e
      puxar objeto, carregar peso, comer e beber, curar-se, mancar ferido, olhar em volta, virar no lugar, parar e arrancar, entrar e sair de veículo.
- [ ] T4b.8 **Guarda de matriz** (spec 025): toda animação × os 54 corpos × 1ª e 3ª pessoa: juntas dentro dos limites, pés no chão, nada atravessa o próprio corpo (braço na
      barriga do gordo, coxa no tronco ao agachar), centro de massa sobre o apoio, velocidade das juntas sob o teto. Animação ou corpo novos entram sozinhos na matriz.
- [ ] T4b.9 Sala: grade animação × corpo em `examples/characters-test-area`, com folha de quadros por animação e print por câmera (§5).

## Fase 4c — Interação entre personagens (dono, 2026-12-11)
> 🤖 Modelo: `sonnet` (T4c.1 é 🧠)

- [ ] T4c.1 🧠 Desenho: interação como contato entre dois corpos com anatomias diferentes: pontos de contato anatômicos nos dois (mão ↔ ombro, mão ↔ mão, braço ↔ tronco),
      resolvidos pelas duas cadeias ao mesmo tempo, com papéis (quem conduz, quem cede), peso e força de cada um, e equilíbrio dos dois. Levantar antes o que existe: empurrão do
      `game-player`, agarrão e mordida dos zumbis, `game-crowd` (esbarrão, queda), `game-stories` (§1).
- [ ] T4c.2 Empurrar e ser empurrado; esbarrar; segurar e ser segurado (agarrão do zumbi, soltar-se).
- [ ] T4c.3 Golpe que acerta outro corpo: o contato para onde acertou (a arma não atravessa), quem apanha reage pela zona (T4.3), quem bate sente o impacto.
- [ ] T4c.4 Entregar e receber item; ajudar a levantar; carregar ou arrastar um corpo (ferido, cadáver).
- [ ] T4c.5 Guarda de matriz: toda interação × pares de corpos dos extremos (baixo × alta, magro × gordo, fraco × forte, adulto × criança): as mãos chegam ao ponto de contato
      (ou a interação declara que não alcança), nada atravessa, juntas dentro dos limites, os dois em equilíbrio ou caindo de propósito.
- [ ] T4c.6 Sala: pares de corpos lado a lado em `examples/characters-test-area`, folha de quadros por interação.

## Fase 4d — O corpo e o cenário (dono, 2026-12-11: "se apoiar em paredes, pegar para pular, escalar, esconder...")
> 🤖 Modelo: `sonnet` (T4d.1 é 🧠)

- [ ] T4d.1 🧠 Desenho: o cenário oferece **pontos de apoio** (borda, parapeito, parede, quina, degrau, cobertura baixa e alta) como dado das peças do SDK dono (paredes de
      `game-floorplan-three`, móveis, veículos, terreno), descobertos por consulta e não marcados à mão em cada mapa; o corpo resolve mãos, pés e bacia nesses pontos pela cadeia,
      com as medidas de cada corpo decidindo o que alcança (o baixo não pega a borda que a alta pega; o gordo não passa na fresta). Levantar o que existe (§1).
- [ ] T4d.2 Apoiar-se: mão na parede ao parar perto, encostar de costas ou de ombro, apoiar em mesa ou balcão, cansado ou ferido usa mais apoio.
- [ ] T4d.3 Pegar a borda para pular, subir e passar por cima (muro, janela, capô), pendurar-se e subir, descer pendurado; escalar (escada de mão, grade, parede com apoios).
- [ ] T4d.4 Esconder-se: cobertura baixa e alta (agachado atrás, de lado na quina), espiar por cima e pela quina, deitar atrás de obstáculo, entrar embaixo ou dentro (mesa,
      cama, armário, carro) quando o corpo cabe pelas medidas.
- [ ] T4d.5 Guarda de matriz: cada ação × os corpos dos extremos × as peças do catálogo que oferecem o apoio: mãos e pés no ponto (≤ 2 cm), juntas nos limites, nada atravessa
      a peça, o que não alcança ou não cabe é recusado em vez de esticado. Peça nova com apoio entra sozinha.
- [ ] T4d.6 Sala: pista de obstáculos em `examples/characters-test-area` (muros de várias alturas, janela, quina, mesa, escada), folha de quadros por ação.

## Fase 5 — Fecho
> 🤖 Modelo: `sonnet` (`haiku` para T5.2)

- [ ] T5.1 Regra em `specs/regras/` (corpo e animação: o que todo corpo, junta e clipe novos têm de cumprir) e guarda de entrada no catálogo.
- [ ] T5.1b Catálogo único de animações em `game-characters` e a regra "pessoa só do SDK" no `kit-audit` a zero: toda sala e todo pacote leem o personagem e as animações do SDK.
- [ ] T5.2 README e referência da skill `kit-pessoas-bichos`.
- [ ] T5.3 Medição de quadro com horda na sala, por faixa (AMD incluída).
