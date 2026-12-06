<script setup lang="ts">
import { ref } from 'vue'
import { workbench } from '../core/workbench'
import type { ReadingKind } from '../domain/bucket'

const props = withDefaults(defineProps<{
  defaultKind?: ReadingKind
  submitLabel?: string
  testid?: string
}>(), {
  defaultKind: 'routine',
  submitLabel: '登记读尺',
  testid: 'reading-form',
})

const minute = ref('')
const liters = ref('')
const kind = ref<ReadingKind>(props.defaultKind)
const note = ref('')
const error = ref('')

function submit() {
  error.value = ''
  const result = workbench.addReading({
    minute: minute.value,
    liters: liters.value,
    kind: kind.value,
    note: note.value,
  })
  if (result) {
    error.value = result
    return
  }
  minute.value = ''
  liters.value = ''
  note.value = ''
  kind.value = props.defaultKind
}
</script>

<template>
  <form class="reading-form" :data-testid="testid" novalidate @submit.prevent="submit">
    <div class="field-row-2">
      <label class="field" for="rf-minute">
        <span>经过时间<small>分钟 · 自开接起</small></span>
        <input id="rf-minute" v-model="minute" type="number" min="0" max="100000" step="0.1"
          inputmode="decimal" placeholder="例如 20" name="minute" data-testid="reading-minute-input" />
      </label>
      <label class="field" for="rf-liters">
        <span>读尺累计水量<small>升 · 不按桶清零</small></span>
        <input id="rf-liters" v-model="liters" type="number" min="0" max="1000000" step="0.1"
          inputmode="decimal" placeholder="例如 33" name="liters" data-testid="reading-liters-input" />
      </label>
    </div>
    <label class="field" for="rf-kind">
      <span>读尺类型</span>
      <select id="rf-kind" v-model="kind" name="kind" data-testid="reading-kind-select">
        <option value="routine">常规读尺（每两分钟/定时）</option>
        <option value="supplement">补读（缺段后补记，可能一次跨多桶）</option>
      </select>
    </label>
    <label class="field" for="rf-note">
      <span>备注<small>可选</small></span>
      <input id="rf-note" v-model="note" type="text" maxlength="120"
        placeholder="如：缺读 8 分钟后补读，未自行插补" name="note" data-testid="reading-note-input" />
    </label>
    <p class="muted" style="font-size:12.5px;margin:0;">
      水量按「自开接累计」录入；长间隔只标注空缺，不替学员插补数据。
    </p>
    <button class="btn btn-primary btn-block" type="submit" data-testid="reading-submit">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14" /></svg>
      {{ submitLabel }}
    </button>
    <p v-if="error" class="form-error" role="alert" data-testid="reading-form-error">{{ error }}</p>
  </form>
</template>
