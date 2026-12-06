/**
 * 接水换桶·响铃工作台 —— 纯领域计算
 *
 * 课堂模拟接水：每桶容量默认 10 升。读尺记录的是「自开接起的累计水量」，
 * 每条读数带 ±errorLiters 的读尺误差带。一次读尺可能同时跨过若干个
 * 十升桶阈值，提醒按桶号从小到大依次报出。
 *
 * 关键锚点（预置样例、默认参数）：
 *   第 6 分钟读数 10 升 ± 1 → 累计 9–11 升，第 1 桶第一次「可能」满桶；
 *   第 8 分钟读数 11 升 ± 1 → 误差带下缘恰好 10 升，下限才到十升。
 */

export const STORAGE_KEY = 'bucket-bell-workbench:v1'
export const CAPACITY_DEFAULT = 10
export const ERROR_DEFAULT = 1
export const POSITION_DEFAULT = 0.5
export const MAX_GAP_MINUTES = 5

export type ReadingKind = 'routine' | 'supplement'

export interface Reading {
  id: string
  /** 从开接起经过的分钟数 */
  minute: number
  /** 读尺得到的累计水量（升，中央值） */
  liters: number
  /** routine=常规读尺；supplement=补读 */
  kind: ReadingKind
  note: string
  /** 录入时间 ISO 字符串 */
  createdAt: string
}

export interface BellSettings {
  /** 每桶容量（升），十升换一桶 */
  capacity: number
  /** 读尺误差（±升） */
  errorLiters: number
  /**
   * 响铃位置 0..1：在「最早可能满桶时刻」与「下限达满时刻」之间取值。
   * 0 = 赶早防溢端（可能换早）；1 = 尽量装足端（可能换晚/溢水）；0.5 = 折中。
   */
  position: number
}

export type Verdict = 'early' | 'balanced' | 'late' | 'jump'

export interface BandPoint {
  minute: number
  liters: number
  low: number
  high: number
  readingId: string
  kind: ReadingKind
  note: string
}

export interface CrossingWindow {
  bucket: number
  threshold: number
  /** 上界首次达到阈值的读尺时刻（最早可能满桶） */
  earliestMinute: number | null
  /** 下界首次达到阈值的读尺时刻（下限保证满桶） */
  latestMinute: number | null
  earliest: BandPoint | null
  latest: BandPoint | null
  /** 按当前响铃位置算出的响铃时刻（分钟，保留一位小数） */
  bellMinute: number | null
  position: number
  verdict: Verdict
  /** 短标签，如「可能换早」 */
  verdictLabel: string
  /** 给学员/老师的完整说明 */
  riskText: string
}

export interface FrozenEvidence {
  capacity: number
  errorLiters: number
  threshold: number
  position: number
  bellMinute: number | null
  verdict: Verdict
  verdictLabel: string
  earliestReadingId: string | null
  earliestMinute: number | null
  earliestLiters: number | null
  earliestLow: number | null
  earliestHigh: number | null
  latestReadingId: string | null
  latestMinute: number | null
  latestLiters: number | null
  latestLow: number | null
  latestHigh: number | null
}

export interface Confirmation {
  bucket: number
  /** 确认换桶的墙钟时间 */
  confirmedAt: string
  /** 确认当时的水量依据快照，之后重算也不覆盖 */
  basis: FrozenEvidence
}

export interface RecomputeLog {
  at: string
  readingCount: number
  note: string
}

export interface WorkbenchState {
  readings: Reading[]
  settings: BellSettings
  /** 以桶号为键；重复确认同一桶不会产生第二条记录 */
  confirmations: Record<number, Confirmation>
  recomputes: RecomputeLog[]
  seededAt: string
}

export interface Reminder extends CrossingWindow {
  status: 'pending' | 'confirmed'
  confirmation: Confirmation | null
}

export interface ReadingSpanInfo {
  reading: Reading
  low: number
  high: number
  /** 相对上一条读尺，本次新跨过的桶号（按上一条上界 < 阈值 ≤ 本次上界） */
  crossedBuckets: number[]
  /** 与上一条读尺的时间间隔（分钟），首条为 0 */
  gapMinutes: number
  longGap: boolean
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** 数值展示：整数不带小数点，其余最多两位小数 */
export function fmtNum(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(digits))
  return String(rounded)
}

export function minuteLabel(minute: number | null | undefined): string {
  if (minute === null || minute === undefined || !Number.isFinite(minute)) return '—'
  return `第${fmtNum(minute)}分钟`
}

export function litersLabel(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${fmtNum(value)}升`
}

export function rangeLabel(low: number, high: number): string {
  return `${fmtNum(low)}–${fmtNum(high)}升`
}

export function bandOf(liters: number, errorLiters: number): { low: number; high: number } {
  const e = Math.max(0, errorLiters)
  return { low: Math.max(0, liters - e), high: liters + e }
}

export function sortReadings(readings: Reading[]): Reading[] {
  return [...readings].sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute
    return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  })
}

export function toBandPoints(readings: Reading[], settings: BellSettings): BandPoint[] {
  return sortReadings(readings).map((reading) => {
    const band = bandOf(reading.liters, settings.errorLiters)
    return {
      minute: reading.minute,
      liters: reading.liters,
      low: band.low,
      high: band.high,
      readingId: reading.id,
      kind: reading.kind,
      note: reading.note,
    }
  })
}

function roundMinute(value: number): number {
  return Math.round(value * 10) / 10
}

function describeVerdict(
  threshold: number,
  position: number,
  earliest: BandPoint | null,
  latest: BandPoint | null,
  bellMinute: number | null,
): { verdict: Verdict; verdictLabel: string; riskText: string } {
  if (!earliest || bellMinute === null) {
    return {
      verdict: 'balanced',
      verdictLabel: '等待读尺',
      riskText: '还没有读尺的误差上界跨过该桶阈值，暂不能确定响铃时机。',
    }
  }
  const eMin = earliest.minute
  const lMin = latest ? latest.minute : eMin
  const windowWidth = lMin - eMin

  // 一次读尺直接跨过整段窗口（最早与下限同时过阈，常见于长间隔补读）
  if (windowWidth <= 1e-9) {
    return {
      verdict: 'jump',
      verdictLabel: '读尺跨桶',
      riskText: `第${fmtNum(eMin)}分钟的读尺误差带同时越过${fmtNum(threshold)}升阈值（下界${fmtNum(latest?.low ?? earliest.low)}升、上界${fmtNum(earliest.high)}升），一次跨过该桶；两次读尺之间未采样，实际满桶可能更早，听铃后应立即换桶。`,
    }
  }

  if (position <= 0.02) {
    return {
      verdict: 'early',
      verdictLabel: '可能换早',
      riskText: `响铃定在最早可能满桶的${minuteLabel(eMin)}。此刻误差带下缘只有${fmtNum(earliest.low)}升，可能还没装到${fmtNum(threshold)}升；为赶在溢水前提醒而提前响铃，学员可能在桶未装足时换早。`,
    }
  }
  if (position >= 0.98) {
    return {
      verdict: 'late',
      verdictLabel: '可能换晚',
      riskText: `响铃定在下限达满的${minuteLabel(lMin)}：此刻误差带下缘才到${fmtNum(threshold)}升，桶已确定装足；若实际水流偏快、在${minuteLabel(eMin)}前后已满，继续等待可能溢水。`,
    }
  }
  const lean = position < 0.5 ? '略偏早' : position > 0.5 ? '略偏晚' : '居中'
  return {
    verdict: 'balanced',
    verdictLabel: position === 0.5 ? '时机折中' : `窗口内·${lean}`,
    riskText: `响铃${minuteLabel(bellMinute)}落在可能窗口${minuteLabel(eMin)}–${minuteLabel(lMin)}之内：早于下限保证时刻、晚于最早可能时刻，学员听铃即换，可在防溢与装足之间取得平衡。`,
  }
}

/** 计算单个桶的跨阈窗口与响铃判定（纯函数，不依赖存储） */
export function windowForBucket(
  bucket: number,
  readings: Reading[],
  settings: BellSettings,
): CrossingWindow {
  const capacity = Number.isFinite(settings.capacity) && settings.capacity > 0 ? settings.capacity : CAPACITY_DEFAULT
  const errorLiters = Math.max(0, settings.errorLiters || 0)
  const position = clamp(Number.isFinite(settings.position) ? settings.position : POSITION_DEFAULT, 0, 1)
  const threshold = bucket * capacity
  const points = toBandPoints(readings, { ...settings, capacity, errorLiters })

  let earliest: BandPoint | null = null
  let latest: BandPoint | null = null
  for (const point of points) {
    if (!earliest && point.high + 1e-9 >= threshold) earliest = point
    if (!latest && point.low + 1e-9 >= threshold) latest = point
  }

  let bellMinute: number | null = null
  if (earliest) {
    const eMin = earliest.minute
    const lMin = latest ? latest.minute : eMin
    bellMinute = roundMinute(eMin + position * (lMin - eMin))
  }

  const described = describeVerdict(threshold, position, earliest, latest, bellMinute)
  return {
    bucket,
    threshold,
    earliestMinute: earliest ? earliest.minute : null,
    latestMinute: latest ? latest.minute : null,
    earliest,
    latest,
    bellMinute,
    position,
    ...described,
  }
}

/** 当前读尺（含误差上界）最多已经可能跨过的桶号 */
export function maxCrossedBucket(readings: Reading[], settings: BellSettings): number {
  const capacity = settings.capacity > 0 ? settings.capacity : CAPACITY_DEFAULT
  let max = 0
  for (const point of toBandPoints(readings, settings)) {
    const k = Math.floor((point.high + 1e-9) / capacity)
    if (k > max) max = k
  }
  return Math.max(0, max)
}

/** 生成按桶号升序的提醒队列；已确认桶携带冻结依据 */
export function buildReminders(state: WorkbenchState): Reminder[] {
  const maxBucket = maxCrossedBucket(state.readings, state.settings)
  const reminders: Reminder[] = []
  for (let bucket = 1; bucket <= maxBucket; bucket += 1) {
    const window = windowForBucket(bucket, state.readings, state.settings)
    const confirmation = state.confirmations[bucket] ?? null
    reminders.push({
      ...window,
      status: confirmation ? 'confirmed' : 'pending',
      confirmation,
    })
  }
  return reminders
}

/** 最早一个尚未确认的桶 —— 主响铃与「接着练」的目标 */
export function nextPendingBucket(reminders: Reminder[]): Reminder | null {
  return reminders.find((item) => item.status === 'pending') ?? null
}

export function lastConfirmedBucket(state: WorkbenchState): number {
  return Object.keys(state.confirmations)
    .map(Number)
    .filter((k) => Number.isInteger(k) && k > 0)
    .reduce((max, k) => Math.max(max, k), 0)
}

/** 把窗口判定冻结成水量依据快照 */
export function freezeBasis(window: CrossingWindow, settings: BellSettings): FrozenEvidence {
  return {
    capacity: settings.capacity,
    errorLiters: settings.errorLiters,
    threshold: window.threshold,
    position: window.position,
    bellMinute: window.bellMinute,
    verdict: window.verdict,
    verdictLabel: window.verdictLabel,
    earliestReadingId: window.earliest?.readingId ?? null,
    earliestMinute: window.earliest?.minute ?? null,
    earliestLiters: window.earliest?.liters ?? null,
    earliestLow: window.earliest?.low ?? null,
    earliestHigh: window.earliest?.high ?? null,
    latestReadingId: window.latest?.readingId ?? null,
    latestMinute: window.latest?.minute ?? null,
    latestLiters: window.latest?.liters ?? null,
    latestLow: window.latest?.low ?? null,
    latestHigh: window.latest?.high ?? null,
  }
}

/** 每条读尺相对前一条新跨过的桶，用于「一次读尺跨过几桶」的标注 */
export function readingSpans(readings: Reading[], settings: BellSettings): ReadingSpanInfo[] {
  const capacity = settings.capacity > 0 ? settings.capacity : CAPACITY_DEFAULT
  const points = toBandPoints(readings, settings)
  return points.map((point, index) => {
    const previous = points[index - 1]
    const crossed: number[] = []
    const referenceHigh = previous ? previous.high : 0
    for (let k = 1; k <= 999; k += 1) {
      const threshold = k * capacity
      if (referenceHigh + 1e-9 < threshold && point.high + 1e-9 >= threshold) crossed.push(k)
      if (threshold > point.high + capacity) break
    }
    const gapMinutes = previous ? roundMinute(point.minute - previous.minute) : 0
    return {
      reading: readings.find((r) => r.id === point.readingId) as Reading,
      low: point.low,
      high: point.high,
      crossedBuckets: crossed,
      gapMinutes,
      longGap: gapMinutes > MAX_GAP_MINUTES,
    }
  })
}

/** 根据目标桶窗口的绝对响铃分钟反推位置（用于数字输入框） */
export function positionFromBellMinute(window: CrossingWindow, minute: number): number {
  if (window.earliestMinute === null) return POSITION_DEFAULT
  const e = window.earliestMinute
  const l = window.latestMinute ?? e
  if (l <= e) return window.position
  return clamp((minute - e) / (l - e), 0, 1)
}

export function createId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}

/** 预置样例：完整覆盖题目给出的锚点与「一次补读跨多桶」 */
export function seedReadings(now = new Date()): Reading[] {
  const iso = (offsetMin: number) => new Date(now.getTime() + offsetMin * 1000).toISOString()
  return [
    { id: 'R00', minute: 0, liters: 0, kind: 'routine', note: '开接前尺面归零；初读是零点，不计入累计水量。', createdAt: iso(-60) },
    { id: 'R02', minute: 2, liters: 3, kind: 'routine', note: '小水流，尺面平稳，眼平读数。', createdAt: iso(-55) },
    { id: 'R04', minute: 4, liters: 6, kind: 'routine', note: '每两分钟一读，读数保留整升。', createdAt: iso(-50) },
    { id: 'R06', minute: 6, liters: 10, kind: 'routine', note: '第六分钟读得累计10升，±1升误差带为9–11升；第1桶第一次可能满。', createdAt: iso(-45) },
    { id: 'R08', minute: 8, liters: 11, kind: 'routine', note: '第八分钟复读11升，误差带下限恰好10升，下限才到十升。', createdAt: iso(-40) },
    { id: 'R10', minute: 10, liters: 14, kind: 'routine', note: '第二桶继续接水。', createdAt: iso(-35) },
    { id: 'R12', minute: 12, liters: 17, kind: 'routine', note: '常规采样到此，之后记录中断。', createdAt: iso(-30) },
    { id: 'R20', minute: 20, liters: 33, kind: 'supplement', note: '缺读8分钟后的补读：误差带32–34升，一次跨过第2、第3桶；长间隔不自行插补。', createdAt: iso(-20) },
    { id: 'R24', minute: 24, liters: 41, kind: 'supplement', note: '补读复核：误差带40–42升，第4桶下限刚好到40升。', createdAt: iso(-10) },
  ]
}

export function defaultSettings(): BellSettings {
  return { capacity: CAPACITY_DEFAULT, errorLiters: ERROR_DEFAULT, position: POSITION_DEFAULT }
}

export function seedState(): WorkbenchState {
  return {
    readings: seedReadings(),
    settings: defaultSettings(),
    confirmations: {},
    recomputes: [],
    seededAt: new Date().toISOString(),
  }
}

/** 导出/交接用的完整快照 */
export function buildExport(state: WorkbenchState) {
  const reminders = buildReminders(state)
  return {
    app: '接水换桶·响铃工作台',
    exportedAt: new Date().toISOString(),
    settings: { ...state.settings },
    readings: sortReadings(state.readings),
    reminders: reminders.map((item) => ({
      bucket: item.bucket,
      threshold: item.threshold,
      earliestMinute: item.earliestMinute,
      latestMinute: item.latestMinute,
      bellMinute: item.bellMinute,
      verdict: item.verdict,
      verdictLabel: item.verdictLabel,
      status: item.status,
    })),
    confirmations: Object.values(state.confirmations).sort((a, b) => a.bucket - b.bucket),
    recomputes: state.recomputes,
  }
}
