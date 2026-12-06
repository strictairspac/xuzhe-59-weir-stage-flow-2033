<script setup lang="ts">
import { computed } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import { workbench } from '../core/workbench'
import { exportPracticeVoucher } from '../core/exporter'
import { fmtNum, minuteLabel } from '../domain/bucket'

const state = workbench.state
const confirmations = computed(() => Object.values(state.confirmations).sort((a, b) => a.bucket - b.bucket))
const supplementCount = computed(() => state.readings.filter((r) => r.kind === 'supplement').length)
const sealedLiters = computed(() => confirmations.value.reduce((sum, item) => sum + item.basis.threshold, 0))

function formatDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}
function formatTime(iso: string) {
  try {
    return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(iso))
  } catch {
    return iso
  }
}
function doExport() {
  exportPracticeVoucher(state)
  workbench.notify('已导出练习交接凭证 JSON（含读尺、响铃设置、逐桶封存依据与重算记录）。', 'good')
}
function doReset() {
  if (window.confirm('确定清空本机全部练习进度并恢复预置样例吗？此操作不可撤销（可先导出凭证）。')) {
    workbench.resetAll()
  }
}
</script>

<template>
  <main class="page">
    <SectionHead kicker="讲师交接" title="练习交接凭证"
      hint="每一次确认换桶都冻结当时的水量依据；补读后重算只更新未确认桶，已换桶凭证保持不变。可导出 JSON 交给讲师复盘。">
      <div class="toolbar">
        <button class="btn btn-primary" type="button" data-testid="export-voucher" @click="doExport">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></svg>
          导出交接凭证 JSON
        </button>
        <button class="btn btn-danger" type="button" data-testid="reset-practice" @click="doReset">恢复预置样例</button>
      </div>
    </SectionHead>

    <section class="voucher-summary" aria-label="交接汇总">
      <div class="stat-card" data-testid="handoff-stat-readings">
        <span class="stat-label">读尺记录</span>
        <div class="stat-value">{{ state.readings.length }} <small>条</small></div>
        <div class="stat-sub">含补读 {{ supplementCount }} 条</div>
      </div>
      <div class="stat-card" data-testid="handoff-stat-confirmed">
        <span class="stat-label">已换桶（去重）</span>
        <div class="stat-value">{{ confirmations.length }} <small>桶</small></div>
        <div class="stat-sub">重复确认不重复计桶</div>
      </div>
      <div class="stat-card" data-testid="handoff-stat-liters">
        <span class="stat-label">封存阈值合计</span>
        <div class="stat-value">{{ fmtNum(sealedLiters) }} <small>升</small></div>
        <div class="stat-sub">按各桶确认时容量</div>
      </div>
      <div class="stat-card" data-testid="handoff-stat-recompute">
        <span class="stat-label">重算次数</span>
        <div class="stat-value">{{ state.recomputes.length }} <small>次</small></div>
        <div class="stat-sub">重算记录留痕</div>
      </div>
    </section>

    <div class="grid-overview" style="grid-template-columns: minmax(0,1.35fr) minmax(280px,.65fr);">
      <section class="panel">
        <div class="panel-title-row">
          <div>
            <div class="panel-kicker">逐桶凭证</div>
            <h2>已确认换桶与当时水量依据</h2>
          </div>
          <span class="pill good" data-testid="handoff-confirmed-count">{{ confirmations.length }} 桶</span>
        </div>

        <div v-if="confirmations.length" class="handoff-list" data-testid="handoff-list">
          <article v-for="item in confirmations" :key="item.bucket" class="handoff-row-card"
            :data-testid="`handoff-row-${item.bucket}`">
            <div class="hr-head">
              <span class="bucket-number" aria-hidden="true">{{ item.bucket }}</span>
              <div class="bucket-title">
                <h3>第{{ item.bucket }}桶 · 换桶凭证</h3>
                <small>确认于 {{ formatDateTime(item.confirmedAt) }}</small>
              </div>
              <span class="pill good">依据已封存</span>
              <span class="pill" :class="item.basis.verdict === 'late' ? 'danger' : item.basis.verdict === 'early' ? 'warn' : 'info'">
                当时判定：{{ item.basis.verdictLabel }}
              </span>
            </div>
            <div class="frozen-evidence">
              <dl>
                <dt>桶阈值 / 容量</dt>
                <dd>{{ fmtNum(item.basis.threshold) }} 升（{{ fmtNum(item.basis.capacity) }} 升/桶 · 读尺误差 ±{{ fmtNum(item.basis.errorLiters) }} 升）</dd>
                <dt>最早可能满桶</dt>
                <dd>
                  {{ minuteLabel(item.basis.earliestMinute) }}
                  <template v-if="item.basis.earliestLiters !== null">
                    ：读数 {{ fmtNum(item.basis.earliestLiters) }} 升，误差带 {{ fmtNum(item.basis.earliestLow ?? 0) }}–{{ fmtNum(item.basis.earliestHigh ?? 0) }} 升
                  </template>
                </dd>
                <dt>下限达满时刻</dt>
                <dd>
                  {{ minuteLabel(item.basis.latestMinute) }}
                  <template v-if="item.basis.latestLiters !== null">
                    ：读数 {{ fmtNum(item.basis.latestLiters) }} 升，下界 {{ fmtNum(item.basis.latestLow ?? 0) }} 升
                  </template>
                </dd>
                <dt>当时响铃时机</dt>
                <dd>{{ minuteLabel(item.basis.bellMinute) }}（策略位置 {{ Math.round(item.basis.position * 100) }}%）</dd>
              </dl>
            </div>
          </article>
        </div>

        <div v-else class="empty-state" data-testid="handoff-empty">
          <span class="empty-icon" aria-hidden="true">📋</span>
          还没有确认任何换桶。<br />
          到 <RouterLink class="app-link" to="/workbench">换桶工作台</RouterLink> 响铃并逐桶确认后，这里会生成带水量依据的交接凭证。
        </div>
      </section>

      <div class="stack">
        <section class="panel">
          <div class="panel-kicker">重算留痕</div>
          <h2>补读重算记录</h2>
          <div v-if="state.recomputes.length" class="log-list" data-testid="recompute-log">
            <div v-for="log in state.recomputes" :key="log.at" class="log-item">
              <time>{{ formatTime(log.at) }}</time>
              <span>{{ log.note }}（{{ log.readingCount }} 条读尺）</span>
            </div>
          </div>
          <p v-else style="font-size:13.5px;margin-bottom:0;">尚未手动重算。在工作台登记补读后点「按最新读尺重算」，每次重算都会在此留痕。</p>
        </section>

        <section class="panel">
          <div class="panel-kicker">当前方案</div>
          <h2>响铃设置</h2>
          <div class="frozen-evidence" style="border-style:solid;background:var(--bg);">
            <dl>
              <dt>每桶容量</dt>
              <dd>{{ fmtNum(state.settings.capacity) }} 升</dd>
              <dt>读尺误差</dt>
              <dd>±{{ fmtNum(state.settings.errorLiters) }} 升</dd>
              <dt>响铃位置</dt>
              <dd>{{ Math.round(state.settings.position * 100) }}%（0=赶早防溢，1=尽量装足）</dd>
            </dl>
          </div>
          <p style="font-size:12.5px;margin:12px 0 0;">凭证与全部状态保存在当前站点浏览器存储；导出的 JSON 可离线交给讲师。</p>
        </section>
      </div>
    </div>
  </main>
</template>
