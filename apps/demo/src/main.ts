import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import App from './App.uvue'
import 'virtual:uno.css'
import './styles/index.css'

export function createApp() {
  const app = createSSRApp(App)
  app.use(createPinia())
  return { app }
}
