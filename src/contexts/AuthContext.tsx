import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react'
import { supabase } from '../config/supabase'
import type { Session } from '@supabase/supabase-js'
import type { UserProfile, ThemeKey, UserRole } from '../types'
import { useTheme } from './ThemeContext'

interface AuthContextValue {
    session: Session | null
    userProfile: UserProfile | null
    loading: boolean
    signIn: (email: string, password: string) => Promise<void>
    signOut: () => Promise<void>
    viewRole: UserRole | null
    viewClinicId: string | null
    activeRole: UserRole
    activeClinicId: string
    switchView: (clinicId: string | null, role: UserRole | null) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

const IMPERSONATE_KEY = 'impersonate_state'

interface ImpersonateState {
    viewClinicId: string | null
    viewRole: UserRole | null
}

function loadImpersonateState(): ImpersonateState | null {
    try {
        const raw = localStorage.getItem(IMPERSONATE_KEY)
        if (!raw) return null
        return JSON.parse(raw) as ImpersonateState
    } catch {
        return null
    }
}

function saveImpersonateState(state: ImpersonateState | null) {
    try {
        if (state) {
            localStorage.setItem(IMPERSONATE_KEY, JSON.stringify(state))
        } else {
            localStorage.removeItem(IMPERSONATE_KEY)
        }
    } catch {
        // ignore
    }
}

// ─── User Row from DB (snake_case) ──────────────────────────────────────────
interface UserRow {
    id: string
    clinic_id: string
    email: string
    name: string
    role: UserProfile['role']
    avatar_url?: string
    specialization?: string
    bookmarks: string[]
    theme_key?: string
    can_impersonate_local?: boolean
    created_at: string
}

function toUserProfile(row: UserRow): UserProfile {
    return {
        id: row.id,
        clinicId: row.clinic_id ?? '',
        email: row.email,
        displayName: row.name,
        role: row.role,
        avatarUrl: row.avatar_url,
        specialization: row.specialization,
        bookmarks: row.bookmarks ?? [],
        canImpersonateLocal: row.can_impersonate_local ?? false,
        createdAt: row.created_at,
    }
}

async function fetchUserProfile(id: string): Promise<{ profile: UserProfile | null; themeKey?: string }> {
    const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single()

    if (error || !data) {
        console.error('[AuthContext] Failed to fetch user profile:', error?.message)
        return { profile: null }
    }

    const row = data as UserRow
    return { profile: toUserProfile(row), themeKey: row.theme_key }
}

// ─── Provider ────────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(null)
    const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
    const [loading, setLoading] = useState(true)
    const [viewRole, setViewRole] = useState<UserRole | null>(null)
    const [viewClinicId, setViewClinicId] = useState<string | null>(null)
    const { applyThemeFromDB } = useTheme()

    useEffect(() => {
        supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
            const session = data.session;
            setSession(session);
            if (!session) setLoading(false);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
            setSession(session);
            if (!session) {
                setUserProfile(null);
                setViewRole(null);
                setViewClinicId(null);
                saveImpersonateState(null);
                setLoading(false);
            }
        });

        return () => subscription.unsubscribe();
    }, [])

    useEffect(() => {
        let active = true

        const loadProfile = async () => {
            if (!session?.user) return

            try {
                const { profile, themeKey } = await fetchUserProfile(session.user.id)
                if (active) {
                    setUserProfile(profile)
                    if (themeKey) applyThemeFromDB(themeKey as ThemeKey)

                    if (profile?.role === 'super_admin' || (profile?.role === 'doctor' && profile?.canImpersonateLocal)) {
                        const saved = loadImpersonateState()
                        if (saved) {
                            if (profile.role === 'doctor') {
                                setViewClinicId(profile.clinicId)
                                setViewRole(saved.viewRole === 'super_admin' ? null : saved.viewRole)
                            } else {
                                setViewClinicId(saved.viewClinicId)
                                setViewRole(saved.viewRole)
                            }
                        }
                    }
                }
            } catch (err) {
                console.error('[AuthContext] Error loading profile:', err)
            } finally {
                if (active) setLoading(false)
            }
        }

        loadProfile()

        return () => { active = false }
    }, [session, applyThemeFromDB])

    const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw new Error(error.message)
    }

    const signOut = async () => {
        await supabase.auth.signOut()
        setUserProfile(null)
        setViewRole(null)
        setViewClinicId(null)
        saveImpersonateState(null)
    }

    const switchView = (clinicId: string | null, role: UserRole | null) => {
        const isSuperAdmin = userProfile?.role === 'super_admin'
        const isLocalImpersonator = userProfile?.role === 'doctor' && userProfile?.canImpersonateLocal === true
        if (!isSuperAdmin && !isLocalImpersonator) return

        let finalClinicId = clinicId
        let finalRole = role

        if (isLocalImpersonator) {
            finalClinicId = userProfile.clinicId
            if (role === 'super_admin') return
        }

        setViewClinicId(finalClinicId)
        setViewRole(finalRole)
        if (finalClinicId || finalRole) {
            saveImpersonateState({ viewClinicId: finalClinicId, viewRole: finalRole })
        } else {
            saveImpersonateState(null)
        }
    }

    const activeRole: UserRole = viewRole || userProfile?.role || 'nurse'
    const activeClinicId: string = viewClinicId || userProfile?.clinicId || ''

    return (
        <AuthContext.Provider value={{
            session, userProfile, loading, signIn, signOut,
            viewRole, viewClinicId, activeRole, activeClinicId, switchView,
        }}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const ctx = useContext(AuthContext)
    if (!ctx) throw new Error('useAuth must be used within AuthProvider')
    return ctx
}
