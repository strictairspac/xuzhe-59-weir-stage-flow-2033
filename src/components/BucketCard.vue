<script setup lang="ts">
import { computed } from 'vue'
import { fmtNum, minuteLabel, rangeLabel, type Reminder } from '../domain/bucket'

const props = defineProps<{ reminder: Reminder; active?: boolean; ringing?: boolean }>()
const emit = defineEmits<{ ring: [bucket: number]; confirm: [bucket: number] }>()

const tone = computed(() => props.reminder.verdict)
const bannerIcon = computed(() => {
  switch (props.reminder.verdict) {
    case 'early': return '⏱'
    case 'late': return '⚠'
    case 'jump': return '↯'
    default: return '◎'
  }
})
const basis = computed(() => props.reminder.confirmation?.basis ?? null)
const confirmedAtText = computed(() => {
  const iso = props.reminder.confirmation?.confirmedAt
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})
</script>

<template>
  <article class="bucket-card" :data-verdict="reminder.verdict" :data-status="reminder.status"
    :class="{ 'is-active': active, ringing: ringing }" :data-testid="`bucket-card-${reminder.bucket}`">
    <div class="bucket-head">
      <span class="bucket-number" aria-hidden="true">{{ reminder.bucket }}</span>
      <div class="bucket-title">
        <h3>第{{ reminder.bucket }}桶 · 换桶提醒</h3>
        <small>累计阈值 {{ fmtNum(reminder.threshold) }} 升（每桶 {{ fmtNum(reminder.threshold / reminder.bucket) }} 升）</small>
      </div>
      <span class="pill" :class="reminder.status === 'confirmed' ? 'good' : reminder.verdict === 'late' ? 'danger' : reminder.verdict === 'early' ? 'warn' : 'info'"
        :data-testid="`bucket-status-${reminder.bucket}`">
        {{ reminder.status === 'confirmed' ? '已确认换桶' : reminder.verdictLabel }}
      </span>
    </div>

    <div class="bucket-facts">
      <div class="bucket-fact earliest" data-testid="fact-earliest">
        <span class="bf-label">最早可能满桶（误差上界过阈）</span>
        <span class="bf-value">{{ minuteLabel(reminder.earliestMinute) }}</span>
        <small v-if="reminder.earliest">{{ rangeLabel(reminder.earliest.low, reminder.earliest.high) }}</small>
      </div>
      <div class="bucket-fact latest" data-testid="fact-latest">
        <span class="bf-label">下限才到阈值（保证装满）</span>
        <span class="bf-value">{{ minuteLabel(reminder.latestMinute) }}</span>
        <small v-if="reminder.latest">下界 {{ fmtNum(reminder.latest.low) }} 升 · 读数 {{ fmtNum(reminder.latest.liters) }} 升</small>
      </div>
      <div class="bucket-fact bell" data-testid="fact-bell">
        <span class="bf-label">工作台设定响铃时机</span>
        <span class="bf-value">{{ minuteLabel(reminder.bellMinute) }}</span>
        <small>位置 {{ Math.round(reminder.position * 100) }}% · {{ reminder.verdictLabel }}</small>
      </div>
    </div>

    <div class="verdict-banner" :data-tone="tone" data-testid="verdict-banner">
      <span class="vb-icon" aria-hidden="true">{{ bannerIcon }}</span>
      <span><strong class="vb-label" data-testid="verdict-label">{{ reminder.verdictLabel }}</strong>{{ reminder.riskText }}</span>
    </div>

    <!-- 已确认：展示确认当时封存的水量依据，重算不覆盖 -->
    <div v-if="reminder.status === 'confirmed' && basis" class="frozen-evidence"
      :data-testid="`bucket-evidence-${reminder.bucket}`">
      <div class="fe-head">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        水量依据已封存（补读重算也保留当时依据）
      </div>
      <dl>
        <dt>确认时间</dt><dd class="fe-time">{{ confirmedAtText }}</dd>
        <dt>依据读尺</dt>
        <dd>
          <template v-if="basis.earliestMinute !== null">
            第{{ fmtNum(basis.earliestMinute) }}分钟读数 {{ fmtNum(basis.earliestLiters ?? 0) }}升
            （{{ fmtNum(basis.earliestLow ?? 0) }}–{{ fmtNum(basis.earliestHigh ?? 0) }}升）
          </template>
          <span v-else>—</span>
        </dd>
        <dt>跨阈窗口</dt>
        <dd>最早 {{ minuteLabel(basis.earliestMinute) }} · 下限达满 {{ minuteLabel(basis.latestMinute) }}</dd>
        <dt>当时响铃</dt>
        <dd>{{ minuteLabel(basis.bellMinute) }} · {{ basis.verdictLabel }} · 容量 {{ fmtNum(basis.capacity) }}升/桶 · 误差 ±{{ fmtNum(basis.errorLiters) }}升</dd>
      </dl>
      <div class="bucket-actions">
        <button class="btn btn-good btn-sm" type="button" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          已计入换桶（第{{ reminder.bucket }}桶）
        </button>
        <button class="btn btn-ghost btn-sm" type="button" :data-testid="`reconfirm-bucket-${reminder.bucket}`"
          @click="emit('confirm', reminder.bucket)">再次确认（重试，不重复计桶）</button>
      </div>
    </div>

    <!-- 待确认：响铃报本桶 + 确认换桶 -->
    <div v-else class="bucket-actions">
      <button class="btn" type="button" :data-testid="`ring-bucket-${reminder.bucket}`"
        @click="emit('ring', reminder.bucket)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        响铃报第{{ reminder.bucket }}桶
      </button>
      <button class="btn btn-good" type="button" :data-testid="`confirm-bucket-${reminder.bucket}`"
        @click="emit('confirm', reminder.bucket)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        确认换桶
      </button>
    </div>
  </article>
</template>
