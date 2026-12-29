import type * as THREE_NS from 'three'
import type { RifleContext } from './rifle-context'
import { drawStock870, holdOf870, stockSwivel870 } from './stock-870'
import { drawStockCbc, holdOfCbc, stockSwivelCbc } from './stock-cbc'
import { drawStockMossberg, holdOfMossberg, stockSwivelMossberg } from './stock-mossberg'
import type { ModelOptions, StockHold, StockStyle } from './types'

/** The stock and finish a gun is born with. */
export const factoryStock = (o: ModelOptions): StockStyle => ({ grip: o.cabo ?? 'pistol', finish: o.finish ?? 'synthetic' })

/** A pump gun's own stock: how it is drawn, where the body takes it and where its rear swivel is. */
interface PumpStock {
  draw(context: RifleContext, parent: THREE_NS.Object3D): void
  hold(context: RifleContext): StockHold
  swivel(context: RifleContext): [number, number, number]
}

const PUMP_STOCKS: Readonly<Partial<Record<string, PumpStock>>> = {
  r870: {
    draw: (context, parent) => void drawStock870(context, parent, factoryStock(context.options)),
    hold: (context) => holdOf870(context, factoryStock(context.options).grip),
    swivel: (context) => stockSwivel870(factoryStock(context.options), context.receiverStart),
  },
  mossberg: {
    draw: (context, parent) => drawStockMossberg(context, parent, factoryStock(context.options).finish),
    hold: (context) => holdOfMossberg(context.receiverStart),
    swivel: (context) => stockSwivelMossberg(context.receiverStart),
  },
  cbc: { draw: drawStockCbc, hold: holdOfCbc, swivel: stockSwivelCbc },
}

/** The stock the options name, when it is one of these (`ModelOptions.stock`). */
export const pumpStockOf = (o: ModelOptions): PumpStock | undefined => PUMP_STOCKS[o.stock ?? '']
