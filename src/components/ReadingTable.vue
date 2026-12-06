<script setup lang="ts">
import { fmtNum, rangeLabel, type ReadingSpanInfo } from '../domain/bucket'

defineProps<{ spans: ReadingSpanInfo[] }>()
const emit = defineEmits<{ delete: [id: string] }>()
</script>

<template>
  <div class="table-scroll">
    <table class="data-table" data-testid="reading-table">
      <thead>
        <tr>
          <th>时间</th>
          <th>累计读尺</th>
          <th>读尺误差带</th>
          <th>类型</th>
          <th>一次跨过的桶</th>
          <th>与上读间隔</th>
          <th>备注</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="span in spans" :key="span.reading.id" :data-testid="`reading-row-${span.reading.id}`">
          <td class="num">第{{ fmtNum(span.reading.minute) }}分钟</td>
          <td class="num"><strong>{{ fmtNum(span.reading.liters) }}</strong> 升</td>
          <td class="num">{{ rangeLabel(span.low, span.high) }}</td>
          <td>
            <span class="tag-kind" :class="{ supplement: span.reading.kind === 'supplement' }"
              :data-testid="`kind-${span.reading.id}`">
              {{ span.reading.kind === 'supplement' ? '补读' : '常规读尺' }}
            </span>
          </td>
          <td>
            <span v-if="span.crossedBuckets.length" class="tag-cross" :data-testid="`crossed-buckets-${span.reading.id}`">
              <span v-for="k in span.crossedBuckets" :key="k" class="pill warn" :data-testid="`crossed-bucket-${k}`">
                第{{ k }}桶
              </span>
              <small>共{{ span.crossedBuckets.length }}桶</small>
            </span>
            <span v-else class="muted">未跨新桶</span>
          </td>
          <td class="num">
            <span v-if="span.gapMinutes > 0">
              {{ fmtNum(span.gapMinutes) }}分钟
              <span v-if="span.longGap" class="gap-flag" data-testid="long-gap-flag">· 长间隔，不插补</span>
            </span>
            <span v-else class="muted">起点</span>
          </td>
          <td class="note-cell">{{ span.reading.note || '—' }}</td>
          <td>
            <button class="btn btn-danger btn-sm" type="button"
              :data-testid="`delete-reading-${span.reading.id}`"
              @click="emit('delete', span.reading.id)">删除</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
