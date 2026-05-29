import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { getGlobalActivity } from '../../api/client'
import { cn } from '../../lib/utils'
import { Activity, FileText, RefreshCw } from 'lucide-react'
import { format, isToday, isYesterday, isSameDay } from 'date-fns'
import type { GlobalActivityItem } from '../../types'

function dayLabel(date: Date): string {
  if (isToday(date)) return 'Today'
  if (isYesterday(date)) return 'Yesterday'
  return format(date, 'EEEE, MMM d')
}

function groupByDay(items: GlobalActivityItem[]): Array<{ label: string; date: Date; items: GlobalActivityItem[] }> {
  const groups: Array<{ label: string; date: Date; items: GlobalActivityItem[] }> = []
  for (const item of items) {
    const d = new Date(item.created_at)
    const existing = groups.find(g => isSameDay(g.date, d))
    if (existing) {
      existing.items.push(item)
    } else {
      groups.push({ label: dayLabel(d), date: d, items: [item] })
    }
  }
  return groups
}

export function ActivityFeedPage() {
  const navigate = useNavigate()

  const { data: activity = [], isLoading, refetch } = useQuery({
    queryKey: ['global-activity'],
    queryFn: () => getGlobalActivity(200),
    staleTime: 30_000,
  })

  const groups = groupByDay(activity)

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-3">
          <Activity className="w-6 h-6 text-indigo-400" />
          <h2 className="text-2xl font-bold text-[var(--text-primary)]">Activity Feed</h2>
        </div>
        <button
          onClick={() => refetch()}
          className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
      <p className="text-[var(--text-muted)] text-sm mb-8">Everything that happened, across all projects.</p>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(10)].map((_, i) => (
            <div key={i} className="bg-[var(--bg-surface)] h-14 rounded-xl animate-pulse border border-[var(--border)]" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-[var(--text-muted)]">
          <Activity className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-[var(--text-secondary)]">No activity yet</p>
          <p className="text-sm mt-1">Changes to tasks will appear here</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(group => (
            <div key={group.label}>
              <div className="flex items-center gap-3 mb-3">
                <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">{group.label}</span>
                <div className="flex-1 h-px bg-[var(--border)]" />
                <span className="text-xs text-[var(--text-muted)]">{group.items.length} events</span>
              </div>
              <div className="space-y-1.5">
                {group.items.map((item, i) => (
                  <ActivityRow key={i} item={item} onNavigate={() => navigate(`/projects/${item.project_id}`)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ActivityRow({ item, onNavigate }: { item: GlobalActivityItem; onNavigate: () => void }) {
  return (
    <div
      onClick={onNavigate}
      className={cn(
        'flex items-start gap-3 px-4 py-3 rounded-xl border cursor-pointer hover:border-[var(--text-muted)] transition-all group',
        item.entry_type === 'note'
          ? 'bg-indigo-500/8 border-indigo-500/15'
          : 'bg-[var(--bg-surface)] border-[var(--border)]',
      )}
    >
      {/* project color dot */}
      <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: item.project_color }} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-medium text-[var(--text-muted)] truncate">{item.project_name}</span>
          <span className="text-xs text-[var(--text-muted)]">·</span>
          <span className="text-xs text-[var(--text-muted)] truncate">{item.task_title}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {item.entry_type === 'note'
            ? <FileText className="w-3 h-3 text-indigo-400 shrink-0" />
            : <RefreshCw className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          }
          <p className={cn('text-sm truncate', item.entry_type === 'note' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]')}>
            {item.content}
          </p>
        </div>
      </div>

      <span className="text-xs text-[var(--text-muted)] shrink-0 mt-0.5">
        {format(new Date(item.created_at), 'HH:mm')}
      </span>
    </div>
  )
}
