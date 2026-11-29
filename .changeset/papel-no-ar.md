---
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-test-room': patch
---

A lasca leve (papel, farpa, caco) passa a saber das peças soltas que se mexem. O mundo de destruição é avisado de onde cada peça está antes dos estilhaços
perguntarem o que há embaixo e à frente, e cada peça que andou no passo entra como `movers` do `FragmentSystem`: a lasca dentro da caixa dela mede o chão a
cada passo, o caminho dela é varrido como a peça o vê (o painel do fundo de uma estante que tomba encontra a folha e a leva junto, não passa por ela), a que
dormia ali acorda no mesmo passo, e a que fica sem espaço entre a peça e o que a segura é esmagada e some (`FragmentSystem.crushed` conta). O chão guardado de
uma lasca é medido de novo quando ela anda metade do próprio tamanho, duas lascas na mesma altura sobre o mesmo chão se empilham pela ordem em que nasceram (a mais nova deita na mais antiga, sem face no mesmo plano) e lado a lado no ar não seguram uma à outra, a lasca lenta ainda
encontra o lado do que está de pé, e `surfaceAt` não confunde mais uma folha deitada num tampo com uma lasca nascida dentro dele. A lasca que desce com o centro no fio de algo mais estreito que ela (a folha na lombada de um livro em pé) vira e escorrega para fora, em vez de ficar equilibrada no ar.
