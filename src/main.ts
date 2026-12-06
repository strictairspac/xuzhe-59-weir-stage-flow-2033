import { createApp } from 'vue'
import Shell from './Shell.vue'
import router from './router'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/600.css'
import './styles/app.css'

createApp(Shell).use(router).mount('#app')
