import { supabase } from '../config/supabase';

// ─── DB Row shape (snake_case) ────────────────────────────────────────────────
interface ClinicSettingsRow {
    id: number;
    clinic_id: string;
    name: string;
    address: string;
    phone: string;
    logo_url: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface ClinicSettingsData {
    id: string;
    name: string;
    address: string;
    phone: string;
    logoUrl?: string | null;
    createdAt?: string;
}

function toSettings(row: ClinicSettingsRow): ClinicSettingsData {
    return {
        id: row.clinic_id,
        name: row.name,
        address: row.address,
        phone: row.phone,
        logoUrl: row.logo_url ?? undefined,
        createdAt: row.created_at,
    };
}

export const clinicSettingsService = {

    async get(clinicId: string): Promise<ClinicSettingsData | null> {
        const { data, error } = await supabase
            .from('clinic_settings')
            .select('*')
            .eq('clinic_id', clinicId)
            .maybeSingle();

        if (error) throw new Error(`[clinicSettingsService.get] ${error.message}`);
        return data ? toSettings(data) : null;
    },

    async update(
        clinicId: string,
        data: Partial<Pick<ClinicSettingsData, 'name' | 'address' | 'phone' | 'logoUrl'>>
    ): Promise<void> {
        const row: Partial<ClinicSettingsRow> = {
            clinic_id: clinicId,
            updated_at: new Date().toISOString(),
        };
        if (data.name !== undefined) row.name = data.name;
        if (data.address !== undefined) row.address = data.address;
        if (data.phone !== undefined) row.phone = data.phone;
        if (data.logoUrl !== undefined) row.logo_url = data.logoUrl ?? null;

        console.log('準備寫入資料庫的 Row:', row, ' 目標 ClinicId:', clinicId);

        const { error } = await supabase
            .from('clinic_settings')
            .update(row)
            .eq(row.clinic_id !== undefined ? 'clinic_id' : 'id', clinicId);

        if (error) throw new Error(`[clinicSettingsService.update] ${error.message}`);
    },

    async uploadLogo(clinicId: string, file: File): Promise<string> {
        try {
            const fileExt = file.name.split('.').pop() || 'png';
            const filePath = `${clinicId}/logo_${Date.now()}.${fileExt}`;

            const { error: uploadError } = await supabase.storage
                .from('clinic_assets')
                .upload(filePath, file, { upsert: true });

            if (uploadError) {
                throw new Error(`Logo 上傳失敗：${uploadError.message}`);
            }

            const { data } = supabase.storage
                .from('clinic_assets')
                .getPublicUrl(filePath);

            if (!data?.publicUrl) {
                throw new Error('Logo 上傳成功，但無法取得公開網址。');
            }

            return data.publicUrl;
        } catch (err) {
            if (err instanceof Error && err.message.startsWith('Logo')) throw err;
            throw new Error(
                `Logo 上傳失敗：${err instanceof Error ? err.message : String(err)}`
            );
        }
    },
};
