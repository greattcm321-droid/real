import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, Building2, Stethoscope, ArrowLeftRight } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../config/supabase'
import type { UserRole } from '../types'

interface UserRow {
    clinic_id: string | null
}

const ROLE_OPTIONS_FULL: { value: UserRole; label: string }[] = [
    { value: 'super_admin', label: '超級管理員' },
    { value: 'clinic_admin', label: '診所管理員' },
    { value: 'doctor', label: '醫師' },
    { value: 'nurse', label: '護士' },
]

const ROLE_OPTIONS_LOCAL: { value: UserRole; label: string }[] = [
    { value: 'clinic_admin', label: '診所管理員' },
    { value: 'doctor', label: '醫師' },
    { value: 'nurse', label: '護士' },
]

const ROLE_HOME: Partial<Record<UserRole, string>> = {
    super_admin: '/superadmin',
    clinic_admin: '/admin',
    doctor: '/doctor',
    nurse: '/nurse',
}

export default function RoleSwitcher() {
    const { userProfile, viewRole, viewClinicId, switchView } = useAuth()
    const navigate = useNavigate()

    const isSuperAdmin = userProfile?.role === 'super_admin'
    const isLocalImpersonator = userProfile?.role === 'doctor' && userProfile?.canImpersonateLocal === true

    const [clinicIds, setClinicIds] = useState<string[]>([])
    const [selectedClinic, setSelectedClinic] = useState<string>(viewClinicId || '')
    const [selectedRole, setSelectedRole] = useState<UserRole>(viewRole || (isSuperAdmin ? 'super_admin' : 'doctor'))
    const [expanded, setExpanded] = useState(false)

    const isImpersonating = viewRole !== null && viewRole !== userProfile?.role

    useEffect(() => {
        if (!isSuperAdmin) return
        const fetchClinics = async () => {
            const { data, error } = await supabase
                .from('users')
                .select('clinic_id')
            if (error) {
                console.error('[RoleSwitcher] Failed to load clinic IDs:', error.message)
                return
            }
            const unique = Array.from(
                new Set((data as UserRow[]).map(r => r.clinic_id).filter((id): id is string => !!id))
            ).sort()
            setClinicIds(unique)
        }
        fetchClinics()
    }, [isSuperAdmin])

    useEffect(() => {
        setSelectedClinic(viewClinicId || (isLocalImpersonator ? userProfile?.clinicId || '' : ''))
        setSelectedRole(viewRole || (isSuperAdmin ? 'super_admin' : 'doctor'))
    }, [viewRole, viewClinicId, isSuperAdmin, isLocalImpersonator, userProfile?.clinicId])

    if (!isSuperAdmin && !isLocalImpersonator) return null

    const roleOptions = isSuperAdmin ? ROLE_OPTIONS_FULL : ROLE_OPTIONS_LOCAL

    const handleRoleChange = (role: UserRole) => {
        setSelectedRole(role)
        if (isSuperAdmin && role === 'super_admin') {
            setSelectedClinic('')
        }
    }

    const handleSwitch = () => {
        if (isSuperAdmin && selectedRole !== 'super_admin' && !selectedClinic) {
            alert('請先選擇一間診所')
            return
        }
        const clinicId = isLocalImpersonator
            ? userProfile!.clinicId
            : (selectedRole === 'super_admin' ? '' : selectedClinic)
        switchView(clinicId || null, selectedRole)
        setExpanded(false)
        navigate(ROLE_HOME[selectedRole] || '/superadmin')
    }

    return (
        <div
            className={`flex items-center gap-2 rounded-lg border-2 px-2 py-1 transition-all ${
                isImpersonating
                    ? 'border-amber-400 bg-amber-50'
                    : 'border-amber-300/50 bg-amber-50/30'
            }`}
        >
            <Eye
                size={14}
                className={`shrink-0 ${isImpersonating ? 'text-amber-600' : 'text-amber-500'}`}
            />

            {isImpersonating && (
                <span className="text-[10px] font-bold text-amber-700 whitespace-nowrap hidden lg:inline">
                    模擬模式
                </span>
            )}

            <button
                onClick={() => setExpanded(!expanded)}
                className="flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-800 transition-colors whitespace-nowrap"
                title="切換視角"
            >
                <ArrowLeftRight size={12} />
                <span className="hidden sm:inline">切換視角</span>
            </button>

            {expanded && (
                <>
                    {isSuperAdmin && (
                        <div className="flex items-center gap-1">
                            <Building2 size={12} className="text-amber-600 shrink-0" />
                            <select
                                value={selectedClinic}
                                onChange={e => setSelectedClinic(e.target.value)}
                                disabled={selectedRole === 'super_admin'}
                                className="text-[11px] font-bold bg-white border border-amber-300 rounded px-1.5 py-0.5 text-amber-800 outline-none focus:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed max-w-[120px]"
                            >
                                <option value="">全域 (Global)</option>
                                {clinicIds.map(id => (
                                    <option key={id} value={id}>{id}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex items-center gap-1">
                        <Stethoscope size={12} className="text-amber-600 shrink-0" />
                        <select
                            value={selectedRole}
                            onChange={e => handleRoleChange(e.target.value as UserRole)}
                            className="text-[11px] font-bold bg-white border border-amber-300 rounded px-1.5 py-0.5 text-amber-800 outline-none focus:border-amber-500 max-w-[90px]"
                        >
                            {roleOptions.map(r => (
                                <option key={r.value} value={r.value}>{r.label}</option>
                            ))}
                        </select>
                    </div>

                    <button
                        onClick={handleSwitch}
                        className="text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white rounded px-2 py-0.5 transition-colors whitespace-nowrap"
                    >
                        確認切換
                    </button>
                </>
            )}
        </div>
    )
}
