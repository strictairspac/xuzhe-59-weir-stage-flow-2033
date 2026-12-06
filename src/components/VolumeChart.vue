<script setup lang="ts">
import { computed } from 'vue'
import {
  bandOf,
  fmtNum,
  toBandPoints,
  windowForBucket,
  type BellSettings,
  type Reading,
} from '../domain/bucket'

const props = defineProps<{ readings: Reading[]; settings: BellSettings }>()

const W = 780
const H = 380
const M = { left: 56, right: 96, top: 22, bottom: 46 }
const IW = W - M.left - M.right
const IH = H - M.top - M.bottom

const geometry = computed(() => {
  const points = toBandPoints(props.readings, props.settings)
  const maxMinute = Math.max(26, ...points.map((p) => p.minute)) + 2
  const maxHigh = Math.max(props.settings.capacity, ...points.map((p) => p.high))
  const yMax = Math.ceil(maxHigh / 10) * 10
  const x = (minute: number) => M.left + (minute / maxMinute) * IW
  const y = (liters: number) => M.top + IH - (liters / yMax) * IH

  const areaPath = (() => {
    if (!points.length) return ''
    const top = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.minute).toFixed(1)} ${y(p.high).toFixed(1)}`).join(' ')
    const bottom = [...points].reverse().map((p) => `L ${x(p.minute).toFixed(1)} ${y(p.low).toFixed(1)}`).join(' ')
    return `${top} ${bottom} Z`
  })()
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.minute).toFixed(1)} ${y(p.liters).toFixed(1)}`).join(' ')

  const yTicks: number[] = []
  for (let v = 0; v <= yMax; v += 10) yTicks.push(v)
  const xStep = maxMinute <= 30 ? 2 : 5
  const xTicks: number[] = []
  for (let m = 0; m <= maxMinute; m += xStep) xTicks.push(m)

  const thresholds: number[] = []
  for (let k = 1; k * props.settings.capacity <= yMax + 1e-9; k += 1) thresholds.push(k * props.settings.capacity)

  const first = windowForBucket(1, props.readings, props.settings)
  return { points, x, y, yMax, xTicks, yTicks, thresholds, areaPath, linePath, first }
})

const anchorSix = computed(() => geometry.value.first.earliest)
const anchorEight = computed(() => geometry.value.first.latest)
const bellMinute = computed(() => geometry.value.first.bellMinute)

function bandText(liters: number) {
  const band = bandOf(liters, props.settings.errorLiters)
  return `${fmtNum(band.low)}–${fmtNum(band.high)}升`
}
</script>

<template>
  <figure class="chart-card" data-testid="volume-chart">
    <div class="chart-head">
      <figcaption>累计接水量与读尺误差带</figcaption>
      <span class="chart-unit">升 / 分钟 · 虚线为十升换桶线</span>
    </div>
    <svg class="chart-svg" :viewBox="`0 0 ${W} ${H}`" role="img"
      :aria-label="`累计水量误差带图，第6分钟为9至11升，第8分钟下限为10升`">
      <title>累计接水量与读尺误差带</title>
      <!-- 网格与纵轴刻度 -->
      <g class="grid">
        <line v-for="v in geometry.yTicks" :key="'gy' + v"
          :x1="M.left" :x2="W - M.right" :y1="geometry.y(v)" :y2="geometry.y(v)"
          stroke="var(--line)" stroke-width="1" :stroke-dasharray="v === 0 ? '0' : '3 5'" />
        <text v-for="v in geometry.yTicks" :key="'ty' + v"
          :x="M.left - 10" :y="geometry.y(v) + 4" text-anchor="end"
          font-size="11" fill="var(--faint)" font-family="var(--font-mono)">{{ v }}</text>
        <text v-for="m in geometry.xTicks" :key="'tx' + m"
          :x="geometry.x(m)" :y="H - M.bottom + 22" text-anchor="middle"
          font-size="11" fill="var(--faint)" font-family="var(--font-mono)">{{ m }}</text>
        <text :x="M.left - 44" :y="M.top - 8" font-size="11" fill="var(--muted)">升</text>
        <text :x="W - M.right" :y="H - 8" text-anchor="end" font-size="11" fill="var(--muted)">分钟</text>
      </g>

      <!-- 换桶阈值线 -->
      <g class="thresholds">
        <line v-for="t in geometry.thresholds" :key="'t' + t"
          :x1="M.left" :x2="W - M.right" :y1="geometry.y(t)" :y2="geometry.y(t)"
          stroke="var(--danger)" stroke-width="1.4" stroke-dasharray="7 5" opacity="0.55" />
        <text v-for="t in geometry.thresholds" :key="'tt' + t"
          :x="W - M.right + 8" :y="geometry.y(t) + 4" font-size="11.5" font-weight="600"
          fill="var(--danger)" font-family="var(--font-mono)"
          style="paint-order: stroke; stroke: var(--panel); stroke-width: 3px;">{{ t }}升/桶</text>
      </g>

      <!-- 误差带与累计折线 -->
      <path v-if="geometry.areaPath" :d="geometry.areaPath" fill="oklch(0.52 0.13 222 / 0.16)" />
      <path v-if="geometry.linePath" :d="geometry.linePath" fill="none"
        stroke="var(--accent-deep)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />

      <!-- 响铃时刻（随策略联动，针对第1桶窗口） -->
      <g v-if="bellMinute !== null" data-testid="chart-bell-line">
        <line :x1="geometry.x(bellMinute)" :x2="geometry.x(bellMinute)"
          :y1="M.top" :y2="M.top + IH" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="2 4" />
        <text :x="geometry.x(bellMinute)" :y="M.top - 6" text-anchor="middle" font-size="11.5" font-weight="700"
          fill="var(--accent-deep)" style="paint-order: stroke; stroke: var(--panel); stroke-width: 3px;">
          响铃{{ fmtNum(bellMinute) }}分
        </text>
      </g>

      <!-- 读尺点 -->
      <g class="points">
        <g v-for="p in geometry.points" :key="p.readingId">
          <circle :cx="geometry.x(p.minute)" :cy="geometry.y(p.liters)" r="4.2"
            :fill="p.kind === 'supplement' ? 'var(--warn)' : 'var(--accent-deep)'"
            stroke="var(--panel)" stroke-width="2" />
          <title>第{{ p.minute }}分钟 · 累计{{ p.liters }}升 · 误差带{{ bandText(p.liters) }}</title>
        </g>
      </g>

      <!-- 第6分钟锚点：9–11升，第一次可能满桶 -->
      <g v-if="anchorSix" data-testid="chart-anchor-six">
        <line :x1="geometry.x(anchorSix.minute)" :x2="geometry.x(anchorSix.minute)"
          :y1="geometry.y(anchorSix.low)" :y2="geometry.y(anchorSix.high)"
          stroke="var(--warn)" stroke-width="5" stroke-linecap="round" opacity="0.5" />
        <circle :cx="geometry.x(anchorSix.minute)" :cy="geometry.y(props.settings.capacity)" r="6"
          fill="var(--warn)" stroke="#fff" stroke-width="2.5" />
        <text :x="geometry.x(anchorSix.minute) - 12" :y="geometry.y(props.settings.capacity) - 14"
          text-anchor="end" font-size="12.5" font-weight="700" fill="var(--warn-deep)"
          style="paint-order: stroke; stroke: var(--panel); stroke-width: 4px;">
          第6分钟 9–11升
        </text>
      </g>

      <!-- 第8分钟锚点：下限才到10升 -->
      <g v-if="anchorEight" data-testid="chart-anchor-eight">
        <circle :cx="geometry.x(anchorEight.minute)" :cy="geometry.y(anchorEight.low)" r="6"
          fill="var(--danger)" stroke="#fff" stroke-width="2.5" />
        <text :x="geometry.x(anchorEight.minute) + 12" :y="geometry.y(anchorEight.low) + 20"
          text-anchor="start" font-size="12.5" font-weight="700" fill="var(--danger)"
          style="paint-order: stroke; stroke: var(--panel); stroke-width: 4px;">
          第8分钟 下限10升
        </text>
      </g>
    </svg>
    <div class="chart-legend">
      <span><i class="legend-swatch area"></i>读尺误差带</span>
      <span><i class="legend-swatch line"></i>累计读尺中值</span>
      <span><i class="legend-swatch threshold"></i>十升换桶阈值</span>
      <span><i class="legend-swatch anchor"></i>6 / 8 分钟关键判定</span>
    </div>
  </figure>
</template>
