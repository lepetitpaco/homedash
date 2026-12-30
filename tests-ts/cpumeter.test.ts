import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const { cpuMeter, processKind } = createRequire(import.meta.url)('../desktop/cpumeter.js')

/** Un processus tel que app.getAppMetrics() le rend. */
const proc = (pid: number, total: number, born = 0, extra: object = {}) => ({
  pid,
  creationTime: born,
  type: 'Tab',
  cpu: { cumulativeCPUUsage: total, percentCPUUsage: 99 },
  ...extra,
})

describe('CPU des processus (journal de performance)', () => {
  it('moyenne depuis la lecture précédente du même lecteur, divisée par les cœurs', () => {
    const sample = cpuMeter(4)
    const spike = cpuMeter(4)
    sample([proc(1, 10)], 100_000)
    // Un autre lecteur passe juste avant : il ne raccourcit pas la fenêtre du premier.
    spike([proc(1, 69)], 399_990)
    expect(sample([proc(1, 70)], 400_000).get(1)).toBeCloseTo(5) // 60 s de CPU en 300 s sur 4 cœurs
  })
  it('processus nouveau : depuis sa naissance, ou dans la fenêtre en cours', () => {
    const read = cpuMeter(1)
    expect(read([proc(1, 5, 50_000)], 100_000).get(1)).toBeCloseTo(10)
    expect(read([proc(2, 3, 190_000)], 200_000).get(2)).toBeCloseTo(3)
  })
  it('veille : la moyenne diluée est écartée, la suivante est juste', () => {
    const read = cpuMeter(1, 450_000)
    read([proc(1, 10)], 100_000)
    expect(read([proc(1, 40)], 4_000_000)).toBeNull()
    expect(read([proc(1, 70)], 4_300_000).get(1)).toBeCloseTo(10)
  })
  it('repères reposés au réveil ; pas de moyenne sur deux lectures coup sur coup', () => {
    const read = cpuMeter(1, 450_000)
    read([proc(1, 10)], 100_000)
    read.rebase([proc(1, 40)], 4_000_000)
    expect(read([proc(1, 41)], 4_000_010)).toBeNull()
    expect(read([proc(1, 70)], 4_300_000).get(1)).toBeCloseTo(10)
  })
  it('un pid repris par un autre processus repart de zéro', () => {
    const read = cpuMeter(1)
    read([proc(1, 500, 0)], 100_000)
    expect(read([proc(1, 10, 150_000)], 200_000).get(1)).toBeCloseTo(10)
  })
  it('sans temps cumulé, la mesure d’Electron', () => {
    const m = { pid: 1, creationTime: 0, cpu: { percentCPUUsage: 7 } }
    expect(cpuMeter(8)([m], 1000).get(1)).toBe(7)
  })
  it('range chaque processus dans une famille', () => {
    const ctx = { page: 10, guests: new Map([[20, 1]]), server: 'homedash-server' }
    const kind = (pid: number, type: string, name?: string) => processKind({ pid, type, name }, ctx)
    expect([
      kind(1, 'Browser'),
      kind(2, 'GPU'),
      kind(3, 'Utility', 'homedash-server'),
      kind(4, 'Utility', 'Network Service'),
      kind(10, 'Tab'),
      kind(20, 'Tab'),
      kind(30, 'Tab'),
      kind(40, 'Zygote'),
    ]).toEqual(['main', 'gpu', 'server', 'utility', 'page', 'sites', 'frames', 'other'])
  })
})
