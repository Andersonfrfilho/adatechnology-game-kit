import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const bodyOf = (stature: number, sex: 'male' | 'female'): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
const [tall, middle, short] = [bodyOf(1.88, 'male'), bodyOf(1.76, 'male'), bodyOf(1.6, 'female')]
/** Of one on its feet against one on its feet; `calf` is of one that crawls. */
const UPRIGHT = [...pure.BITE_SITES, ...pure.SIDE_BITE_SITES, ...pure.BACK_BITE_SITES]
const PAIRS = [['the same stature', middle, middle], ['a tall biter', tall, short], ['a short biter', short, tall]] as const

describe('a bite has its mouth on the skin of what it bites', () => {
  for (const site of [...UPRIGHT, 'calf'] as const) {
    for (const [name, biter, victim] of PAIRS) {
      it(`${site}, ${name}: the mouth on it, the faces out of each other`, () => {
        for (const side of ['L', 'R'] as const) {
          const started = performance.now()
          const hold = pure.biteHoldOf(biter, victim, site, side, site === 'calf')
          if (process.env.SHOW) console.log('B', site, side, name, 'miss', (hold.misses * 100).toFixed(1), 'heads', (hold.heads * 100).toFixed(1), 'pushes', hold.pushes.map((one) => one.toFixed(2)).join('/'), 'at', hold.left.toFixed(2), hold.ahead.toFixed(2), `${(performance.now() - started).toFixed(0)} ms`)
          expect(hold.misses).toBeLessThan(0.02)
          expect(hold.heads).toBeLessThan(0.015)
        }
      })
    }
  }
})

describe('the hands that hold it are closed on it', () => {
  const HOLDS = [...UPRIGHT.map((site) => [site, false] as const), ['leg', true] as const, ['calf', true] as const]
  for (const [site, isLying] of HOLDS) {
    for (const [name, biter, victim] of PAIRS) {
      it(`${site}${isLying ? ', lying' : ''}, ${name}: both palms on the limb and the fingers round it`, () => {
        for (const side of ['L', 'R'] as const) {
          const hold = pure.biteHoldOf(biter, victim, site, side, isLying)
          // round the back of the neck's one the other arm lies across it, with nothing to close on
          expect(hold.grips).toHaveLength(site === 'neck_side' ? 1 : 2)
          for (const gap of hold.grips) expect(gap).toBeLessThan(0.02)
          for (const hand of hold.holds) {
            const bent = ['MCP', 'PIP', 'DIP'].reduce((sum, joint) => sum + hold.biter[pure.poseSlot(biter, `middle${joint}${hand}`, 'flexion')]!, 0)
            if (process.env.SHOW) console.log('G', site, isLying, name, side, hand, 'fingers', bent.toFixed(0), 'forearm', hold.biter[pure.poseSlot(biter, `forearm${hand}`, 'pronation')]!.toFixed(0))
            expect(bent).toBeGreaterThan(45)
          }
        }
      })
    }
  }
})

describe('a hand that has hold keeps it while the body bites', () => {
  for (const [name, biter, victim] of PAIRS) {
    it(`${name}: the wrist does not leave its place, the arm keeps its bones and its elbow its bend`, () => {
      const at = (pose: pure.MixablePose, joint: string): readonly number[] => [0, 1, 2].map((n) => pose.position[biter.index.get(joint)! * 3 + n]!)
      const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((one, n) => one - b[n]!))
      let worst = 0
      for (const site of [...UPRIGHT, 'calf'] as const) {
        const hold = pure.biteHoldOf(biter, victim, site, 'L', site === 'calf')
        const { strain, lunge, chew, tear } = pure.biteFramesOf(biter, hold)
        const [upper, fore] = [apart(at(chew[0]!, 'shoulderL'), at(chew[0]!, 'elbowL')), apart(at(chew[0]!, 'elbowL'), at(chew[0]!, 'wristL'))]
        for (const hand of hold.holds) {
          const all = [strain, lunge, chew, tear].flatMap((frames) => frames.flatMap((frame, n) => {
            // as it is drawn: between two frames the body is mixed by its angles
            if (n === 0) return [frame]
            const between = pure.createMixablePose(biter)
            pure.mixPoses(biter, frames[n - 1]!, frame, 0.5, between)
            return [between, frame]
          }))
          for (const pose of all) {
            const slid = apart(at(pose, `wrist${hand}`), at(chew[0]!, `wrist${hand}`))
            if (process.env.SHOW && slid > 0.02) console.log('W', site, name, hand, (slid * 100).toFixed(1))
            worst = Math.max(worst, slid)
            expect(apart(at(pose, `shoulder${hand}`), at(pose, `elbow${hand}`))).toBeCloseTo(upper, 6)
            expect(apart(at(pose, `elbow${hand}`), at(pose, `wrist${hand}`))).toBeCloseTo(fore, 6)
          }
        }
      }
      expect(worst).toBeLessThan(0.03)
    })
  }
})

describe('it bites from where it is', () => {
  const FROM = [['front', [...pure.BITE_SITES], false], ['side', [...pure.SIDE_BITE_SITES], false], ['back', [...pure.BACK_BITE_SITES], false], ['front', ['leg'], true], ['back', ['calf'], true]] as const
  it('a hold taken from a side, or from behind, stays on that side of them', () => {
    for (const [from, sites, isLow] of FROM) {
      for (const site of sites) {
        for (const side of ['L', 'R'] as const) {
          for (const [, biter, victim] of PAIRS) {
            const { left, ahead } = pure.biteHoldOf(biter, victim, site, side, isLow)
            if (from === 'back') expect(ahead).toBeLessThan(-0.1)
            else if (from === 'side') expect(left * (side === 'L' ? 1 : -1)).toBeGreaterThan(0.2)
            else expect(ahead).toBeGreaterThan(0.1)
          }
        }
      }
    }
  })
  it('and what is before, beside and behind them is told apart, with its side', () => {
    expect(pure.bitesFrom(0.1, 1)).toMatchObject({ from: 'front', side: 'L' })
    expect(pure.bitesFrom(-1, 0.1)).toMatchObject({ from: 'side', side: 'R', sites: pure.SIDE_BITE_SITES })
    expect(pure.bitesFrom(0.2, -1)).toMatchObject({ from: 'back', side: 'L', sites: ['nape'] })
    expect(pure.bitesFrom(-0.2, -1, true)).toMatchObject({ from: 'back', side: 'R', sites: ['calf'] })
    expect(pure.bitesFrom(0.8, 0.3, true)).toMatchObject({ from: 'front', sites: ['leg'] })
  })
  it('and does the same to the part it is on', () => {
    expect(['neck_side', 'nape', 'calf', 'forearm_side', 'leg'].map((site) => pure.bittenPartOf(site as pure.BiteSite))).toEqual(['neck', 'shoulder', 'leg', 'forearm', 'leg'])
  })
})
