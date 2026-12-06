import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '../store/authStore'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export const apiClient: AxiosInstance = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

// Plusieurs requêtes peuvent recevoir un 401 simultanément — elles attendent
// toutes le même rafraîchissement pour ne pas consommer le refreshToken en parallèle.
let refreshInFlight: Promise<void> | null = null

const PUBLIC_AUTH_ROUTES = ['/auth/classic-login', '/auth/refresh', '/auth/forgot-password', '/auth/reset-password']

function silentRefresh(): Promise<void> {
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(`${baseURL}/auth/refresh`, {}, { withCredentials: true })
      .finally(() => { refreshInFlight = null })
      .then(() => {})
  }
  return refreshInFlight
}

apiClient.interceptors.response.use(
  (response) => response.data as any,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }
    const isPublicAuthCall = PUBLIC_AUTH_ROUTES.some((route) => originalRequest?.url?.startsWith(route))

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isPublicAuthCall) {
      originalRequest._retry = true
      try {
        await silentRefresh()
        return apiClient(originalRequest)
      } catch {
        useAuthStore.getState().logout()
      }
    }

    return Promise.reject(error)
  }
)

export default apiClient
