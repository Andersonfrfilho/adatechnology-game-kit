# Checklist de ajustes da sala de teste

Defeitos que o dono achou testando à mão. Cada item fecha só com PR mergeado, teste que guarda a classe (não só o caso)
e print em 1ª e 3ª pessoa quando for de animação ou arma na mão. Marque `[x]` e cite o PR.

Legenda: 🔧 em andamento · ⏳ na fila.

## 1. Pistolas e revólveres (prioridade pedida pelo dono)

- [ ] 🔧 Pistolas (Five-seveN, Desert Eagle e todas): a recarga não puxa o ferrolho.
- [ ] 🔧 Pistolas: a recarga é "muito reta"; falta arco natural (inclinar, soltar o carregador, trazer o novo do cinto, encaixar, puxar o ferrolho).
- [ ] 🔧 Revólveres (Colt Python e todos): a mesma mão que segura é a que põe as balas; deve ser a mão de apoio.
- [ ] 🔧 Revólveres: o tambor não mostra as câmaras vazias nem as balas carregadas na recarga.
- [ ] 🔧 Revólveres: o tambor não gira no tiro e o cão não se mexe.
- [ ] 🔧 Revólveres: falta tecla para engatilhar o cão (ação simples).
- [ ] 🔧 Mira no botão direito: não se vê a mira da arma; o polegar some ao mirar (pistolas e revólveres nesta frente).
- [ ] 🔧 Falta botão para guardar a pistola no coldre.

## 2. Outras armas (1ª pessoa)

- [ ] ⏳ Mira no botão direito em todas as outras armas: a mira da arma não aparece.
- [ ] ⏳ Calibre 12 (CBC Pump): som da recarga ruim e diferente (ou é o som da explosão do míssil: confirmar com o dono).
- [ ] ⏳ Calibre 12 (CBC Pump): na recarga as duas mãos somem por um momento.
- [ ] ⏳ Calibre 12: ponto da mira solto no ar.
- [ ] ⏳ CBC Pump e AK: conferir se mostra a arma carregada e o carregador na recarga (G36 e AK-47 o dono confirmou que estão certas, olhando para baixo).
- [ ] ⏳ Lança-foguete (e todos os lançadores): ao mirar para o céu não aparece o rastro do míssil.
- [ ] ⏳ Martelo com o cabo curvado.
- [ ] ⏳ Machado com a lâmina no ar, fora da mão; conferir o cutelo também.
- [ ] ⏳ Faltam ícones de armas na barra (martelo, machado e cutelo aparecem como barra genérica).

## 3. Explosões, fogo e fumaça

- [ ] 🔧 Explodir o carro trava o jogo: tanque explode e o quadro cai a 5–9 fps por ~2,5 s e fica em 14–25 fps por ~25 s (log `test-room-log (1).ndjson`, t = 426 s).
- [ ] ⏳ Míssil na água explode na superfície em vez de entrar.
- [ ] ⏳ Fogo da explosão do míssil dura demais e pisca, alternando por um segundo.
- [ ] ⏳ Som ruim e diferente: confirmar se é da explosão do míssil ou da recarga da calibre 12.
- [ ] ⏳ Fogo e fumaça do carro diferentes do fogo e da fumaça do MDF (devem seguir o mesmo SDK, variando por material).
- [ ] ⏳ Estante queimada deixa círculos pretos redondos e chapados no chão.

## 4. Veículos (Sedã médio e conferir a frota)

- [ ] ⏳ Entrar no carro não funcionou.
- [ ] ⏳ Porta com camadas sobrepostas; lateral interna da porta feia.
- [ ] ⏳ Curva do para-lama do pneu com cor cinza na frente.
- [ ] ⏳ Vidro traseiro curvado errado; para-brisa da frente com partes transparentes e borrachas cruzando o vidro.
- [ ] ⏳ Porta-malas com uma peça no meio do vão.
- [ ] ⏳ Rodas aparecendo dentro, no banco de trás.
- [ ] ⏳ Para-choque traseiro oco, mostrando a lateral.
- [ ] ⏳ Antena do rádio solta no ar.
- [ ] ⏳ Engate e peças do para-choque traseiro mal encaixados.

## 5. Cidade e objetos

- [ ] ⏳ Poste: ao ser destruído, a parte de cima com a luminária fica flutuando no ar; marcas de tiro e lascas parecem manchas chapadas; peças (isoladores azuis, vergalhão) soltas no chão; fio pendurado sem ligação.
- [ ] ⏳ Máquina de lavar: não faz barulho nem animação de lavar.
- [ ] ⏳ Máquina de lavar: a porta não tem profundidade (aro e vidro chapados, abertura com bordas erradas).
