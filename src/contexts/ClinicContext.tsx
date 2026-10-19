import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react'
import { supabase } from '../config/supabase'
import { useAuth } from './AuthContext'

export interface ClinicSettings {
    id: number
    name: string
    address: string
    phone: string
    logoUrl: string | null
}

interface ClinicContextValue {
    clinic: ClinicSettings | null
    loading: boolean
    fetchClinic: () => Promise<void>
}

const ClinicContext = createContext<ClinicContextValue | null>(null)

export function ClinicProvider({ children }: { children: ReactNode }) {
    const { session, activeClinicId } = useAuth()
    const [clinic, setClinic] = useState<ClinicSettings | null>(null)
    const [loading, setLoading] = useState(true)

    const fetchClinic = useCallback(async () => {
        setLoading(true)
        try {
            const { data, error } = await supabase
                .from('clinic_settings')
                .select('*')
                .eq('clinic_id', activeClinicId)
                .maybeSingle()

            if (error) {
                console.error('[ClinicContext] fetch failed:', error.message)
                return
            }
            if (data) {
                setClinic({
                    id: data.id,
                    name: data.name,
                    address: data.address,
                    phone: data.phone,
                    logoUrl: data.logo_url,
                })
            }
        } finally {
            setLoading(false)
        }
    }, [activeClinicId])

    useEffect(() => {
        if (session && activeClinicId) {
            fetchClinic()
        }
    }, [session, activeClinicId, fetchClinic])

    return (
        <ClinicContext.Provider value={{ clinic, loading, fetchClinic }}>
            {children}
        </ClinicContext.Provider>
    )
}

export function useClinicStore() {
    const ctx = useContext(ClinicContext)
    if (!ctx) throw new Error('useClinicStore must be used within ClinicProvider')
    return ctx
}
