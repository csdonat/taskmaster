import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Plus, Trash2, AlertTriangle, Clock, ExternalLink, History, FileText, X, Network,
  CheckCircle2, ArrowRight, AlertCircle,
} from 'lucide-react'
import { getTasks, getProjects, deleteTask, updateTask, getProjectHistory } from '../../api/client'
import { STATUS_COLORS, STATUS_LABELS, PRIORITY_COLORS, URGENCY_COLORS, cn } from '../../lib/utils'
import type { Task, TaskStatus } from '../../types'
import { TaskPanel } from '../tasks/TaskPanel'
import { TaskCreateModal } from '../tasks/TaskCreateModal'
import { TaskGraphView } from '../tasks/TaskGraphView'
import { format, formatDistanceToNow } from 'date-fns'

const STATUS_ORDER: TaskStatus[] = ['in_progress', 'waiting', 'blocked', 'todo', 'review', 'done', 'cancelled']

type ViewMode = 'list' | 'graph'

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [showHistory, setShowHistory] = useState(true)
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all')
  const [sortBy, setSortBy] = useState<'created' | 'priority' | 'due_date'>('created')
  const [viewMode, setViewMode] = useState<ViewMode>('list')

  const { data: projects = [] } = useQuery({ queryKey: ['projects', false], queryFn: () => getProjects(false) })
  const project = projects.find(p => p.id === id)

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', id],
    queryFn: () => getTasks(id!),
    enabled: !!id,
  })

  const deleteMut = useMutation({
    mutationFn: deleteTask,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', id] })
      setSelectedTaskId(null)
    },
  })

  const statusUpdateMut = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskStatus }) =>
      updateTask(taskId, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', id] })
      qc.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const filtered = tasks
    .filter(t => statusFilter === 'all' || t.status === statusFilter)
    .sort((a, b) => {
      if (sortBy === 'priority') {
        const pw = { low: 0, medium: 1, high: 2, critical: 3 }
        return pw[b.priority] - pw[a.priority]
      }
      if (sortBy === 'due_date') {
        if (!a.due_date) return 1
        if (!b.due_date) return -1
        return new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

  const selectedTask = selectedTaskId ? tasks.find(t => t.id === selectedTaskId) ?? null : null

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-base)]">
      {/* ── Left: task list (narrow) ── */}
      <div className="w-80 shrink-0 border-r border-[var(--border)] flex flex-col overflow-hidden bg-[var(--bg-surface)]">
        {/* Header */}
        <div className="px-4 py-4 border-b border-[var(--border)] shrink-0">
          <div className="flex items-center gap-2 mb-3">
            <button
              onClick={() => navigate('/')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {project && (
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
                <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">{project.name}</h2>
              </div>
            )}
          </div>

          {/* View mode toggle */}
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-raised)] rounded-lg mb-3">
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'flex-1 text-xs py-1.5 rounded-md font-medium transition-all',
                viewMode === 'list' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
              )}
            >
              List
            </button>
            <button
              onClick={() => setViewMode('graph')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1 text-xs py-1.5 rounded-md font-medium transition-all',
                viewMode === 'graph' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
              )}
            >
              <Network className="w-3 h-3" />Graph
            </button>
          </div>

          {/* Filters (list mode only) */}
          {viewMode === 'list' && (
            <div className="flex items-center gap-1.5">
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}
                className="flex-1 text-xs bg-[var(--bg-raised)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[var(--text-secondary)] focus:outline-none"
              >
                <option value="all">All ({tasks.length})</option>
                {STATUS_ORDER.map(s => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as typeof sortBy)}
                className="flex-1 text-xs bg-[var(--bg-raised)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[var(--text-secondary)] focus:outline-none"
              >
                <option value="created">Newest</option>
                <option value="priority">Priority</option>
                <option value="due_date">Due date</option>
              </select>
              <button
                onClick={() => setShowHistory(!showHistory)}
                className={cn(
                  'p-1.5 rounded-lg border transition-colors shrink-0',
                  showHistory ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-400' : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
                title="Toggle history"
              >
                <History className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setCreateOpen(true)}
                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0"
              >
                <Plus className="w-3 h-3" />Add
              </button>
            </div>
          )}

          {viewMode === 'graph' && (
            <button
              onClick={() => setCreateOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
            >
              <Plus className="w-3 h-3" />Add Task
            </button>
          )}
        </div>

        {/* Task list */}
        {viewMode === 'list' && (
          <div className="flex-1 overflow-auto p-2 space-y-1">
            {isLoading ? (
              [...Array(5)].map((_, i) => (
                <div key={i} className="bg-[var(--bg-raised)] rounded-lg h-14 animate-pulse border border-[var(--border)]" />
              ))
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-[var(--text-muted)]">
                <p className="text-sm">No tasks</p>
                <button onClick={() => setCreateOpen(true)} className="mt-2 text-indigo-400 hover:text-indigo-300 text-xs transition-colors">
                  Add the first task
                </button>
              </div>
            ) : (
              filtered.map(task => (
                <TaskListItem
                  key={task.id}
                  task={task}
                  selected={task.id === selectedTaskId}
                  onOpen={() => setSelectedTaskId(task.id)}
                  onDelete={() => { if (confirm('Delete this task?')) deleteMut.mutate(task.id) }}
                  onStatusChange={status => statusUpdateMut.mutate({ taskId: task.id, status })}
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* ── Right: primary content ── */}
      <div className="flex-1 overflow-hidden flex">
        {viewMode === 'graph' ? (
          <TaskGraphView projectId={id!} tasks={tasks} onTaskClick={setSelectedTaskId} />
        ) : selectedTaskId ? (
          <TaskPanel
            taskId={selectedTaskId}
            projectId={id!}
            onClose={() => setSelectedTaskId(null)}
          />
        ) : (
          <ProjectSummary project={project ?? null} tasks={tasks} onCreateTask={() => setCreateOpen(true)} />
        )}

        {showHistory && viewMode === 'list' && (
          <ProjectHistoryPanel projectId={id!} onClose={() => setShowHistory(false)} />
        )}
      </div>

      <TaskCreateModal
        open={createOpen}
        projectId={id!}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  )
}

function TaskListItem({
  task, selected, onOpen, onDelete, onStatusChange,
}: {
  task: Task
  selected: boolean
  onOpen: () => void
  onDelete: () => void
  onStatusChange: (s: TaskStatus) => void
}) {
  return (
    <div
      className={cn(
        'group rounded-lg px-3 py-2.5 flex flex-col gap-1 cursor-pointer transition-all border',
        selected
          ? 'bg-indigo-600/10 border-indigo-500/40'
          : 'bg-[var(--bg-raised)] border-[var(--border)] hover:border-[var(--text-muted)]',
        task.is_overdue && !selected && 'border-red-800/40 bg-red-950/10',
        task.status === 'done' && 'opacity-55',
      )}
      onClick={onOpen}
    >
      <div className="flex items-center gap-2 min-w-0">
        <div onClick={e => e.stopPropagation()} className="shrink-0">
          <select
            value={task.status}
            onChange={e => onStatusChange(e.target.value as TaskStatus)}
            className={cn('text-xs rounded-full px-1.5 py-0.5 border cursor-pointer focus:outline-none bg-transparent', STATUS_COLORS[task.status])}
          >
            {STATUS_ORDER.map(s => (
              <option key={s} value={s} className="bg-zinc-900 text-white">{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1 min-w-0 flex-1">
          {task.is_overdue && <AlertTriangle className="w-3 h-3 text-red-400 shrink-0" />}
          {task.is_stale && !['done', 'cancelled'].includes(task.status) && <Clock className="w-3 h-3 text-yellow-500 shrink-0" />}
          <span className={cn('text-xs font-medium text-[var(--text-primary)] truncate', task.status === 'done' && 'line-through text-[var(--text-muted)]')}>
            {task.title}
          </span>
        </div>
        <button
          onClick={e => { e.stopPropagation(); onDelete() }}
          className="opacity-0 group-hover:opacity-100 p-0.5 text-[var(--text-muted)] hover:text-red-400 transition-all shrink-0"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap pl-0.5">
        <span className={cn('text-xs px-1.5 py-0.5 rounded-full border', PRIORITY_COLORS[task.priority])}>
          {task.priority}
        </span>
        {task.due_date && (
          <span className={cn('text-xs', task.is_overdue ? 'text-red-400' : 'text-[var(--text-muted)]')}>
            {task.is_overdue ? 'Overdue' : format(new Date(task.due_date), 'MMM d')}
          </span>
        )}
        {task.links.length > 0 && <ExternalLink className="w-2.5 h-2.5 text-[var(--text-muted)]" />}
      </div>
    </div>
  )
}

function ProjectSummary({ project, tasks, onCreateTask }: {
  project: ReturnType<typeof Array.prototype.find> | null
  tasks: Task[]
  onCreateTask: () => void
}) {
  const s = project?.stats

  const blocked = tasks.filter(t => t.status === 'blocked')
  const inProgress = tasks.filter(t => t.status === 'in_progress')
  const overdue = tasks.filter(t => t.is_overdue && t.status !== 'done' && t.status !== 'cancelled')
  const nextTodos = tasks
    .filter(t => t.status === 'todo')
    .sort((a, b) => {
      const pw = { low: 0, medium: 1, high: 2, critical: 3 }
      return pw[b.priority as keyof typeof pw] - pw[a.priority as keyof typeof pw]
    })
    .slice(0, 3)

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-xl space-y-6">
        {/* header */}
        {project && (
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{project.name}</h2>
            {s && <span className="text-sm text-[var(--text-muted)]">{s.total} tasks</span>}
          </div>
        )}

        {/* alert row: blocked + overdue */}
        {(blocked.length > 0 || overdue.length > 0) && (
          <div className="flex flex-wrap gap-3">
            {blocked.length > 0 && (
              <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/25 rounded-xl px-4 py-3 flex-1 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-red-400">{blocked.length} blocked</p>
                  <p className="text-xs text-[var(--text-muted)] truncate">{blocked.map(t => t.title).join(', ')}</p>
                </div>
              </div>
            )}
            {overdue.length > 0 && (
              <div className="flex items-center gap-2 bg-orange-500/10 border border-orange-500/25 rounded-xl px-4 py-3 flex-1 min-w-0">
                <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-orange-400">{overdue.length} overdue</p>
                  <p className="text-xs text-[var(--text-muted)] truncate">{overdue.map(t => t.title).join(', ')}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* in progress */}
        {inProgress.length > 0 && (
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4">
            <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">In Progress</p>
            <div className="space-y-2">
              {inProgress.map(t => (
                <div key={t.id} className="flex items-center gap-2 text-sm">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                  <span className="text-[var(--text-primary)] truncate flex-1">{t.title}</span>
                  {t.due_date && (
                    <span className={cn('text-xs shrink-0', t.is_overdue ? 'text-red-400' : 'text-[var(--text-muted)]')}>
                      {t.is_overdue ? 'Overdue' : format(new Date(t.due_date), 'MMM d')}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* next todos */}
        {nextTodos.length > 0 && (
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4">
            <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">Up Next</p>
            <div className="space-y-2">
              {nextTodos.map(t => (
                <div key={t.id} className="flex items-center gap-2 text-sm">
                  <ArrowRight className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="text-[var(--text-primary)] truncate flex-1">{t.title}</span>
                  <span className={cn('text-xs px-1.5 py-0.5 rounded-full border shrink-0', {
                    'text-red-400 border-red-500/30 bg-red-500/10': t.priority === 'critical',
                    'text-orange-400 border-orange-500/30 bg-orange-500/10': t.priority === 'high',
                    'text-[var(--text-muted)] border-[var(--border)]': t.priority === 'medium' || t.priority === 'low',
                  })}>{t.priority}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* last activity */}
        {s?.last_activity_at && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Clock className="w-3 h-3" />
            Last activity {formatDistanceToNow(new Date(s.last_activity_at))} ago
          </div>
        )}

        {/* last done */}
        {s?.last_done_title && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <CheckCircle2 className="w-3 h-3 text-green-400" />
            Last done: <span className="text-[var(--text-secondary)]">{s.last_done_title}</span>
          </div>
        )}

        {tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-[var(--text-muted)]">
            <FileText className="w-10 h-10 opacity-30 mb-3" />
            <p className="text-sm font-medium text-[var(--text-secondary)]">No tasks yet</p>
          </div>
        )}

        <button
          onClick={onCreateTask}
          className="flex items-center gap-1.5 text-indigo-400 hover:text-indigo-300 text-sm transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />Add a task
        </button>
      </div>
    </div>
  )
}

function ProjectHistoryPanel({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { data: activity = [], isLoading } = useQuery({
    queryKey: ['project-history', projectId],
    queryFn: () => getProjectHistory(projectId, 60),
  })

  return (
    <aside className="w-72 shrink-0 border-l border-[var(--border)] bg-[var(--bg-surface)] flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] shrink-0">
        <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wide">
          <History className="w-3.5 h-3.5 text-[var(--text-muted)]" />History
        </span>
        <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-auto px-3 py-3 space-y-2">
        {isLoading && (
          [...Array(6)].map((_, i) => <div key={i} className="bg-[var(--bg-raised)] h-12 rounded-lg animate-pulse" />)
        )}
        {!isLoading && activity.length === 0 && (
          <p className="text-xs text-[var(--text-muted)] text-center py-8">No activity yet</p>
        )}
        {activity.map((item, i) => (
          <div key={i} className={cn(
            'rounded-lg px-3 py-2.5',
            item.entry_type === 'note' ? 'bg-indigo-500/10 border border-indigo-500/20' : 'bg-[var(--bg-raised)] border border-[var(--border)]',
          )}>
            <div className="flex items-center gap-1.5 mb-1">
              {item.entry_type === 'note'
                ? <FileText className="w-3 h-3 text-indigo-400 shrink-0" />
                : <History className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
              }
              <span className="text-xs text-[var(--text-muted)] truncate flex-1">{item.task_title}</span>
              <span className="text-xs text-[var(--text-muted)] shrink-0">{format(new Date(item.created_at), 'MMM d')}</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">{item.content}</p>
          </div>
        ))}
      </div>
    </aside>
  )
}
