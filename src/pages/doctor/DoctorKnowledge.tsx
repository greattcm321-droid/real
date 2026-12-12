import { useSearchParams } from 'react-router-dom'

const TOPIC_LABELS: Record<string, string> = {
    shanghanlun: '傷寒論',
    bencaogangmu: '本草綱目',
}

export default function DoctorKnowledge() {
    const [searchParams] = useSearchParams()
    const topic = searchParams.get('topic') ?? ''
    const topicLabel = TOPIC_LABELS[topic]

    return (
        <div className="p-8 bg-theme-bg min-h-screen">
            <h1 className="text-2xl font-bold text-theme-primary mb-2">
                {topicLabel ? `知識庫 — ${topicLabel}` : '知識庫'}
            </h1>
            <p className="text-theme-text-muted">
                {topicLabel ? `${topicLabel}主題查詢 — ` : ''}古籍經典、藥對、方劑查詢 — Placeholder
            </p>
        </div>
    )
}
