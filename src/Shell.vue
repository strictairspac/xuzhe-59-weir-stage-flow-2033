<script setup lang="ts">
import { navItems } from './router'
import { workbench } from './core/workbench'
</script>

<template>
  <div class="shell">
    <header class="masthead">
      <div class="masthead-inner">
        <RouterLink class="brand" to="/" data-testid="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3c3.5 4.2 6 7.4 6 10.4A6 6 0 0 1 6 13.4C6 10.4 8.5 7.2 12 3Z" />
              <path d="M9.2 14.2a2.8 2.8 0 0 0 2.6 2.6" />
            </svg>
          </span>
          <span>
            接水换桶·响铃工作台
            <small>课堂模拟接水 · 十升换一桶</small>
          </span>
        </RouterLink>
        <nav aria-label="业务模块">
          <RouterLink v-for="item in navItems" :key="item.to" :to="item.to" :data-testid="item.testid">
            {{ item.label }}
          </RouterLink>
        </nav>
      </div>
    </header>

    <div class="notice-bar" aria-live="polite">
      <div v-if="workbench.notice.text" :key="workbench.notice.at" class="notice-inner" :data-tone="workbench.notice.tone" role="status">
        <span class="notice-dot" aria-hidden="true"></span>
        <span>{{ workbench.notice.text }}</span>
      </div>
    </div>

    <RouterView />

    <footer class="site-footer">
      <div class="site-footer-inner">
        <span>渠尺课堂 · 青湾农事实训站课堂模拟（接水换桶练习）</span>
        <span>数据保存在当前浏览器本地 · 刷新后从上次确认的桶接着练</span>
      </div>
    </footer>
  </div>
</template>
