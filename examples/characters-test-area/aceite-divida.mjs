// The known debt of the acceptance round of the blows (`aceite-golpes.mjs`): `aceite-divida.json` has, by case and criterion, how far past the round's own limit it was measured. The limits never change here:
// a criterion past its limit fails the round, unless it is in the file and no worse than it was (`FOLGA`). The file only goes down: a debt paid or made smaller is written with ACEITE_DIVIDA=descer.

/** How much worse than the file a measure may read before it is a step back: millimetres of depth, points of the picture; a punch that does not land has none. @type {Readonly<Record<string, number>>} */
export const FOLGA = { atravessaAlvo: 5, atravessaProprio: 5, troncoNaTela: 2 }

/** @typedef {Record<string, Record<string, number>>} Divida the measure by case and criterion */
/** @typedef {{ caso: string, estado: string, falhas: readonly string[], medidas?: Record<string, number> }} Lido */

/**
 * The round against the file: `reprova` has what fails it, `divida` what is known and no worse, `desce` what may come down.
 * @param {readonly Lido[]} lidos @param {Divida} divida @param {boolean} [inteira] every case of the round was played: a debt of a case that is no more is an error too
 */
export const conferir = (lidos, divida, inteira = false) => {
  /** @type {string[]} */
  const reprova = []
  /** @type {string[]} */
  const conhecida = []
  /** @type {string[]} */
  const desce = []
  for (const { caso, estado, falhas, medidas = {} } of lidos) {
    if (estado === 'AINDA NAO LIGADO') continue
    // nothing was measured there: never a pass
    if (estado !== 'PASSOU' && estado !== 'FALHOU') {
      reprova.push(`${caso}: ${estado}`)
      continue
    }
    const devida = divida[caso] ?? {}
    for (const criterio of falhas) {
      const medida = medidas[criterio] ?? Infinity
      const antes = devida[criterio]
      if (antes === undefined) reprova.push(`${caso}: ${criterio} ${medida}, fora da divida`)
      else if (medida > antes + (FOLGA[criterio] ?? 0)) reprova.push(`${caso}: ${criterio} piorou, ${medida} (era ${antes})`)
      else conhecida.push(`${caso}: ${criterio} ${medida} (${antes} no arquivo)`)
      if (antes !== undefined && medida < antes) desce.push(`${caso}: ${criterio} ${antes} -> ${medida}`)
    }
    for (const criterio of Object.keys(devida)) if (!falhas.includes(criterio)) desce.push(`${caso}: ${criterio} ${devida[criterio]} -> paga`)
  }
  if (inteira) for (const caso of Object.keys(divida)) if (!lidos.some((lido) => lido.caso === caso)) reprova.push(`${caso}: na divida e fora da rodada`)
  return { reprova, divida: conhecida, desce }
}

/** The file with what was measured lower, and without what was paid: nothing goes up and nothing comes in. @param {readonly Lido[]} lidos @param {Divida} divida @returns {Divida} */
export const descer = (lidos, divida) => {
  /** @type {Divida} */
  const nova = {}
  for (const [caso, devida] of Object.entries(divida)) {
    const lido = lidos.find((one) => one.caso === caso && (one.estado === 'PASSOU' || one.estado === 'FALHOU'))
    const resta = lido ? Object.fromEntries(Object.entries(devida).filter(([criterio]) => lido.falhas.includes(criterio)).map(([criterio, antes]) => [criterio, Math.min(antes, lido.medidas?.[criterio] ?? antes)])) : devida
    if (Object.keys(resta).length > 0) nova[caso] = resta
  }
  return nova
}
