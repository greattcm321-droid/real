import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Save, Loader2, Building2, MapPin, Phone, Image as ImageIcon, Upload } from 'lucide-react'
import { useClinicStore } from '../../contexts/ClinicContext'
import { useAuth } from '../../contexts/AuthContext'
import { clinicSettingsService } from '../../services/clinicSettingsService'

const schema = z.object({
    name: z.string().min(1, '診所名稱為必填'),
    address: z.string().min(1, '地址為必填'),
    phone: z.string().min(1, '電話號碼為必填'),
    logoUrl: z.string().optional().nullable(),
})

type FormData = z.infer<typeof schema>

export default function ClinicSettingsPage() {
    const { clinic, loading, fetchClinic } = useClinicStore()
    const { activeClinicId } = useAuth()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [uploading, setUploading] = useState(false)

    const {
        register,
        handleSubmit,
        reset,
        watch,
        setValue,
        formState: { errors, isSubmitting },
    } = useForm<FormData>({
        resolver: zodResolver(schema),
        defaultValues: {
            name: '',
            address: '',
            phone: '',
            logoUrl: '',
        },
    })

    useEffect(() => {
        if (clinic) {
            reset({
                name: clinic.name,
                address: clinic.address,
                phone: clinic.phone,
                logoUrl: clinic.logoUrl ?? '',
            })
        }
    }, [clinic, reset])

    const logoUrl = watch('logoUrl')

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return

        if (!['image/png', 'image/jpeg'].includes(file.type)) {
            toast.error('僅支援 PNG 或 JPEG 圖片格式')
            return
        }
        if (file.size > 2 * 1024 * 1024) {
            toast.error('圖片大小請低於 2MB')
            return
        }
        if (!activeClinicId) {
            toast.error('無法取得診所資訊，請重新整理頁面後再試')
            return
        }

        setUploading(true)
        try {
            const url = await clinicSettingsService.uploadLogo(activeClinicId, file)
            setValue('logoUrl', url, { shouldDirty: true })
            toast.success('Logo 已上傳，記得按「儲存設定」完成更新')
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Logo 上傳失敗，請稍後再試')
        } finally {
            setUploading(false)
        }
    }

    const onSubmit = async (values: FormData) => {
        console.log('準備寫入的表單資料：', values);

        if (!activeClinicId) {
            toast.error('無法取得診所資訊，請重新整理頁面後再試')
            return
        }

        try {
            await clinicSettingsService.update(activeClinicId, {
                name: values.name,
                address: values.address,
                phone: values.phone,
                logoUrl: values.logoUrl ? values.logoUrl : null,
            });
        } catch (err) {
            console.error('資料庫寫入錯誤：', err)
            toast.error(err instanceof Error ? err.message : '儲存失敗，請稍後再試')
            return
        }

        await fetchClinic()
        toast.success('診所設定已成功更新')
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="animate-spin text-theme-primary" size={28} />
            </div>
        )
    }

    const fields = [
        { key: 'name' as const, label: '診所名稱', icon: Building2, placeholder: '例：杞子中醫診所', required: true },
        { key: 'address' as const, label: '地址', icon: MapPin, placeholder: '例：香港中環德輔道中1號', required: true },
        { key: 'phone' as const, label: '電話號碼', icon: Phone, placeholder: '例：2525 0000', required: true },
    ]

    return (
        <div className="space-y-6 animate-fade-in max-w-2xl">
            <div>
                <h2 className="text-xl font-bold text-theme-text">診所設定</h2>
                <p className="text-theme-text-muted text-sm mt-0.5">
                    管理診所基本資訊，更新後全站即時同步顯示。
                </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="card p-6 rounded-lg space-y-5">
                <div>
                    <label className="flex items-center gap-1.5 text-sm font-bold text-theme-text mb-1.5">
                        <ImageIcon size={15} className="text-theme-text-muted" />
                        診所 Logo
                    </label>
                    <div className="flex items-center gap-4">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png, image/jpeg"
                            className="hidden"
                            onChange={handleFileChange}
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="w-24 h-24 shrink-0 rounded-lg border-2 border-dashed border-theme-border hover:border-theme-primary/60 bg-theme-bg flex items-center justify-center overflow-hidden transition-all disabled:opacity-50"
                            title="點擊上傳 Logo"
                        >
                            {logoUrl ? (
                                <img src={logoUrl} alt="診所 Logo" className="w-full h-full object-contain" />
                            ) : (
                                <ImageIcon size={28} className="text-theme-text-muted" />
                            )}
                        </button>
                        <div className="space-y-1.5">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="flex items-center gap-1.5 px-4 py-2 border border-theme-border rounded-lg text-sm font-bold text-theme-text hover:border-theme-primary hover:text-theme-primary transition-all disabled:opacity-50"
                            >
                                {uploading ? (
                                    <Loader2 size={15} className="animate-spin" />
                                ) : (
                                    <Upload size={15} />
                                )}
                                {uploading ? '上傳中...' : '上傳 Logo'}
                            </button>
                            <p className="text-theme-text-muted text-xs">PNG 或 JPEG，2MB 以下</p>
                        </div>
                    </div>
                </div>

                {fields.map(({ key, label, icon: Icon, placeholder, required }) => (
                    <div key={key}>
                        <label className="flex items-center gap-1.5 text-sm font-bold text-theme-text mb-1.5">
                            <Icon size={15} className="text-theme-text-muted" />
                            {label}
                            {required && <span className="text-red-500">*</span>}
                        </label>
                        <input
                            {...register(key)}
                            type="text"
                            placeholder={placeholder}
                            className={`w-full px-3.5 py-2.5 rounded-lg border bg-theme-bg text-theme-text text-sm transition-all
                                focus:outline-none focus:ring-2 focus:ring-theme-primary/40 focus:border-theme-primary
                                ${errors[key] ? 'border-red-400 focus:ring-red-400/30 focus:border-red-400' : 'border-theme-border hover:border-theme-primary/40'}`}
                        />
                        {errors[key] && (
                            <p className="text-red-500 text-xs mt-1 font-medium">{errors[key]?.message}</p>
                        )}
                    </div>
                ))}

                <div className="flex justify-end pt-2">
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="flex items-center gap-2 px-5 py-2.5 bg-theme-primary text-white text-sm font-bold rounded-lg shadow-md hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
                    >
                        {isSubmitting ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <Save size={16} />
                        )}
                        {isSubmitting ? '儲存中...' : '儲存設定'}
                    </button>
                </div>
            </form>
        </div>
    )
}
