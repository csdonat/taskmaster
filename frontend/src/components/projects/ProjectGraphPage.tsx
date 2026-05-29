import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { getProjects } from '../../api/client'
import { HEALTH_COLOR, HEALTH_LABEL, cn } from '../../lib/utils'
import { Network, AlertCircle, CheckCircle2, Clock, TrendingDown } from 'lucide-react'

export function ProjectGraphPage() {
  const navigate = useNavigate()

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', false],
    queryFn: () => getProjects(false),
  })

  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-2">
        <Network className="w-6 h-6 text-indigo-400" />
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Project Graph</h2>
      </div>
      <p className="text-[var(--text-muted)] text-sm mb-8">
        Task dependency graphs live inside each project. This view shows a health overview across all projects.
      </p>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-[var(--bg-surface)] h-32 rounded-xl animate-pulse border border-[var(--border)]" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-[var(--text-muted)]">
          <Network className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-[var(--text-secondary)]">No projects yet</p>
        </div>
      ) : (
        <>
          {/* summary bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <SummaryCard
              label="Total projects"
              value={projects.length}
              icon={<Network className="w-5 h-5 text-indigo-400" />}
            />
            <SummaryCard
              label="Total tasks"
              value={projects.reduce((s, p) => s + (p.stats?.total ?? 0), 0)}
              icon={<CheckCircle2 className="w-5 h-5 text-green-400" />}
            />
            <SummaryCard
              label="In progress"
              value={projects.reduce((s, p) => s + (p.stats?.in_progress ?? 0), 0)}
              icon={<Clock className="w-5 h-5 text-blue-400" />}
            />
            <SummaryCard
              label="Overdue"
              value={projects.reduce((s, p) => s + (p.stats?.overdue ?? 0), 0)}
              icon={<AlertCircle className="w-5 h-5 text-red-400" />}
              highlight
            />
          </div>

          {/* project health grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[...projects].sort((a, b) => (a.stats?.health_score ?? 100) - (b.stats?.health_score ?? 100)).map(p => {
              const health = p.stats?.health_score ?? 100
              const stats = p.stats
              return (
                <div
                  key={p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-5 cursor-pointer hover:border-[var(--text-muted)] transition-all group relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 right-0 h-1 rounded-t-xl" style={{ backgroundColor: p.color }} />

                  <div className="flex items-center gap-2 mt-1 mb-3">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <h3 className="font-semibold text-[var(--text-primary)] truncate flex-1">{p.name}</h3>
                    <span className={cn('text-xs font-bold', HEALTH_COLOR(health))}>{Math.round(health)}%</span>
                  </div>

                  {/* health bar */}
                  <div className="h-2 bg-[var(--bg-raised)] rounded-full overflow-hidden mb-3">
                    <div
                      className={cn('h-full rounded-full transition-all', health >= 75 ? 'bg-green-500' : health >= 50 ? 'bg-yellow-500' : health >= 25 ? 'bg-orange-500' : 'bg-red-500')}
                      style={{ width: `${health}%` }}
                    />
                  </div>

                  {stats && (
                    <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
                      <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-green-400" />{stats.done} done</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3 text-indigo-400" />{stats.in_progress} active</span>
                      {stats.overdue > 0 && (
                        <span className="flex items-center gap-1 text-red-400"><AlertCircle className="w-3 h-3" />{stats.overdue} overdue</span>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-indigo-400 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    Open project → view task graph
                  </p>
                </div>
              )
            })}
          </div>

          {projects.some(p => (p.stats?.health_score ?? 100) < 50) && (
            <div className="mt-6 flex items-center gap-2 text-sm text-orange-400 bg-orange-500/10 border border-orange-500/20 rounded-xl px-4 py-3">
              <TrendingDown className="w-4 h-4 shrink-0" />
              Some projects have low health scores. Open them to view and unblock tasks.
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SummaryCard({ label, value, icon, highlight }: { label: string; value: number; icon: React.ReactNode; highlight?: boolean }) {
  return (
    <div className={cn('bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-5 py-4', highlight && value > 0 && 'border-red-500/30 bg-red-500/5')}>
      <div className="flex items-center gap-2 mb-2">{icon}<span className="text-xs text-[var(--text-muted)]">{label}</span></div>
      <div className={cn('text-2xl font-bold text-[var(--text-primary)]', highlight && value > 0 && 'text-red-400')}>{value}</div>
    </div>
  )
}
