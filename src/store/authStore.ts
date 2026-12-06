import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { User, Role } from '../api/types'

export interface AuthState {
  user: User | null
  isAuthenticated: boolean

  setAuth: (user: User) => void
  setUser: (user: User) => void
  logout: () => void
  isAdmin: () => boolean
  isSchoolAdmin: () => boolean
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,

      setAuth: (user: User) => {
        set({ user, isAuthenticated: true })
      },

      setUser: (user: User) => {
        set({ user })
      },

      logout: () => {
        set({ user: null, isAuthenticated: false })
      },

      isAdmin: () => {
        const state = get()
        return state.user?.role === Role.ADMIN_BAAWA
      },

      isSchoolAdmin: () => {
        const state = get()
        return state.user?.role === Role.ADMIN_SCHOOL
      },
    }),
    {
      name: 'auth-store',
      storage: {
        getItem: (key) => {
          const value = sessionStorage.getItem(key)
          return value ? JSON.parse(value) : null
        },
        setItem: (key, value) => sessionStorage.setItem(key, JSON.stringify(value)),
        removeItem: (key) => sessionStorage.removeItem(key),
      },
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)
