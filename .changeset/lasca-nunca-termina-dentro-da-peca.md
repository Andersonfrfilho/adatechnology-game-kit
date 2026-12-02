---
'@adatechnology/game-destruction-three': patch
---

Uma lasca nunca termina um passo dentro de uma parte: o caminho que ela fez no passo não atravessa face nenhuma.

- Ao fim de cada passo, o caminho da lasca (de onde estava até onde ficou, e do ponto que cada peça em movimento levou até onde ficou) é varrido contra as faces do mundo. Se atravessa uma, a lasca fica fora dela, a uma distância do tamanho dela, e perde a velocidade que ia para dentro. Antes cada etapa do pouso (a velocidade, o empurrão de uma peça, a descida do vão, o assentamento no chão) se movia por conta própria e podia atravessar uma face que a etapa seguinte não via: a folha de um livro passava por uma prateleira de 2 cm, ficava dentro do livro que caía ou parada no ar.
- Uma lasca apertada entre a face que veio por cima e o que a sustenta, sem folga, é esmagada e some (como já era sob uma peça), em vez de ficar dentro delas. A altura do que a sustenta passa a ser lida do ponto mais alto do passo da lasca: lida de dentro do topo em que foi apertada, o topo contava como a parte em que ela nasceu e o chão lido era o de baixo.
- Uma lasca que o piso empurra para baixo mais de 1 m/s (uma peça caiu sobre ela) é varrida na descida também, mesmo apoiada.
- O raio que a lasca lança usa o raio do mundo sem alocar (`raycastInto`), para o passo a mais não custar quadros.
- Uma lasca em pé sobre uma aresta estreita (o topo de um trilho, a borda de uma tábua) com uma parede do lado para onde a aresta a manda, antes era empurrada contra a parede e girava para sempre, andando ao longo da aresta (o sofá grande quebrado levou mais de 8 s para parar). Agora ela tomba para o outro lado da aresta (no máximo 4 viradas; entre duas paredes segue a regra do vão).
- Uma lasca encunhada num vão só dorme se o que a sustenta ainda está sob ela (a mesma leitura que depois a acorda); presa só pelos lados (um canto num degrau, o meio no ar), ela solta a cunha e desce.
- Nenhum quadro a mais aloca: o raio do passo reaproveita os vetores, e o passo no ar que o `hitWall` já varreu inteiro, sem outro deslocamento, não varre de novo.
