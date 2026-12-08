import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import { bindAdminSessionHooks } from './api/admin'
import App from './App.uvue'
import { useTenantStore } from './stores/tenant'
import { useUserStore } from './stores/user'
import 'virtual:uno.css'
import './styles/index.css'

export function createApp() {
  const app = createSSRApp(App)
  const pinia = createPinia()
  app.use(pinia)

  bindAdminSessionHooks({
    getTenantEnabled: () => useTenantStore(pinia).tenantEnabled,
    getTenantId: () => useTenantStore(pinia).tenantId,
    onTenantIdChange: tenantId => useTenantStore(pinia).setTenantId(tenantId),
    onTokensRefreshed: accessToken => useUserStore(pinia).syncAccessToken(accessToken),
    onSessionInvalid: () => useUserStore(pinia).resetLocalState(),
  })

  return { app }
}
