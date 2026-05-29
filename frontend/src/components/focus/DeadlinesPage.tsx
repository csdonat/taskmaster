import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { getUpcomingDeadlines } from '../../api/client'
import { PRIORITY_COLORS, cn } from '../../lib/utils'
import { Calendar, CheckCircle2 } from 'lucide-react'
import { format } from 'date-fns'
import type { DeadlineItem } from '../../types'

export function DeadlinesPage() {
  const navigate = useNavigate()
  const { data: deadlines = [], isLoading } = useQuery({
    queryKey: ['deadlines'],
    queryFn: () => getUpcomingDeadlines(14),
  })

  const today = deadlines.filter(d => d.days_until_due === 0)
  const thisWeek = deadlines.filter(d => d.days_until_due > 0 && d.days_until_due <= 7)
  const twoWeeks = deadlines.filter(d => d.days_until_due > 7)

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center gap-3 mb-2">
        <Calendar className="w-6 h-6 text-indigo-400" />
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Upcoming Deadlines</h2>
      </div>
      <p className="text-[var(--text-muted)] text-sm mb-8">Tasks with due dates in the next 14 days.</p>

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => <div key={i} className="bg-[var(--bg-surface)] h-14 rounded-xl animate-pulse border border-[var(--border)]" />)}
        </div>
      ) : deadlines.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-[var(--text-muted)]">
          <CheckCircle2 className="w-12 h-12 mb-4" />
          <p className="text-[var(--text-secondary)] text-lg font-medium">No deadlines in the next 14 days</p>
        </div>
      ) : (
        <div className="space-y-8">
          {today.length > 0 && (
            <DeadlineGroup title="Due Today" items={today} accent="text-red-400" onNavigate={id => navigate(`/projects/${id}`)} />
          )}
          {thisWeek.length > 0 && (
            <DeadlineGroup title="This Week" items={thisWeek} accent="text-orange-400" onNavigate={id => navigate(`/projects/${id}`)} />
          )}
          {twoWeeks.length > 0 && (
            <DeadlineGroup title="Next 2 Weeks" items={twoWeeks} accent="text-[var(--text-secondary)]" onNavigate={id => navigate(`/projects/${id}`)} />
          )}
        </div>
      )}
    </div>
  )
}

function DeadlineGroup({ title, items, accent, onNavigate }: {
  title: string; items: DeadlineItem[]; accent: string; onNavigate: (projectId: string) => void
}) {
  return (
    <div>
      <h3 className={cn('text-sm font-semibold mb-3', accent)}>{title}</h3>
      <div className="space-y-1.5">
        {items.map(d => (
          <div
            key={d.task_id}
            onClick={() => onNavigate(d.project_id)}
            className="flex items-center gap-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-4 py-3 cursor-pointer hover:border-[var(--text-muted)] transition-all group"
          >
            <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.project_color }} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)] truncate">{d.task_title}</p>
              <p className="text-xs text-[var(--text-muted)]">{d.project_name}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={cn('text-xs px-2 py-1 rounded-full border', PRIORITY_COLORS[d.priority])}>
                {d.priority}
              </span>
              <span className={cn('text-xs font-medium', d.days_until_due === 0 ? 'text-red-400' : d.days_until_due <= 3 ? 'text-orange-400' : 'text-[var(--text-muted)]')}>
                {d.days_until_due === 0 ? 'Today' : `${d.days_until_due}d`}
              </span>
              <span className="text-xs text-[var(--text-muted)] hidden sm:block">
                {format(new Date(d.due_date), 'MMM d, HH:mm')}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
