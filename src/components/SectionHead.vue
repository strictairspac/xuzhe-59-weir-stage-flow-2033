<script setup lang="ts">
defineProps<{ kicker?: string; title: string; hint: string }>()
</script>

<template>
  <header class="page-head">
    <div>
      <span v-if="kicker" class="kicker">{{ kicker }}</span>
      <h1>{{ title }}</h1>
      <p>{{ hint }}</p>
    </div>
    <slot />
  </header>
</template>
