import { reactive } from 'vue'
import {
  STORAGE_KEY,
  buildReminders,
  createId,
  defaultSettings,
  freezeBasis,
  seedState,
  windowForBucket,
  type BellSettings,
  type Confirmation,
  type Reading,
  type ReadingKind,
  type RecomputeLog,
  type WorkbenchState,
} from '../domain/bucket'

export interface ReadingInput {
  minute: number | string
  liters: number | string
  kind: ReadingKind
  note: string
}

export interface ConfirmResult {
  ok: boolean
  duplicate: boolean
  message: string
  confirmation?: Confirmation
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 读取并校验本地状态；任何异常都回落到预置样例（首次打开即装载样例） */
function loadState(): WorkbenchState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return seedState()
    const data: unknown = JSON.parse(raw)
    if (!isRecord(data) || !Array.isArray(data.readings) || !isRecord(data.settings)) return seedState()
    const settingsRaw = data.settings as Partial<BellSettings>
    const settings: BellSettings = {
      capacity: Number.isFinite(Number(settingsRaw.capacity)) && Number(settingsRaw.capacity) > 0
        ? Number(settingsRaw.capacity)
        : defaultSettings().capacity,
      errorLiters: Number.isFinite(Number(settingsRaw.errorLiters)) && Number(settingsRaw.errorLiters) >= 0
        ? Number(settingsRaw.errorLiters)
        : defaultSettings().errorLiters,
      position: Number.isFinite(Number(settingsRaw.position))
        ? Math.min(1, Math.max(0, Number(settingsRaw.position)))
        : defaultSettings().position,
    }
    const readings: Reading[] = (data.readings as unknown[]).filter((row): row is Reading => {
      if (!isRecord(row)) return false
      return typeof row.id === 'string' && Number.isFinite(Number(row.minute)) && Number.isFinite(Number(row.liters))
    }).map((row) => ({
      id: row.id,
      minute: Number(row.minute),
      liters: Number(row.liters),
      kind: row.kind === 'supplement' ? 'supplement' : 'routine',
      note: typeof row.note === 'string' ? row.note : '',
      createdAt: typeof row.createdAt === 'string' ? row.createdAt : new Date().toISOString(),
    }))
    const confirmations: Record<number, Confirmation> = {}
    if (isRecord(data.confirmations)) {
      for (const [key, value] of Object.entries(data.confirmations as Record<string, unknown>)) {
        const bucket = Number(key)
        if (Number.isInteger(bucket) && bucket > 0 && isRecord(value) && isRecord(value.basis)) {
          confirmations[bucket] = value as unknown as Confirmation
        }
      }
    }
    const recomputes: RecomputeLog[] = Array.isArray(data.recomputes)
      ? (data.recomputes as RecomputeLog[]).filter((log) => isRecord(log) && typeof log.at === 'string')
      : []
    return {
      readings,
      settings,
      confirmations,
      recomputes,
      seededAt: typeof data.seededAt === 'string' ? data.seededAt : new Date().toISOString(),
    }
  } catch {
    return seedState()
  }
}

export class WorkbenchController {
  state: WorkbenchState = reactive(loadState()) as WorkbenchState
  /** 最近一次操作的反馈信息（组件用 watch/直接读取均可） */
  notice = reactive({
    text: '首次打开已装载预置读尺与响铃方案：第6分钟累计9–11升，第8分钟下限到10升。',
    tone: 'info' as 'info' | 'good' | 'warn',
    at: Date.now(),
  })

  private persist(): string {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state))
      return ''
    } catch {
      return '浏览器无法保存本次更改，请导出凭证后清理存储空间。'
    }
  }

  notify(text: string, tone: 'info' | 'good' | 'warn' = 'info') {
    this.notice.text = text
    this.notice.tone = tone
    this.notice.at = Date.now()
  }

  /** 新增一条读尺（常规或补读）；返回校验错误，空串表示成功 */
  addReading(input: ReadingInput): string {
    const minute = Number(input.minute)
    const liters = Number(input.liters)
    if (String(input.minute).trim() === '' || !Number.isFinite(minute) || minute < 0 || minute > 100000) {
      return '请填写有效的经过时间（分钟，不小于 0）。'
    }
    if (String(input.liters).trim() === '' || !Number.isFinite(liters) || liters < 0 || liters > 1_000_000) {
      return '请填写有效的累计水量（升，不小于 0）。'
    }
    const reading: Reading = {
      id: createId('R'),
      minute: Math.round(minute * 100) / 100,
      liters: Math.round(liters * 100) / 100,
      kind: input.kind === 'supplement' ? 'supplement' : 'routine',
      note: input.note.trim(),
      createdAt: new Date().toISOString(),
    }
    this.state.readings = [...this.state.readings, reading]
    const error = this.persist()
    if (error) return error
    this.notify(
      reading.kind === 'supplement'
        ? `已登记补读：第${reading.minute}分钟累计${reading.liters}升，可点「按最新读尺重算」刷新响铃队列。`
        : `已登记读尺：第${reading.minute}分钟累计${reading.liters}升。`,
      'good',
    )
    return ''
  }

  deleteReading(id: string) {
    this.state.readings = this.state.readings.filter((reading) => reading.id !== id)
    const error = this.persist()
    if (error) this.notify(error, 'warn')
    else this.notify('已删除该条读尺；已确认换桶的水量依据不受影响。', 'info')
  }

  updateSettings(patch: Partial<BellSettings>) {
    const next: BellSettings = { ...this.state.settings, ...patch }
    if (Number.isFinite(next.capacity)) next.capacity = Math.min(1000, Math.max(0.5, next.capacity))
    if (Number.isFinite(next.errorLiters)) next.errorLiters = Math.min(100, Math.max(0, next.errorLiters))
    if (Number.isFinite(next.position)) next.position = Math.min(1, Math.max(0, next.position))
    this.state.settings = next
    const error = this.persist()
    if (error) this.notify(error, 'warn')
  }

  setPosition(position: number) {
    this.updateSettings({ position })
  }

  /** 以当前下一桶窗口的绝对响铃分钟设置位置（数字框/滑块联动） */
  setBellMinuteForNext(minute: number) {
    const reminders = buildReminders(this.state)
    const target = reminders.find((item) => item.status === 'pending') ?? reminders[0]
    if (!target || target.earliestMinute === null) {
      this.notify('当前还没有可设定响铃时刻的桶，请先录入读尺。', 'warn')
      return
    }
    const e = target.earliestMinute
    const l = target.latestMinute ?? e
    const position = l <= e ? target.position : Math.min(1, Math.max(0, (minute - e) / (l - e)))
    this.updateSettings({ position: Math.round(position * 1000) / 1000 })
  }

  /**
   * 确认某桶换桶。幂等：桶号已确认时原样返回既有记录，
   * 不新增计数、不覆盖当时封存的水量依据（「重试确认不重复计桶」）。
   */
  confirmBucket(bucket: number): ConfirmResult {
    const existing = this.state.confirmations[bucket]
    if (existing) {
      this.notify(`第${bucket}桶此前已确认换桶，本次为重试确认，计桶数不变。`, 'info')
      return {
        ok: true,
        duplicate: true,
        message: `第${bucket}桶已确认，未重复计桶；水量依据仍为确认时的读尺快照。`,
        confirmation: existing,
      }
    }
    const window = windowForBucket(bucket, this.state.readings, this.state.settings)
    if (window.earliestMinute === null) {
      return { ok: false, duplicate: false, message: `第${bucket}桶尚未被读尺跨过，不能确认换桶。` }
    }
    const confirmation: Confirmation = {
      bucket,
      confirmedAt: new Date().toISOString(),
      basis: freezeBasis(window, this.state.settings),
    }
    this.state.confirmations = { ...this.state.confirmations, [bucket]: confirmation }
    const error = this.persist()
    if (error) return { ok: false, duplicate: false, message: error }
    const count = Object.keys(this.state.confirmations).length
    this.notify(`第${bucket}桶换桶已确认，当前共确认 ${count} 桶；该桶水量依据已封存。`, 'good')
    return { ok: true, duplicate: false, message: `第${bucket}桶确认成功，已换桶 ${count} 桶。`, confirmation }
  }

  /** 显式重算：刷新未确认桶的响铃队列，并留一条重算记录 */
  recompute(note = ''): RecomputeLog {
    const log: RecomputeLog = {
      at: new Date().toISOString(),
      readingCount: this.state.readings.length,
      note: note.trim() || '按当前全部读尺与响铃策略重算；已确认桶沿用封存依据。',
    }
    this.state.recomputes = [log, ...this.state.recomputes].slice(0, 30)
    const error = this.persist()
    if (error) this.notify(error, 'warn')
    const reminders = buildReminders(this.state)
    const pending = reminders.filter((item) => item.status === 'pending').length
    this.notify(`重算完成：共 ${this.state.readings.length} 条读尺、${reminders.length} 个跨阈桶，待提醒 ${pending} 桶；已换桶依据保持不变。`, 'good')
    return log
  }

  /** 恢复预置样例并清空确认进度（带确认由调用方处理） */
  resetAll() {
    const fresh = seedState()
    this.state.readings = fresh.readings
    this.state.settings = fresh.settings
    this.state.confirmations = {}
    this.state.recomputes = []
    this.state.seededAt = fresh.seededAt
    const error = this.persist()
    if (error) this.notify(error, 'warn')
    else this.notify('已恢复预置样例，确认进度清空。', 'good')
  }
}

export const workbench = new WorkbenchController()

/** 供自动化校验/调试使用的只读钩子（不影响界面） */
if (typeof window !== 'undefined') {
  ;(window as unknown as { __bucketBell?: unknown }).__bucketBell = {
    getState: () => JSON.parse(JSON.stringify(workbench.state)),
    buildReminders: () => buildReminders(workbench.state),
    workbench,
  }
}
