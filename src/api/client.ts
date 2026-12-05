import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '../store/authStore'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export const apiClient: AxiosInstance = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
})

// Request interceptor - Add Authorization token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const { accessToken } = useAuthStore.getState()
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`
    }
    return config
  },
  (error: AxiosError) => {
    console.error('❌ Request interceptor error:', error)
    return Promise.reject(error)
  }
)

// Le backend fait tourner le jeton de rafraîchissement : chaque appel à
// /auth/refresh révoque l'ancien et en renvoie un nouveau, qu'il faut garder.
// Plusieurs requêtes peuvent recevoir un 401 en même temps : elles attendent
// toutes le même rafraîchissement au lieu d'envoyer chacune l'ancien jeton.
let refreshInFlight: Promise<string> | null = null

const PUBLIC_AUTH_ROUTES = ['/auth/classic-login', '/auth/refresh', '/auth/forgot-password', '/auth/reset-password']

function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const { refreshToken } = useAuthStore.getState()
      if (!refreshToken) throw new Error('Aucun jeton de rafraîchissement')

      const response = await axios.post(`${baseURL}/auth/refresh`, {
        refreshToken,
      })
      const data = response.data?.data ?? response.data
      if (!data?.accessToken || !data?.refreshToken) {
        throw new Error('Réponse de rafraîchissement incomplète')
      }
      useAuthStore.getState().setTokens(data.accessToken, data.refreshToken)
      return data.accessToken as string
    })().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

// Response interceptor - Handle errors and token refresh
apiClient.interceptors.response.use(
  (response) => {
    return response.data as any
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }
    const isPublicAuthCall = PUBLIC_AUTH_ROUTES.some((route) => originalRequest?.url?.startsWith(route))

    // 401 : le jeton d'accès a expiré → un seul essai de rafraîchissement.
    // Pas pour les appels publics (un mauvais mot de passe renvoie aussi 401).
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isPublicAuthCall) {
      originalRequest._retry = true

      try {
        const newAccessToken = await refreshAccessToken()
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        return apiClient(originalRequest)
      } catch {
        // Session terminée (durée maximale atteinte, déconnexion, compte désactivé) :
        // on vide la session ; ProtectedRoute renvoie vers /login.
        useAuthStore.getState().logout()
      }
    }

    return Promise.reject(error)
  }
)

export default apiClient
