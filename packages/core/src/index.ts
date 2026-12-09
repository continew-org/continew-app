export {
  bumpAuthGeneration,
  clearSession,
  clearTenantId,
  createSessionRefresher,
  createSingleFlightRefresher,
  getAuthGeneration,
  getRefreshToken,
  getStoredUser,
  getTenantId,
  getToken,
  REFRESH_TOKEN_STORAGE_KEY,
  setStoredUser,
  setTenantId,
  setTokens,
  TENANT_ID_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
  USER_INFO_STORAGE_KEY,
} from './auth/session'
export type {
  RefreshResult,
  SessionStatus,
  SessionUser,
  SingleFlightRefresherOptions,
  TokenPair,
} from './auth/session'

export { createDictManager, useDict } from './composables/use-dict'
export type { DictManager, DictOption, DictValue, UseDictOptions, UseDictReturn } from './composables/use-dict'

export { useList } from './composables/use-list'
export type { ListFetchResult, PageResult, UseListOptions, UseListReturn } from './composables/use-list'

export { checkPermission, checkRole, usePermission } from './composables/use-permission'
export type { PermissionHelpers, PermissionOptions, PermissionSource } from './composables/use-permission'

export { createRouteGuard } from './composables/use-route-guard'
export type { RouteGuard, RouteGuardOptions } from './composables/use-route-guard'

export { encryptByRsa } from './crypto/rsa'

export { API_ERROR_CODES, ApiError, isKnownApiErrorCode } from './errors/api-error'
export type { ApiErrorCode, ApiErrorInit } from './errors/api-error'

export { confirmDelete } from './feedback/confirm'
export type { ConfirmDeleteOptions } from './feedback/confirm'

export { createGlobalFeedback } from './feedback/toast'
export type { GlobalFeedback, GlobalFeedbackOptions, ToastType } from './feedback/toast'

export { createRequestor } from './http/request'
export type {
  AppHttpMethod,
  CmApiErrorBody,
  HeaderContext,
  HttpMethod,
  QueryValue,
  RawHttpResponse,
  RequestConfig,
  RequestOptions,
  Requestor,
  RequestQuery,
  ResponseAdapter,
  ResponseAdapterContext,
  UnauthorizedContext,
  UploadConfig,
  UploadProgress,
} from './http/types'

export { pickRouteParam, safeBack, toLoginPage } from './navigation/safe'
