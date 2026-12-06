<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import BucketCard from '../components/BucketCard.vue'
import ReadingForm from '../components/ReadingForm.vue'
import { workbench } from '../core/workbench'
import { ringBell } from '../core/audio'
import {
  buildReminders,
  minuteLabel,
  type Reminder,
} from '../domain/bucket'

const state = workbench.state
const reminders = computed(() => buildReminders(state))
const pending = computed(() => reminders.value.filter((item) => item.status === 'pending'))
const current = computed<Reminder | null>(() => reminders.value.find((item) => item.status === 'pending') ?? null)
const confirmedCount = computed(() => Object.keys(state.confirmations).length)
const nextBucketLabel = computed(() => current.value?.bucket ?? (Object.keys(state.confirmations).map(Number).reduce((m, k) => Math.max(m, k), 0) + 1))
const progressPct = computed(() => (reminders.value.length ? Math.round((confirmedCount.value / reminders.value.length) * 100) : 0))

const strategies = [
  { key: 'safe', label: '赶早防溢', sub: '起点·可能换早', position: 0, testid: 'bell-strategy-safe' },
  { key: 'balanced', label: '折中居中', sub: '窗口中点', position: 0.5, testid: 'bell-strategy-balanced' },
  { key: 'full', label: '尽量装足', sub: '终点·可能换晚', position: 1, testid: 'bell-strategy-full' },
] as const

const bellMinuteText = ref<string | number>('')
watch(
  () => current.value?.bellMinute,
  (value) => { bellMinuteText.value = value === null || value === undefined ? '' : String(value) },
  { immediate: true },
)
function commitBellMinute() {
  const raw = String(bellMinuteText.value ?? '').trim()
  if (raw !== '' && Number.isFinite(Number(raw))) {
    workbench.setBellMinuteForNext(Number(raw))
  } else {
    bellMinuteText.value = current.value?.bellMinute === null || current.value?.bellMinute === undefined
      ? ''
      : String(current.value.bellMinute)
  }
}

function commitNumber(event: Event, apply: (value: number) => void) {
  const input = event.target as HTMLInputElement
  const value = Number(input.value)
  if (input.value.trim() !== '' && Number.isFinite(value)) apply(value)
  else input.value = String(Number((input as HTMLInputElement).dataset.fallback ?? state.settings.capacity))
}
function onCapacityChange(event: Event) {
  commitNumber(event, (value) => workbench.updateSettings({ capacity: value }))
}
function onErrorChange(event: Event) {
  commitNumber(event, (value) => workbench.updateSettings({ errorLiters: value }))
}

interface Announcement {
  bucket: number
  title: string
  text: string
  tone: 'early' | 'late' | 'balanced' | 'jump' | 'good'
  at: number
}
const announcement = ref<Announcement | null>(null)
const ringingBucket = ref<number | null>(null)
const activeBucket = ref<number | null>(null)
const reportedCursor = ref<number | null>(null)
let ringTimer: ReturnType<typeof setTimeout> | undefined

function report(reminder: Reminder) {
  ringBell(3)
  ringingBucket.value = reminder.bucket
  activeBucket.value = reminder.bucket
  reportedCursor.value = reminder.bucket
  if (ringTimer) clearTimeout(ringTimer)
  ringTimer = setTimeout(() => { ringingBucket.value = null }, 1000)
  announcement.value = {
    bucket: reminder.bucket,
    title: `🔔 第${reminder.bucket}桶响铃：${reminder.verdictLabel} · 响铃定在${minuteLabel(reminder.bellMinute)}`,
    text: `${reminder.riskText} 请学员听到铃声后换第${reminder.bucket}桶，并在右侧卡片点「确认换桶」。`,
    tone: reminder.verdict === 'early' ? 'early' : reminder.verdict === 'late' ? 'late' : reminder.verdict === 'jump' ? 'jump' : 'balanced',
    at: Date.now(),
  }
}

function ringEarliest() {
  if (current.value) report(current.value)
  else {
    announcement.value = {
      bucket: 0,
      title: '当前没有待提醒的桶',
      text: '所有跨阈桶都已确认。若刚补入了新读尺，请先点「按最新读尺重算响铃队列」。',
      tone: 'good',
      at: Date.now(),
    }
  }
}

function reportNext() {
  const list = pending.value
  if (!list.length) {
    announcement.value = {
      bucket: 0,
      title: '本轮已逐桶报完',
      text: '队列里的桶均已确认。补入新的读尺或补读后，重算会把新跨过的桶按桶号追加到队尾。',
      tone: 'good',
      at: Date.now(),
    }
    return
  }
  const cursor = reportedCursor.value ?? 0
  const next = list.find((item) => item.bucket > cursor) ?? list[0]
  report(next)
}

function onCardRing(bucket: number) {
  const reminder = reminders.value.find((item) => item.bucket === bucket)
  if (reminder) report(reminder)
}

function onConfirm(bucket: number) {
  const result = workbench.confirmBucket(bucket)
  if (!result.ok) {
    workbench.notify(result.message, 'warn')
    return
  }
  if (!result.duplicate) {
    activeBucket.value = null
    announcement.value = {
      bucket,
      title: `第${bucket}桶换桶已确认`,
      text: `${result.message} 该桶的水量依据已封存；刷新页面后会从下一桶接着练。`,
      tone: 'good',
      at: Date.now(),
    }
  }
}

function recompute() {
  workbench.recompute('工作台补读后手动重算')
}

function formatTime(iso: string) {
  try {
    return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(iso))
  } catch {
    return iso
  }
}
</script>

<template>
  <main class="page">
    <SectionHead kicker="换桶工作台" title="定下响铃时机，逐桶报换"
      hint="用读尺误差带算出每个十升桶的「最早可能满桶」与「下限达满」时刻；选择响铃位置后，系统先提醒最早该换的桶，再按桶号逐桶往后报。">
      <RouterLink class="btn" to="/readings">补录 / 补读</RouterLink>
    </SectionHead>

    <div class="grid-work">
      <div class="stack">
        <section class="panel bell-console" data-testid="bell-console">
          <div class="panel-kicker">① 响铃时机</div>
          <h2>老师定铃：防溢与装足之间</h2>

          <div class="strategy-seg" role="group" aria-label="响铃策略" data-testid="bell-strategy">
            <button v-for="item in strategies" :key="item.key" type="button" :data-strategy="item.key"
              :data-testid="item.testid" :aria-pressed="Math.abs(state.settings.position - item.position) < 0.02"
              @click="workbench.setPosition(item.position)">
              {{ item.label }}<small>{{ item.sub }}</small>
            </button>
          </div>

          <label class="field" style="margin-top:14px;" for="bell-minute-input">
            <span>下一桶响铃时刻<small>分钟 · 可直接输入 6 / 7 / 8</small></span>
          </label>
          <div class="slider-row">
            <input id="bell-position-range" type="range" min="0" max="1" step="0.05"
              :value="state.settings.position" data-testid="bell-position-range"
              aria-label="响铃位置，0 为最早可能时刻，1 为下限达满时刻"
              @input="workbench.setPosition(Number(($event.target as HTMLInputElement).value))" />
            <input id="bell-minute-input" v-model="bellMinuteText" type="number" min="0" max="240" step="0.1"
              data-testid="bell-minute-input" aria-label="下一桶响铃分钟"
              @change="commitBellMinute" @keyup.enter="commitBellMinute" />
          </div>
          <div class="slider-hints">
            <span>{{ current ? `窗口起点 第${current.earliestMinute}分钟` : '暂无窗口' }}</span>
            <span>位置 {{ Math.round(state.settings.position * 100) }}%</span>
            <span>{{ current ? `窗口终点 第${current.latestMinute}分钟` : '' }}</span>
          </div>

          <div class="window-readout" style="margin-top:12px;">
            <div class="wr earliest">
              <span class="wr-label">最早可能满</span>
              <span class="wr-value">{{ current ? `第${current.earliestMinute}分` : '—' }}</span>
            </div>
            <div class="wr bell">
              <span class="wr-label">当前响铃</span>
              <span class="wr-value">{{ current?.bellMinute !== null && current?.bellMinute !== undefined ? `第${current.bellMinute}分` : '—' }}</span>
            </div>
            <div class="wr latest">
              <span class="wr-label">下限才到阈值</span>
              <span class="wr-value">{{ current ? `第${current.latestMinute}分` : '—' }}</span>
            </div>
          </div>

          <div class="bell-stage">
            <button type="button" class="bell-button" :class="{ ringing: ringingBucket !== null }"
              data-testid="primary-bell" aria-label="响铃提醒最早该换的桶" @click="ringEarliest">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </button>
            <p class="bell-caption">
              主铃只对<strong>最早待换的第{{ current?.bucket ?? '—' }}桶</strong>响起；铃响后用右侧「逐桶往后报」继续。
            </p>
            <div class="bell-actions">
              <button class="btn btn-primary" type="button" data-testid="ring-earliest" @click="ringEarliest">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
                响铃提醒最早桶
              </button>
              <button class="btn" type="button" data-testid="report-next" @click="reportNext">逐桶往后报 →</button>
            </div>
          </div>

          <div class="announce" :data-tone="announcement?.tone ?? 'info'" aria-live="polite"
            :key="announcement?.at ?? 'empty'" data-testid="bell-announcement">
            <template v-if="announcement">
              <div class="announce-head">
                <span class="announce-title" data-testid="announcement-title">{{ announcement.title }}</span>
              </div>
              <p data-testid="announcement-text">{{ announcement.text }}</p>
            </template>
            <p v-else class="announce-empty">
              还没有响铃播报。选定策略后点「响铃提醒最早桶」，这里会先报最早该换的桶；再点「逐桶往后报」按桶号依次播报。
            </p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-kicker">② 桶规格与读尺误差</div>
          <h2>十升换一桶</h2>
          <div class="field-row-2">
            <label class="field" for="capacity-input">
              <span>每桶容量<small>升 / 桶</small></span>
              <input id="capacity-input" type="number" min="1" max="1000" step="1"
                :value="state.settings.capacity" data-testid="capacity-input"
                @change="onCapacityChange" @keyup.enter="onCapacityChange" data-fallback="10" />
            </label>
            <label class="field" for="error-input">
              <span>读尺误差<small>± 升</small></span>
              <input id="error-input" type="number" min="0" max="100" step="0.1"
                :value="state.settings.errorLiters" data-testid="error-input"
                @change="onErrorChange" @keyup.enter="onErrorChange" data-fallback="1" />
            </label>
          </div>
          <p style="font-size:12.5px;margin:10px 0 0;">
            修改参数即时重算所有<strong>未确认</strong>桶的窗口；已经换过的桶保留确认当时的容量、误差与水量依据。
          </p>
        </section>

        <section class="panel" data-testid="supplement-panel">
          <div class="panel-kicker">③ 补读与重算</div>
          <h2>补读后再重算</h2>
          <p style="font-size:13.5px;">缺段后补一条读尺（可能一次跨过几桶），登记后点重算；已换桶不受影响。</p>
          <ReadingForm default-kind="supplement" submit-label="登记补读" testid="supplement-form" />
          <button class="btn btn-primary btn-block" type="button" style="margin-top:12px;"
            data-testid="recompute-button" @click="recompute">按最新读尺重算响铃队列</button>
          <p v-if="state.recomputes[0]" class="muted" style="font-size:12.5px;margin:8px 0 0;" data-testid="last-recompute">
            最近重算 {{ formatTime(state.recomputes[0].at) }}：{{ state.recomputes[0].note }}
          </p>
        </section>
      </div>

      <div>
        <section class="panel progress-panel" data-testid="progress-panel">
          <div class="progress-top">
            <div class="progress-text">
              练习进度：已确认换桶 <strong data-testid="confirm-count">{{ confirmedCount }}</strong> 桶
              · 从 <span data-testid="next-bucket">第{{ nextBucketLabel }}桶</span> 接着练
            </div>
            <span class="pill info" data-testid="queue-count">队列 {{ reminders.length }} 桶 · 待报 {{ pending.length }}</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" :style="{ width: `${progressPct}%` }"></div>
          </div>
          <div class="progress-meta">
            <span>进度存入本机浏览器，刷新后从上次确认的桶继续</span>
            <span>重试确认同一桶不重复计桶</span>
          </div>
        </section>

        <div class="queue" data-testid="reminder-queue">
          <BucketCard v-for="item in reminders" :key="item.bucket" :reminder="item"
            :active="activeBucket === item.bucket" :ringing="ringingBucket === item.bucket"
            @ring="onCardRing" @confirm="onConfirm" />
          <div v-if="!reminders.length" class="empty-state" data-testid="queue-empty">
            <span class="empty-icon" aria-hidden="true">🪣</span>
            读尺误差带还没有跨过任何十升桶。<br />先到「时间与读尺」录入读尺，或在左侧登记补读。
            <div style="margin-top:14px;"><RouterLink class="btn btn-primary btn-sm" to="/readings">去录入读尺</RouterLink></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
