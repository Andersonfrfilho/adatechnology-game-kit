import type { TrussBay, TrussLeg, TrussStabilityInput } from '@adatechnology/game-load-path'
import {
  MODULAR_GAP,
  flangedGussetBaseParts,
  type ModularPrimitive,
  type ModularSupportSpec,
  type VoltageClass,
} from '../pole-modular'

const STEEL_COLOR = 0x626870
const DARK_STEEL_COLOR = 0x4b5158
const CONCRETE_COLOR = 0x8a8a84
const CERAMIC_COLOR = 0xd8d4c8

type LatticeTowerConfig = {
  readonly id: string
  readonly voltage: VoltageClass
  readonly height: number
  readonly bays: number
  readonly baseSpread: number
  readonly topSpread: number
  readonly frameTopY: number
  readonly legThickness: number
  readonly armTiers: readonly { readonly y: number; readonly halfSpan: number; readonly thickness: number; readonly depth: number }[]
  readonly insulatorLength: number
  readonly strainInsulators?: boolean
  readonly twinShieldPeaks: boolean
  readonly shieldSpreadX?: number
}

function legPositionAtY(
  y: number,
  yStart: number,
  yEnd: number,
  halfBase: number,
  halfTop: number,
  signX: number,
  signZ: number
): readonly [number, number] {
  const t = Math.max(0, Math.min(1, (y - yStart) / Math.max(0.01, yEnd - yStart)))
  const half = halfBase + (halfTop - halfBase) * t
  return [signX * half, signZ * half]
}

function buildFourLegLatticeCore(
  id: string,
  bays: number,
  baseSpread: number,
  topSpread: number,
  frameTopY: number,
  legThickness: number
): { parts: ModularPrimitive[]; halfAtY: (y: number) => number; bayLegAtY: (y: number, side: 'left' | 'right') => string } {
  const parts: ModularPrimitive[] = []
  const footingH = 0.4
  const footingSize = Math.max(0.55, legThickness * 3.5)
  const halfBase = baseSpread / 2
  const halfTop = topSpread / 2

  // Corner ordering: 0 (-x,-z), 1 (-x,+z), 2 (+x,-z), 3 (+x,+z) so indices 0..1 are same-side (-x).
  const corners: readonly [number, number][] = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ]

  for (let c = 0; c < corners.length; c++) {
    const [sx, sz] = corners[c]!
    parts.push({
      id: `${id}_footing_${c}`,
      kind: 'box',
      center: [sx * halfBase, footingH / 2, sz * halfBase],
      size: [footingSize, footingH, footingSize],
      color: CONCRETE_COLOR,
      role: 'foundation',
      material: 'concrete',
      jointKind: 'mortar',
      anchored: true,
    })
  }

  const yStart = footingH + MODULAR_GAP
  const slotH = (frameTopY - yStart - (bays - 1) * MODULAR_GAP) / bays
  const diagThick = Math.max(0.04, legThickness * 0.42)
  const bayEnds: { readonly yTop: number; readonly bayNum: number }[] = []

  for (let b = 0; b < bays; b++) {
    const bayNum = b + 1
    const yBot = yStart + b * (slotH + MODULAR_GAP)
    const yTop = yBot + slotH
    const yMid = (yBot + yTop) / 2
    bayEnds.push({ yTop, bayNum })

    for (let c = 0; c < corners.length; c++) {
      const [sx, sz] = corners[c]!
      const [xBot, zBot] = legPositionAtY(yBot, yStart, frameTopY, halfBase, halfTop, sx, sz)
      const [xTop, zTop] = legPositionAtY(yTop, yStart, frameTopY, halfBase, halfTop, sx, sz)
      const dx = xTop - xBot
      const dz = zTop - zBot
      const len = Math.hypot(dx, slotH, dz)
      const tiltZ = -Math.atan2(dx, slotH)
      const tiltX = Math.atan2(dz, slotH)

      parts.push({
        id: `${id}_bay_${bayNum}_leg_${c}`,
        kind: 'box',
        center: [(xBot + xTop) / 2, yMid, (zBot + zTop) / 2],
        size: [legThickness, len, legThickness],
        rotation: [tiltX, 0, tiltZ],
        color: STEEL_COLOR,
        role: 'truss',
        material: 'steel',
        jointKind: 'bolt',
        parentId: b === 0 ? `${id}_footing_${c}` : `${id}_bay_${bayNum - 1}_leg_${c}`,
      })
    }

    // Four face diagonals (nz, pz, nx, px) inside the bay
    const [, zBotNeg] = legPositionAtY(yMid, yStart, frameTopY, halfBase, halfTop, 0, -1)
    const [xMidHalf] = legPositionAtY(yMid, yStart, frameTopY, halfBase, halfTop, 1, 0)
    const faceSpan = Math.max(0.3, Math.abs(xMidHalf) * 2 - legThickness - MODULAR_GAP * 2)
    const diagLen = Math.max(0.3, Math.hypot(faceSpan, slotH - MODULAR_GAP * 2))
    const diagAngle = Math.atan2(faceSpan, slotH) * (b % 2 === 0 ? 1 : -1)

    const faces: readonly { readonly center: readonly [number, number, number]; readonly rot: readonly [number, number, number]; readonly parentCorner: number }[] = [
      { center: [0, yMid, zBotNeg], rot: [0, 0, diagAngle], parentCorner: 0 },
      { center: [0, yMid, -zBotNeg], rot: [0, 0, -diagAngle], parentCorner: 1 },
      { center: [-xMidHalf, yMid, 0], rot: [diagAngle, 0, 0], parentCorner: 0 },
      { center: [xMidHalf, yMid, 0], rot: [-diagAngle, 0, 0], parentCorner: 2 },
    ]

    for (let d = 0; d < faces.length; d++) {
      const face = faces[d]!
      parts.push({
        id: `${id}_bay_${bayNum}_diag_${d}`,
        kind: 'box',
        center: face.center,
        size: [diagThick, diagLen, diagThick],
        rotation: face.rot,
        color: DARK_STEEL_COLOR,
        role: 'truss',
        material: 'steel',
        jointKind: 'bolt',
        parentId: `${id}_bay_${bayNum}_leg_${face.parentCorner}`,
      })
    }
  }

  const halfAtY = (y: number): number => {
    const t = Math.max(0, Math.min(1, (y - yStart) / Math.max(0.01, frameTopY - yStart)))
    return halfBase + (halfTop - halfBase) * t
  }

  const bayLegAtY = (y: number, side: 'left' | 'right'): string => {
    const found = bayEnds.find((entry) => y <= entry.yTop + 0.25) ?? bayEnds[bayEnds.length - 1]!
    const corner = side === 'left' ? 0 : 2
    return `${id}_bay_${found.bayNum}_leg_${corner}`
  }

  return { parts, halfAtY, bayLegAtY }
}

function buildStandardLatticeTower(cfg: LatticeTowerConfig): ModularSupportSpec {
  const { parts, halfAtY, bayLegAtY } = buildFourLegLatticeCore(
    cfg.id,
    cfg.bays,
    cfg.baseSpread,
    cfg.topSpread,
    cfg.frameTopY,
    cfg.legThickness
  )

  const mvAttachments: (readonly [number, number, number])[] = []

  for (let tIdx = 0; tIdx < cfg.armTiers.length; tIdx++) {
    const tier = cfg.armTiers[tIdx]!
    const halfBody = halfAtY(tier.y) + cfg.legThickness / 2
    const wingLen = Math.max(0.6, tier.halfSpan - halfBody - MODULAR_GAP)

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? -1 : 1
      const armId = `${cfg.id}_arm_${tIdx + 1}_${side}`
      const armCenterX = sign * (halfBody + MODULAR_GAP + wingLen / 2)
      const tipX = sign * (halfBody + MODULAR_GAP + wingLen - 0.18)

      parts.push({
        id: armId,
        kind: 'box',
        center: [armCenterX, tier.y, 0],
        size: [wingLen, tier.thickness, tier.depth],
        color: STEEL_COLOR,
        role: 'beam',
        material: 'steel',
        jointKind: 'bolt',
        parentId: bayLegAtY(tier.y, side),
      })

      if (cfg.strainInsulators) {
        const insZ = tier.depth / 2 + MODULAR_GAP + cfg.insulatorLength / 2
        parts.push({
          id: `${cfg.id}_ins_${tIdx + 1}_${side}`,
          kind: 'cylinder',
          center: [tipX, tier.y, insZ],
          radiusTop: 0.08,
          radiusBottom: 0.08,
          height: cfg.insulatorLength,
          rotation: [Math.PI / 2, 0, 0],
          segments: 8,
          color: CERAMIC_COLOR,
          role: 'insulator',
          material: 'ceramic',
          jointKind: 'bolt',
          tears: true,
          tag: 'insulator',
          parentId: armId,
        })
        mvAttachments.push([tipX, tier.y, insZ + cfg.insulatorLength / 2])
      } else {
        const insY = tier.y - tier.thickness / 2 - MODULAR_GAP - cfg.insulatorLength / 2
        parts.push({
          id: `${cfg.id}_ins_${tIdx + 1}_${side}`,
          kind: 'cylinder',
          center: [tipX, insY, 0],
          radiusTop: 0.07,
          radiusBottom: 0.07,
          height: cfg.insulatorLength,
          segments: 8,
          color: CERAMIC_COLOR,
          role: 'insulator',
          material: 'ceramic',
          jointKind: 'bolt',
          tears: true,
          tag: 'insulator',
          parentId: armId,
        })
        mvAttachments.push([tipX, insY - cfg.insulatorLength / 2, 0])
      }
    }
  }

  const shieldAttachments: (readonly [number, number, number])[] = []
  const peakHeight = Math.max(1.5, cfg.height - cfg.frameTopY - MODULAR_GAP)

  if (cfg.twinShieldPeaks) {
    const spreadX = cfg.shieldSpreadX ?? Math.max(1.2, cfg.topSpread * 0.9)
    const bridgeH = 0.24
    const bridgeY = cfg.frameTopY + MODULAR_GAP + bridgeH / 2
    parts.push({
      id: `${cfg.id}_shield_bridge`,
      kind: 'box',
      center: [0, bridgeY, 0],
      size: [spreadX * 2 + 0.3, bridgeH, 0.26],
      color: STEEL_COLOR,
      role: 'beam',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${cfg.id}_bay_${cfg.bays}_leg_0`,
    })
    const spireH = Math.max(0.8, cfg.height - (bridgeY + bridgeH / 2 + MODULAR_GAP))
    for (const side of ['left', 'right'] as const) {
      const sx = side === 'left' ? -spreadX : spreadX
      const peakY = bridgeY + bridgeH / 2 + MODULAR_GAP + spireH / 2
      parts.push({
        id: `${cfg.id}_shield_peak_${side}`,
        kind: 'cone',
        center: [sx, peakY, 0],
        radiusTop: 0.04,
        radiusBottom: 0.18,
        height: spireH,
        segments: 4,
        color: STEEL_COLOR,
        role: 'truss',
        material: 'steel',
        jointKind: 'bolt',
        parentId: `${cfg.id}_shield_bridge`,
      })
      shieldAttachments.push([sx, peakY + spireH / 2, 0])
    }
  } else {
    const peakY = cfg.frameTopY + MODULAR_GAP + peakHeight / 2
    parts.push({
      id: `${cfg.id}_shield_peak`,
      kind: 'cone',
      center: [0, peakY, 0],
      radiusTop: 0.04,
      radiusBottom: Math.max(0.28, cfg.topSpread * 0.48),
      height: peakHeight,
      segments: 4,
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${cfg.id}_bay_${cfg.bays}_leg_0`,
    })
    shieldAttachments.push([0, peakY + peakHeight / 2, 0])
  }

  return {
    id: cfg.id,
    category: 'transmission',
    base: 'pad_footing',
    mast: 'lattice_tower',
    bracket: 'crossarm_double',
    height: cfg.height,
    embedment: 0,
    voltage: cfg.voltage,
    truss: {
      bays: cfg.bays,
      baseSpread: cfg.baseSpread,
      topSpread: cfg.topSpread,
      minDiagonals: 1,
    },
    parts,
    attachments: {
      mv: mvAttachments,
      shield: shieldAttachments,
    },
  }
}

function buildPortalGuyedTower(): ModularSupportSpec {
  const id = 'tx_400kv_portal_guyed'
  const height = 32
  const bays = 4
  const span = 14
  const halfSpan = span / 2
  const footingH = 0.45
  const mastTopY = 26.5
  const bridgeH = 1.6
  const legThick = 0.24
  const parts: ModularPrimitive[] = []

  // Two concrete pad footings at [-7, 0] and [7, 0]
  const mastSides: readonly { readonly tag: string; readonly x: number }[] = [
    { tag: 'left', x: -halfSpan },
    { tag: 'right', x: halfSpan },
  ]

  for (let m = 0; m < mastSides.length; m++) {
    const side = mastSides[m]!
    parts.push({
      id: `${id}_footing_${m}`,
      kind: 'box',
      center: [side.x, footingH / 2, 0],
      size: [1.1, footingH, 1.1],
      color: CONCRETE_COLOR,
      role: 'foundation',
      material: 'concrete',
      jointKind: 'mortar',
      anchored: true,
    })
  }

  // Four stacked bays along both portal lattice masts
  const yStart = footingH + MODULAR_GAP
  const slotH = (mastTopY - yStart - (bays - 1) * MODULAR_GAP) / bays
  const diagLen = Math.hypot(0.65, slotH - MODULAR_GAP * 2)

  for (let b = 0; b < bays; b++) {
    const bayNum = b + 1
    const yBot = yStart + b * (slotH + MODULAR_GAP)
    const yMid = yBot + slotH / 2

    for (let m = 0; m < mastSides.length; m++) {
      const side = mastSides[m]!
      const legId = `${id}_bay_${bayNum}_leg_${m}`
      parts.push({
        id: legId,
        kind: 'box',
        center: [side.x, yMid, 0],
        size: [legThick, slotH, legThick],
        color: STEEL_COLOR,
        role: 'truss',
        material: 'steel',
        jointKind: 'bolt',
        parentId: b === 0 ? `${id}_footing_${m}` : `${id}_bay_${bayNum - 1}_leg_${m}`,
      })
      parts.push({
        id: `${id}_bay_${bayNum}_diag_${m}`,
        kind: 'box',
        center: [side.x, yMid, 0.16],
        size: [0.08, diagLen, 0.08],
        rotation: [0, 0, (b % 2 === 0 ? 1 : -1) * 0.22],
        color: DARK_STEEL_COLOR,
        role: 'truss',
        material: 'steel',
        jointKind: 'bolt',
        parentId: legId,
      })
    }
  }

  // Overhead horizontal bridge truss + cantilever arms
  const bridgeBottomY = mastTopY + MODULAR_GAP
  const bridgeCenterY = bridgeBottomY + bridgeH / 2
  const bridgeTopY = bridgeBottomY + bridgeH

  parts.push(
    {
      id: `${id}_bridge_lower_chord`,
      kind: 'box',
      center: [0, bridgeBottomY + 0.14, 0],
      size: [21.6, 0.28, 0.34],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bay_${bays}_leg_0`,
    },
    {
      id: `${id}_bridge_upper_chord`,
      kind: 'box',
      center: [0, bridgeTopY - 0.14, 0],
      size: [16.4, 0.28, 0.34],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bay_${bays}_leg_1`,
    },
    {
      id: `${id}_bridge_web_center`,
      kind: 'box',
      center: [0, bridgeCenterY, 0],
      size: [0.16, bridgeH - 0.56 - MODULAR_GAP * 2, 0.24],
      color: DARK_STEEL_COLOR,
      role: 'beam',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bridge_lower_chord`,
    }
  )

  // Guy wire stays attached to upper masts (equipment tag so ground legs stay strictly the 2 mast footings)
  for (let m = 0; m < mastSides.length; m++) {
    const side = mastSides[m]!
    const sign = side.x < 0 ? -1 : 1
    parts.push({
      id: `${id}_guy_stay_${m}`,
      kind: 'cylinder',
      center: [side.x + sign * 3.2, 13.5, 0],
      radiusTop: 0.03,
      radiusBottom: 0.03,
      height: 26.5,
      rotation: [0, 0, sign * 0.24],
      segments: 6,
      color: DARK_STEEL_COLOR,
      role: 'equipment',
      material: 'steel',
      jointKind: 'tie',
      tag: 'guy_anchor',
      parentId: `${id}_bay_${bays}_leg_${m}`,
    })
  }

  // 3 single-circuit phase suspension insulators + 2 shield peaks
  const insLen = 2.0
  const insY = bridgeBottomY - MODULAR_GAP - insLen / 2
  const phaseXs = [-9.2, 0, 9.2] as const
  const mvAttachments: (readonly [number, number, number])[] = []

  for (let i = 0; i < phaseXs.length; i++) {
    const px = phaseXs[i]!
    parts.push({
      id: `${id}_ins_${i + 1}`,
      kind: 'cylinder',
      center: [px, insY, 0],
      radiusTop: 0.075,
      radiusBottom: 0.075,
      height: insLen,
      segments: 8,
      color: CERAMIC_COLOR,
      role: 'insulator',
      material: 'ceramic',
      jointKind: 'bolt',
      tears: true,
      tag: 'insulator',
      parentId: `${id}_bridge_lower_chord`,
    })
    mvAttachments.push([px, insY - insLen / 2, 0])
  }

  const spireH = height - (bridgeTopY + MODULAR_GAP)
  const shieldAttachments: (readonly [number, number, number])[] = []
  for (let m = 0; m < mastSides.length; m++) {
    const side = mastSides[m]!
    const spireY = bridgeTopY + MODULAR_GAP + spireH / 2
    parts.push({
      id: `${id}_shield_peak_${side.tag}`,
      kind: 'cone',
      center: [side.x, spireY, 0],
      radiusTop: 0.04,
      radiusBottom: 0.2,
      height: spireH,
      segments: 4,
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bridge_upper_chord`,
    })
    shieldAttachments.push([side.x, spireY + spireH / 2, 0])
  }

  return {
    id,
    category: 'transmission',
    base: 'pad_footing',
    mast: 'h_frame_portal',
    bracket: 'h_portal_beam',
    height,
    embedment: 0,
    voltage: '400kV',
    truss: { bays, baseSpread: span, topSpread: span, minDiagonals: 1 },
    parts,
    attachments: {
      mv: mvAttachments,
      shield: shieldAttachments,
    },
  }
}

function buildYDeltaTower(): ModularSupportSpec {
  const id = 'tx_400kv_y_delta'
  const height = 34
  const bays = 4
  const waistY = 21.5
  const bridgeY = 30.2
  const legThick = 0.22
  const { parts } = buildFourLegLatticeCore(id, bays, 3.2, 1.1, waistY, legThick)

  // Y-split upper arms flaring from waist to top corners
  const armHeight = bridgeY - (waistY + MODULAR_GAP)
  const flareSpan = 4.2
  const armLen = Math.hypot(flareSpan, armHeight)
  const armAngle = Math.atan2(flareSpan, armHeight)

  parts.push(
    {
      id: `${id}_y_arm_left`,
      kind: 'box',
      center: [-0.55 - flareSpan / 2, waistY + MODULAR_GAP + armHeight / 2, 0],
      size: [0.34, armLen, 0.34],
      rotation: [0, 0, armAngle],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bay_${bays}_leg_0`,
    },
    {
      id: `${id}_y_arm_right`,
      kind: 'box',
      center: [0.55 + flareSpan / 2, waistY + MODULAR_GAP + armHeight / 2, 0],
      size: [0.34, armLen, 0.34],
      rotation: [0, 0, -armAngle],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bay_${bays}_leg_2`,
    },
    {
      id: `${id}_top_bridge`,
      kind: 'box',
      center: [0, bridgeY + MODULAR_GAP + 0.2, 0],
      size: [12.4, 0.4, 0.42],
      color: STEEL_COLOR,
      role: 'beam',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_y_arm_left`,
    }
  )

  const bridgeBottomY = bridgeY + MODULAR_GAP
  const insLen = 2.1
  const insY = bridgeBottomY - MODULAR_GAP - insLen / 2
  const phaseXs = [-5.4, 0, 5.4] as const
  const mvAttachments: (readonly [number, number, number])[] = []

  for (let i = 0; i < phaseXs.length; i++) {
    const px = phaseXs[i]!
    parts.push({
      id: `${id}_ins_${i + 1}`,
      kind: 'cylinder',
      center: [px, insY, 0],
      radiusTop: 0.075,
      radiusBottom: 0.075,
      height: insLen,
      segments: 8,
      color: CERAMIC_COLOR,
      role: 'insulator',
      material: 'ceramic',
      jointKind: 'bolt',
      tears: true,
      tag: 'insulator',
      parentId: `${id}_top_bridge`,
    })
    mvAttachments.push([px, insY - insLen / 2, 0])
  }

  const bridgeTopY = bridgeY + MODULAR_GAP + 0.4
  const spireH = height - (bridgeTopY + MODULAR_GAP)
  const shieldAttachments: (readonly [number, number, number])[] = []
  for (const side of ['left', 'right'] as const) {
    const sx = side === 'left' ? -4.75 : 4.75
    const spireY = bridgeTopY + MODULAR_GAP + spireH / 2
    parts.push({
      id: `${id}_shield_peak_${side}`,
      kind: 'cone',
      center: [sx, spireY, 0],
      radiusTop: 0.04,
      radiusBottom: 0.18,
      height: spireH,
      segments: 4,
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_top_bridge`,
    })
    shieldAttachments.push([sx, spireY + spireH / 2, 0])
  }

  return {
    id,
    category: 'transmission',
    base: 'pad_footing',
    mast: 'lattice_tower',
    bracket: 'h_portal_beam',
    height,
    embedment: 0,
    voltage: '400kV',
    truss: { bays, baseSpread: 3.2, topSpread: 1.1, minDiagonals: 1 },
    parts,
    attachments: {
      mv: mvAttachments,
      shield: shieldAttachments,
    },
  }
}

function buildMonopoleDoubleTower(): ModularSupportSpec {
  const id = 'tx_400kv_monopole_double'
  const height = 36
  const baseRadius = 0.72
  const topRadius = 0.24
  const baseTopY = 0.02 + MODULAR_GAP
  const mastTopY = 33.5
  const mastHeight = mastTopY - baseTopY

  const parts: ModularPrimitive[] = [
    ...flangedGussetBaseParts({ mastId: `${id}_mast`, baseRadius, color: STEEL_COLOR }),
    {
      id: `${id}_mast`,
      kind: 'cone',
      center: [0, baseTopY + mastHeight / 2, 0],
      radiusTop: topRadius,
      radiusBottom: baseRadius,
      height: mastHeight,
      segments: 12,
      color: STEEL_COLOR,
      role: 'column',
      material: 'steel',
      jointKind: 'weld',
      parentId: 'base_flange',
      thickness: 0.008,
    },
  ]

  const radiusAtY = (y: number): number => {
    const t = Math.max(0, Math.min(1, (y - baseTopY) / mastHeight))
    return baseRadius + (topRadius - baseRadius) * t
  }

  const tiers: readonly { readonly y: number; readonly halfSpan: number }[] = [
    { y: 22.8, halfSpan: 4.4 },
    { y: 27.2, halfSpan: 5.0 },
    { y: 31.6, halfSpan: 4.2 },
  ]
  const insLen = 1.9
  const armThick = 0.26
  const mvAttachments: (readonly [number, number, number])[] = []

  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i]!
    const r = radiusAtY(tier.y)
    const wingLen = tier.halfSpan - r - MODULAR_GAP

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? -1 : 1
      const armId = `${id}_arm_${i + 1}_${side}`
      const armX = sign * (r + MODULAR_GAP + wingLen / 2)
      const tipX = sign * (r + MODULAR_GAP + wingLen - 0.18)

      parts.push({
        id: armId,
        kind: 'box',
        center: [armX, tier.y, 0],
        size: [wingLen, armThick, 0.24],
        color: STEEL_COLOR,
        role: 'beam',
        material: 'steel',
        jointKind: 'bolt',
        parentId: `${id}_mast`,
      })

      const insY = tier.y - armThick / 2 - MODULAR_GAP - insLen / 2
      parts.push({
        id: `${id}_ins_${i + 1}_${side}`,
        kind: 'cylinder',
        center: [tipX, insY, 0],
        radiusTop: 0.07,
        radiusBottom: 0.07,
        height: insLen,
        segments: 8,
        color: CERAMIC_COLOR,
        role: 'insulator',
        material: 'ceramic',
        jointKind: 'bolt',
        tears: true,
        tag: 'insulator',
        parentId: armId,
      })
      mvAttachments.push([tipX, insY - insLen / 2, 0])
    }
  }

  // Top twin shield crossarm + 2 shield peaks
  const shieldArmY = mastTopY + MODULAR_GAP + 0.1
  parts.push({
    id: `${id}_shield_crossarm`,
    kind: 'box',
    center: [0, shieldArmY, 0],
    size: [3.4, 0.2, 0.2],
    color: STEEL_COLOR,
    role: 'beam',
    material: 'steel',
    jointKind: 'bolt',
    parentId: `${id}_mast`,
  })

  const spireH = height - (shieldArmY + 0.1 + MODULAR_GAP)
  const shieldAttachments: (readonly [number, number, number])[] = []
  for (const side of ['left', 'right'] as const) {
    const sx = side === 'left' ? -1.55 : 1.55
    const spireY = shieldArmY + 0.1 + MODULAR_GAP + spireH / 2
    parts.push({
      id: `${id}_shield_peak_${side}`,
      kind: 'cone',
      center: [sx, spireY, 0],
      radiusTop: 0.03,
      radiusBottom: 0.09,
      height: spireH,
      segments: 8,
      color: STEEL_COLOR,
      role: 'beam',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_shield_crossarm`,
    })
    shieldAttachments.push([sx, spireY + spireH / 2, 0])
  }

  return {
    id,
    category: 'transmission',
    base: 'flanged_gusset',
    mast: 'steel_tapered',
    bracket: 'crossarm_double',
    height,
    embedment: 0,
    voltage: '400kV',
    parts,
    attachments: {
      mv: mvAttachments,
      shield: shieldAttachments,
    },
  }
}

function buildCatheadDoubleTower(): ModularSupportSpec {
  const id = 'tx_400kv_cathead_double'
  const height = 38
  const bays = 5
  const waistY = 23.0
  const midFlareY = 29.0
  const crownY = 34.0
  const legThick = 0.24
  const { parts } = buildFourLegLatticeCore(id, bays, 5.0, 1.4, waistY, legThick)

  // V-window cathead frame: lower flare (waist -> midFlare) + upper convergence (midFlare -> crown)
  const lowerH = midFlareY - (waistY + MODULAR_GAP)
  const lowerFlare = 3.5
  const lowerLen = Math.hypot(lowerFlare, lowerH)
  const lowerAngle = Math.atan2(lowerFlare, lowerH)

  const upperH = crownY - (midFlareY + MODULAR_GAP)
  const upperInward = 1.8
  const upperLen = Math.hypot(upperInward, upperH)
  const upperAngle = Math.atan2(upperInward, upperH)

  parts.push(
    {
      id: `${id}_cathead_lower_left`,
      kind: 'box',
      center: [-0.7 - lowerFlare / 2, waistY + MODULAR_GAP + lowerH / 2, 0],
      size: [0.3, lowerLen, 0.3],
      rotation: [0, 0, lowerAngle],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bay_${bays}_leg_0`,
    },
    {
      id: `${id}_cathead_lower_right`,
      kind: 'box',
      center: [0.7 + lowerFlare / 2, waistY + MODULAR_GAP + lowerH / 2, 0],
      size: [0.3, lowerLen, 0.3],
      rotation: [0, 0, -lowerAngle],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_bay_${bays}_leg_2`,
    },
    {
      id: `${id}_cathead_upper_left`,
      kind: 'box',
      center: [-4.2 + upperInward / 2, midFlareY + MODULAR_GAP + upperH / 2, 0],
      size: [0.28, upperLen, 0.28],
      rotation: [0, 0, -upperAngle],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_cathead_lower_left`,
    },
    {
      id: `${id}_cathead_upper_right`,
      kind: 'box',
      center: [4.2 - upperInward / 2, midFlareY + MODULAR_GAP + upperH / 2, 0],
      size: [0.28, upperLen, 0.28],
      rotation: [0, 0, upperAngle],
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_cathead_lower_right`,
    },
    {
      id: `${id}_cathead_crown`,
      kind: 'box',
      center: [0, crownY + MODULAR_GAP + 0.18, 0],
      size: [8.4, 0.36, 0.36],
      color: STEEL_COLOR,
      role: 'beam',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_cathead_upper_left`,
    }
  )

  // Lower & mid side arms + upper crown wings = 6 double-circuit suspension points
  const armDefs: readonly { readonly id: string; readonly center: readonly [number, number, number]; readonly size: readonly [number, number, number]; readonly parentId: string; readonly tipX: number }[] = [
    { id: `${id}_wing_low_left`, center: [-3.65, 24.5, 0], size: [3.8, 0.28, 0.28], parentId: `${id}_cathead_lower_left`, tipX: -5.3 },
    { id: `${id}_wing_low_right`, center: [3.65, 24.5, 0], size: [3.8, 0.28, 0.28], parentId: `${id}_cathead_lower_right`, tipX: 5.3 },
    { id: `${id}_wing_mid_left`, center: [-5.65, midFlareY, 0], size: [2.5, 0.28, 0.28], parentId: `${id}_cathead_lower_left`, tipX: -6.6 },
    { id: `${id}_wing_mid_right`, center: [5.65, midFlareY, 0], size: [2.5, 0.28, 0.28], parentId: `${id}_cathead_lower_right`, tipX: 6.6 },
  ]

  const insLen = 2.0
  const mvAttachments: (readonly [number, number, number])[] = []

  for (const arm of armDefs) {
    parts.push({
      id: arm.id,
      kind: 'box',
      center: arm.center,
      size: arm.size,
      color: STEEL_COLOR,
      role: 'beam',
      material: 'steel',
      jointKind: 'bolt',
      parentId: arm.parentId,
    })
    const insY = arm.center[1] - arm.size[1] / 2 - MODULAR_GAP - insLen / 2
    parts.push({
      id: `${arm.id}_ins`,
      kind: 'cylinder',
      center: [arm.tipX, insY, 0],
      radiusTop: 0.07,
      radiusBottom: 0.07,
      height: insLen,
      segments: 8,
      color: CERAMIC_COLOR,
      role: 'insulator',
      material: 'ceramic',
      jointKind: 'bolt',
      tears: true,
      tag: 'insulator',
      parentId: arm.id,
    })
    mvAttachments.push([arm.tipX, insY - insLen / 2, 0])
  }

  const crownBottomY = crownY + MODULAR_GAP
  for (const side of ['left', 'right'] as const) {
    const tipX = side === 'left' ? -3.8 : 3.8
    const insY = crownBottomY - MODULAR_GAP - insLen / 2
    parts.push({
      id: `${id}_crown_ins_${side}`,
      kind: 'cylinder',
      center: [tipX, insY, 0],
      radiusTop: 0.07,
      radiusBottom: 0.07,
      height: insLen,
      segments: 8,
      color: CERAMIC_COLOR,
      role: 'insulator',
      material: 'ceramic',
      jointKind: 'bolt',
      tears: true,
      tag: 'insulator',
      parentId: `${id}_cathead_crown`,
    })
    mvAttachments.push([tipX, insY - insLen / 2, 0])
  }

  const crownTopY = crownY + MODULAR_GAP + 0.36
  const spireH = height - (crownTopY + MODULAR_GAP)
  const shieldAttachments: (readonly [number, number, number])[] = []
  for (const side of ['left', 'right'] as const) {
    const sx = side === 'left' ? -2.4 : 2.4
    const spireY = crownTopY + MODULAR_GAP + spireH / 2
    parts.push({
      id: `${id}_shield_peak_${side}`,
      kind: 'cone',
      center: [sx, spireY, 0],
      radiusTop: 0.04,
      radiusBottom: 0.18,
      height: spireH,
      segments: 4,
      color: STEEL_COLOR,
      role: 'truss',
      material: 'steel',
      jointKind: 'bolt',
      parentId: `${id}_cathead_crown`,
    })
    shieldAttachments.push([sx, spireY + spireH / 2, 0])
  }

  return {
    id,
    category: 'transmission',
    base: 'pad_footing',
    mast: 'lattice_tower',
    bracket: 'crossarm_double',
    height,
    embedment: 0,
    voltage: '400kV',
    truss: { bays, baseSpread: 5.0, topSpread: 1.4, minDiagonals: 1 },
    parts,
    attachments: {
      mv: mvAttachments,
      shield: shieldAttachments,
    },
  }
}

export function toTrussStabilityInput(spec: ModularSupportSpec): TrussStabilityInput {
  const anchoredFoundations = spec.parts.filter((p) => p.anchored === true && p.role === 'foundation')
  const legParts = anchoredFoundations.length > 0 ? anchoredFoundations : spec.parts.filter((p) => p.anchored === true)

  const legs: TrussLeg[] = legParts.map((p) => ({
    id: p.id,
    at: [p.center[0], p.center[2]] as const,
    anchored: true,
    active: true,
  }))

  const minSupportLegs =
    spec.mast === 'h_frame_portal'
      ? 2
      : spec.mast === 'lattice_tower'
        ? 3
        : spec.mast === 'steel_tapered'
          ? 1
          : Math.min(2, Math.max(1, legs.length))

  const bayCount = spec.truss?.bays ?? 0
  const legIds = legs.map((l) => l.id)
  const bays: TrussBay[] = []

  if (bayCount > 0) {
    for (let b = 1; b <= bayCount; b++) {
      const bayPrefix = `${spec.id}_bay_${b}_`
      const diagIds = spec.parts.filter((p) => p.id.startsWith(`${bayPrefix}diag_`)).map((p) => p.id)
      const bayParts = spec.parts.filter((p) => p.id.startsWith(bayPrefix))
      const bayMaxY =
        bayParts.length > 0
          ? Math.max(...bayParts.map((p) => p.center[1]))
          : (b / bayCount) * spec.height
      const upperParts = spec.parts
        .filter((p) => p.role !== 'foundation' && (p.center[1] > bayMaxY || p.role === 'beam' || p.role === 'insulator'))
        .map((p) => p.id)

      bays.push({
        id: `${spec.id}_bay_${b}`,
        legs: legIds,
        diagonals: diagIds,
        activeDiagonals: [...diagIds],
        minDiagonals: spec.truss?.minDiagonals ?? 1,
        upperParts,
      })
    }
  }

  return {
    legs,
    bays,
    ...(minSupportLegs === 1 ? {} : { centerOfMass: [0, 0] as const }),
    maxUnbracedBays: 2,
    minSupportLegs,
  }
}

export const TRANSMISSION_TOWERS: readonly ModularSupportSpec[] = [
  buildStandardLatticeTower({
    id: 'tx_69kv_double',
    voltage: '69kV',
    height: 20,
    bays: 4,
    baseSpread: 2.2,
    topSpread: 0.7,
    frameTopY: 18.4,
    legThickness: 0.14,
    armTiers: [
      { y: 12.8, halfSpan: 1.9, thickness: 0.16, depth: 0.16 },
      { y: 15.2, halfSpan: 2.2, thickness: 0.16, depth: 0.16 },
      { y: 17.6, halfSpan: 1.8, thickness: 0.16, depth: 0.16 },
    ],
    insulatorLength: 0.9,
    twinShieldPeaks: false,
  }),
  buildStandardLatticeTower({
    id: 'tx_138kv_double',
    voltage: '138kV',
    height: 28,
    bays: 5,
    baseSpread: 3.4,
    topSpread: 1.0,
    frameTopY: 25.6,
    legThickness: 0.18,
    armTiers: [
      { y: 17.8, halfSpan: 2.8, thickness: 0.22, depth: 0.22 },
      { y: 21.2, halfSpan: 3.3, thickness: 0.22, depth: 0.22 },
      { y: 24.6, halfSpan: 2.6, thickness: 0.22, depth: 0.22 },
    ],
    insulatorLength: 1.3,
    twinShieldPeaks: false,
  }),
  buildStandardLatticeTower({
    id: 'tx_230kv_double',
    voltage: '230kV',
    height: 35,
    bays: 6,
    baseSpread: 4.4,
    topSpread: 1.2,
    frameTopY: 32.0,
    legThickness: 0.22,
    armTiers: [
      { y: 21.8, halfSpan: 3.6, thickness: 0.26, depth: 0.26 },
      { y: 26.2, halfSpan: 4.2, thickness: 0.26, depth: 0.26 },
      { y: 30.6, halfSpan: 3.4, thickness: 0.26, depth: 0.26 },
    ],
    insulatorLength: 1.6,
    twinShieldPeaks: false,
  }),
  buildStandardLatticeTower({
    id: 'tx_500kv_double_suspension',
    voltage: '500kV',
    height: 46,
    bays: 7,
    baseSpread: 6.4,
    topSpread: 1.6,
    frameTopY: 41.2,
    legThickness: 0.28,
    armTiers: [
      { y: 28.0, halfSpan: 5.2, thickness: 0.34, depth: 0.34 },
      { y: 33.8, halfSpan: 6.0, thickness: 0.34, depth: 0.34 },
      { y: 39.6, halfSpan: 4.8, thickness: 0.34, depth: 0.34 },
    ],
    insulatorLength: 2.4,
    twinShieldPeaks: true,
    shieldSpreadX: 1.9,
  }),
  buildStandardLatticeTower({
    id: 'tx_500kv_double_strain',
    voltage: '500kV',
    height: 44,
    bays: 7,
    baseSpread: 6.8,
    topSpread: 1.8,
    frameTopY: 39.4,
    legThickness: 0.32,
    armTiers: [
      { y: 26.5, halfSpan: 5.4, thickness: 0.42, depth: 0.48 },
      { y: 32.0, halfSpan: 6.2, thickness: 0.42, depth: 0.48 },
      { y: 37.5, halfSpan: 5.0, thickness: 0.42, depth: 0.48 },
    ],
    insulatorLength: 2.2,
    strainInsulators: true,
    twinShieldPeaks: true,
    shieldSpreadX: 2.0,
  }),
  buildPortalGuyedTower(),
  buildYDeltaTower(),
  buildMonopoleDoubleTower(),
  buildCatheadDoubleTower(),
]
