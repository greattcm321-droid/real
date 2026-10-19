import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { UserRole } from '../types'
import LoadingSpinner from '../components/ui/LoadingSpinner'

interface Props {
    allowedRoles?: UserRole[]
}

export default function ProtectedRoute({ allowedRoles }: Props) {
    const { session, userProfile, activeRole, activeClinicId, loading } = useAuth()

    if (loading) return <LoadingSpinner fullScreen />
    if (!session) return <Navigate to="/login" replace />

    if (allowedRoles && userProfile && !allowedRoles.includes(activeRole)) {
        return <Navigate to="/" replace />
    }

    // super_admin without impersonation doesn't need clinicId
    if (
        userProfile &&
        activeRole !== 'super_admin' &&
        !activeClinicId
    ) {
        return <Navigate to="/login" replace />
    }

    return <Outlet />
}
