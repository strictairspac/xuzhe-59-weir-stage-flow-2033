import { createRouter, createWebHistory } from 'vue-router'
import Overview from './pages/Overview.vue'
import Readings from './pages/Readings.vue'
import Workbench from './pages/Workbench.vue'
import Handoff from './pages/Handoff.vue'

export const navItems = [
  { to: '/', label: '课堂总览', testid: 'nav-overview' },
  { to: '/readings', label: '时间与读尺', testid: 'nav-readings' },
  { to: '/workbench', label: '换桶工作台', testid: 'nav-workbench' },
  { to: '/handoff', label: '练习交接', testid: 'nav-handoff' },
] as const

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Overview },
    { path: '/readings', component: Readings },
    { path: '/workbench', component: Workbench },
    { path: '/handoff', component: Handoff },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})
