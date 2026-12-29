# 032 — Plano

## Ordem e motivo

Contrato e fontes → bancada → estado do tambor → recarga e ações → mãos → desenho → sala.

- O contrato vem primeiro porque animação, mão e som leem dele. Animar antes é refazer quando o manual mostrar outro retém ou outro giro.
- A bancada vem antes das correções: ela dá a lista real de defeitos. A desta spec foi tirada só de leitura.
- O desenho do 29 e do 82 pode correr em paralelo depois da fase 1. Trocar o traçado muda onde a mão fecha, então a T5 fecha rodando a bancada de novo.

## Contrato

Um campo novo `cylinder` no contrato, presente em toda arma de categoria `revolver` e ausente nas pistolas. Forma de partida, fechada na T1.2:

```ts
interface CylinderContract {
  readonly chambers: number
  readonly turns: 'clockwise' | 'counterclockwise' // visto por trás
  readonly latch: 'push' | 'pull'
  readonly ejection: 'full' | 'partial'
  readonly source?: string
}
```

Câmaras e calibres já existem em `firearms.json` (`magazine`, `caliber`, `acceptsCalibers`). O teste cruza os dois; a T1.2 decide se `chambers` precisa
estar no contrato ou se `magazine` basta, para não haver dois donos do mesmo número.

De memória, **a conferir no manual antes de gravar**: Colt puxa o retém para trás e gira no sentido horário; S&W empurra para a frente e gira no
anti-horário; Taurus segue a S&W.

## Onde mexe

| Pacote | Arquivos | O que muda |
|---|---|---|
| `game-weapons` | `handguns.ts`, `reload-stages.ts`, `reload.ts`, `data/firearms.json` | contrato, estágios da recarga bala a bala |
| `game-weapons-three` | `models/revolver*.ts`, `fx/revolver-cylinder.ts`, `fx/sidearm-cylinder.ts`, `fx/sidearm-actions.ts`, `animation/reload-clips.ts`, `data/hand-work.json`, `data/reload-sounds.json` | giro, retém, bala a bala, conferir, desenho |
| `game-characters-three` | `test-area/mannequin-range.ts` | o corpo escolhe a animação pelo tipo de recarga do plano |

## Riscos

| Risco | O que fazer |
|---|---|
| Manual não achado ou sem o dado | O campo fica na lista de pendentes; nunca inventar fonte |
| Foto sem licença utilizável | Manter o traçado atual e registrar em `evidence.md` |
| Golden exato muda com o giro ou o desenho | Regravar só o que a tarefa muda de propósito, com Node 22, listado no PR |
| Bala a bala leva 1 s por câmara (7 no 686) | Interromper a recarga deixa no tambor o que já entrou; a T4.2 testa |
| Custo de desenho sobe com balas soltas | Reusar geometria; `shapes-bench --cost-check` |

## Gates de toda tarefa

`pnpm build && pnpm typecheck && pnpm --filter '*game-weapons*' test && pnpm lint`, um commit por tarefa, evidência em `evidence.md`.
Tarefa visual fecha também com print das duas câmeras, aberto e lido.

## Decisão da T1.2 (27/12/2026, substitui a "forma de partida" acima)

```ts
export type CylinderFact = 'chambers' | 'calibers' | 'turns' | 'latch' | 'ejection'
export interface CylinderContract {
  readonly turns: 'clockwise' | 'counterclockwise' // visto por trás
  readonly latch: 'push' | 'pull'
  readonly ejection: 'full' | 'partial'
  /** URL e página, por dado; ausente = pendente. */
  readonly sources: Readonly<Partial<Record<CylinderFact, string>>>
}
// HandgunContract: readonly cylinder: CylinderContract | null  (não nulo se e só se category === 'revolver')
```

- Fica em `game-weapons/src/handguns.ts`, exportado no `index.ts`.
- **Donos:** câmaras = `action.magazine` (sai o `chambers` de `models/revolver.ts`, `models.json` e o `?? 6` de `models/index.ts`); calibres = `caliber` + `acceptsCalibers`
  (entra `38spl` no `colt_python` e no `revolver_357`; `.44 Special` não existe em `calibers.json` e fica fora).

| Arma | turns | latch | ejection | Com fonte |
|---|---|---|---|---|
| `sw_686` | counterclockwise | push | partial | latch, calibers |
| `sw_model_29` | counterclockwise | push | partial | chambers, latch, calibers |
| `colt_python` | clockwise | pull | partial | chambers, latch, calibers |
| `taurus_82` | counterclockwise | push | partial | chambers, latch, calibers |
| `revolver_357` | como o 686 | como o 686 | como o 686 | genérico, sem fonte |
| `revolver_38` | como o 82 | como o 82 | como o 82 | genérico, sem fonte |

- Pendentes, comparados por igualdade no teste: `turns` e `ejection` dos quatro de marca, e `sw_686.chambers`.
- `partial` descreve o desenho atual (curso de 24 mm), não é fato do fabricante. O giro da S&W e da Taurus é o de memória; o da Colt tem fonte sem ponto de vista.
- **686 com 7 câmaras:** mantido (decisão anterior do dono, travada em `gallery-models.test.ts`). A página lida é a do 686 de 6, então não serve de fonte para as câmaras.
- **Causa raiz para a T3.2:** há duas fórmulas de giro em sentidos opostos (`fx/revolver-cylinder.ts:22`, usada pelo `viewmodel.ts`, e `fx/sidearm-fire.ts:92`,
  usada pelo `firearm-in-hand.ts`). A T3.2 deixa uma só, que lê `turns`; no sentido horário espelha também a posição das câmaras em `models/revolver-cylinder.ts`,
  senão a ordem de tiro quebra. Ajustar `handgun-actions.test.ts` e `handgun-hammer.test.ts`.
