<script setup lang="ts">
import { computed } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import ReadingForm from '../components/ReadingForm.vue'
import ReadingTable from '../components/ReadingTable.vue'
import { workbench } from '../core/workbench'
import { readingSpans } from '../domain/bucket'

const state = workbench.state
const spans = computed(() => readingSpans(state.readings, state.settings))
const supplementCount = computed(() => state.readings.filter((r) => r.kind === 'supplement').length)

function remove(id: string) {
  if (window.confirm('确定删除这条读尺吗？已确认换桶封存的水量依据不会改变。')) {
    workbench.deleteReading(id)
  }
}
</script>

<template>
  <main class="page">
    <SectionHead kicker="时间与读尺" title="时间与读尺记录"
      hint="录入开接后的时间戳与累计水量。读尺按累计升记录、不随换桶清零；一次读尺可能跨过多个十升桶，长间隔只标注空缺、不自行插补。">
      <RouterLink class="btn btn-primary" to="/workbench" data-testid="readings-to-workbench">带着读尺去定响铃 →</RouterLink>
    </SectionHead>

    <div class="grid-work" style="grid-template-columns: minmax(320px, 400px) minmax(0,1fr);">
      <section class="panel">
        <div class="panel-kicker">录入读尺</div>
        <h2>新增一条时间戳读数</h2>
        <p style="font-size:13.5px;">常规采样按两分钟一条；缺段后补记请选「补读」，并在备注写明间隔。</p>
        <ReadingForm default-kind="routine" submit-label="登记读尺" testid="reading-form-page" />
      </section>

      <section class="panel">
        <div class="panel-title-row">
          <div>
            <div class="panel-kicker">本批资料</div>
            <h2>读尺台账（{{ state.readings.length }} 条 · 补读 {{ supplementCount }} 条）</h2>
          </div>
        </div>
        <ReadingTable :spans="spans" @delete="remove" />
        <p class="muted" style="font-size:12.5px;margin-top:12px;">
          「一次跨过的桶」按误差上界相对上一条读尺新越过的十升阈值统计；跨桶提醒在工作台按桶号升序逐桶播报。
        </p>
      </section>
    </div>
  </main>
</template>
