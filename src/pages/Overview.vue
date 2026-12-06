<script setup lang="ts">
import { computed } from 'vue'
import { workbench } from '../core/workbench'
import { buildReminders, fmtNum, lastConfirmedBucket, minuteLabel, rangeLabel, windowForBucket } from '../domain/bucket'
import VolumeChart from '../components/VolumeChart.vue'

const state = workbench.state

const reminders = computed(() => buildReminders(state))
const first = computed(() => windowForBucket(1, state.readings, state.settings))
const confirmedCount = computed(() => Object.keys(state.confirmations).length)
const supplementCount = computed(() => state.readings.filter((r) => r.kind === 'supplement').length)
const pendingCount = computed(() => reminders.value.filter((r) => r.status === 'pending').length)
const nextBucket = computed(() => reminders.value.find((r) => r.status === 'pending')?.bucket ?? lastConfirmedBucket(state) + 1)
const lastConfirmed = computed(() => lastConfirmedBucket(state))

const steps = [
  { title: '录入时间与读尺', detail: '按分钟登记自开接起的累计水量，开接零点是基线，不把初读误计入累计。' },
  { title: '核对误差带', detail: '默认读尺误差 ±1 升：第6分钟累计 9–11 升，第8分钟下限才到 10 升。' },
  { title: '定下响铃时机', detail: '在工作台选择赶早防溢、折中介中或尽量装足，实时看到「可能换早 / 可能换晚」。' },
  { title: '逐桶提醒与确认', detail: '一次读尺跨过几桶时，先提醒最早该换的桶，再按桶号逐桶往后报、逐桶确认。' },
  { title: '刷新续练与补读重算', detail: '刷新后从上次确认的桶接着练；重试确认不重复计桶；补读后重算，已换桶保留当时水量依据。' },
]
</script>

<template>
  <main class="page">
    <section class="hero">
      <div class="hero-copy">
        <span class="kicker">课堂模拟接水 · 十升换一桶</span>
        <h1>听铃换桶，<br />赶在溢水前提醒，<br />也让每桶尽量装足</h1>
        <p class="lead">
          读尺给出的累计水量带着误差带：第6分钟第一次可能满桶，累计 9–11 升；第8分钟误差下限才到 10 升。
          老师在工作台定下响铃时机，学员就能知道这一声铃可能换早还是换晚。
        </p>
        <div class="hero-actions">
          <RouterLink class="btn btn-primary" to="/workbench" data-testid="go-workbench">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
            去工作台定响铃
          </RouterLink>
          <RouterLink class="btn" to="/readings" data-testid="go-readings">查看时间与读尺</RouterLink>
        </div>
      </div>
      <div class="hero-figure">
        <VolumeChart :readings="state.readings" :settings="state.settings" />
      </div>
    </section>

    <section class="stat-grid" aria-label="练习进度概览">
      <div class="stat-card" data-testid="stat-readings">
        <span class="stat-label">读尺记录</span>
        <div class="stat-value">{{ state.readings.length }}<small>条</small></div>
        <div class="stat-sub">其中补读 {{ supplementCount }} 条</div>
      </div>
      <div class="stat-card" data-testid="stat-confirmed">
        <span class="stat-label">已确认换桶</span>
        <div class="stat-value">{{ confirmedCount }}<small>桶</small></div>
        <div class="stat-sub">上次确认：{{ lastConfirmed > 0 ? `第${lastConfirmed}桶` : '尚未确认' }}</div>
      </div>
      <div class="stat-card" data-testid="stat-pending">
        <span class="stat-label">待提醒桶</span>
        <div class="stat-value">{{ pendingCount }}<small>桶</small></div>
        <div class="stat-sub">按桶号从小到大排队</div>
      </div>
      <div class="stat-card" data-testid="stat-next">
        <span class="stat-label">接着练的桶</span>
        <div class="stat-value">第{{ nextBucket }}<small>桶</small></div>
        <div class="stat-sub">刷新后自动定位到这里</div>
      </div>
    </section>

    <div class="grid-overview">
      <section class="panel">
        <div class="panel-title-row">
          <div>
            <div class="panel-kicker">关键判定 · 第1桶</div>
            <h2>两个时刻定响铃窗口</h2>
          </div>
          <RouterLink class="btn btn-ghost btn-sm" to="/workbench">调整响铃 →</RouterLink>
        </div>
        <p data-testid="prompt-anchor-summary" style="font-size:14px;">
          样例判定：<strong>第六分钟第一次可能满桶，累计九到十一升；第八分钟下限才到十升。</strong>
          窗口两端就是「可能换早」与「可能换晚」的边界。
        </p>
        <div class="anchor-list">
          <div class="anchor-card" data-testid="anchor-moment-six">
            <span class="anchor-badge early">6′</span>
            <div>
              <h3>第6分钟 · 第一次可能满桶</h3>
              <p>读数 10 升、读尺误差 ±{{ state.settings.errorLiters }} 升；误差上界
                {{ first.earliest ? `${first.earliest.high} 升` : '—' }} 已越过 {{ first.threshold }} 升阈值，
                但下界仅 {{ first.earliest ? first.earliest.low : '—' }} 升，桶未必真满。</p>
            </div>
            <div class="anchor-range">{{ first.earliest ? rangeLabel(first.earliest.low, first.earliest.high) : '—' }}<small>第6分钟累计区间</small></div>
          </div>
          <div class="anchor-card" data-testid="anchor-moment-eight">
            <span class="anchor-badge late">8′</span>
            <div>
              <h3>第8分钟 · 下限才到10升</h3>
              <p>读数 11 升，误差带下缘恰好 {{ first.latest ? first.latest.low : '—' }} 升；
                到此时第1桶才被误差带下限保证装满，再晚响铃就有溢水风险。</p>
            </div>
            <div class="anchor-range">下限 {{ first.latest ? fmtNum(first.latest.low) : '—' }} 升<small>{{ minuteLabel(first.latestMinute) }}保证满桶</small></div>
          </div>
        </div>
      </section>

      <div class="stack">
        <section class="panel">
          <div class="panel-kicker">演练流程</div>
          <h2>本节课怎么练</h2>
          <ol class="steps">
            <li v-for="step in steps" :key="step.title">
              <span><strong>{{ step.title }}</strong> —— {{ step.detail }}</span>
            </li>
          </ol>
        </section>
        <section class="panel">
          <div class="panel-kicker">本机进度</div>
          <h2>记录与交接</h2>
          <p style="font-size:14px;">
            所有读尺、响铃设置与逐桶确认都保存在当前浏览器；重试确认同一桶不会重复计桶，
            补读重算不会改动已换桶封存的水量依据。
          </p>
          <div class="toolbar">
            <RouterLink class="btn btn-primary btn-sm" to="/handoff" data-testid="go-handoff">查看练习交接</RouterLink>
            <RouterLink class="btn btn-sm" to="/readings">管理读尺记录</RouterLink>
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
