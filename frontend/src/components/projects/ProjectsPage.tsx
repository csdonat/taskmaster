import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { Plus, Archive, Trash2, Edit2, AlertCircle, Clock, TrendingUp, CheckCircle2, ArrowRight, GripVertical } from 'lucide-react'
import { getProjects, updateProject, deleteProject, reorderProjects } from '../../api/client'
import { PROJECT_COLORS, cn } from '../../lib/utils'
import type { Project } from '../../types'
import { ProjectModal } from './ProjectModal'
import { formatDistanceToNow } from 'date-fns'
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable, arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
  in_progress: { label: 'In progress', cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/20' },
  waiting:     { label: 'Waiting',     cls: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20' },
  blocked:     { label: 'Blocked',     cls: 'bg-red-500/15 text-red-400 border-red-500/20' },
  todo:        { label: 'Todo',        cls: 'bg-blue-500/15 text-blue-400 border-blue-500/20' },
  done:        { label: 'Done',        cls: 'bg-green-500/15 text-green-400 border-green-500/20' },
}

export function ProjectsPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { activeWorkspace } = useOutletContext<{ activeWorkspace: string | null }>()
  const [showArchived, setShowArchived] = useState(false)
  const [modal, setModal] = useState<{ open: boolean; project?: Project }>({ open: false })
  const [localOrder, setLocalOrder] = useState<string[] | null>(null)

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', showArchived, activeWorkspace],
    queryFn: () => getProjects(showArchived, activeWorkspace),
  })

  useEffect(() => { setLocalOrder(null) }, [showArchived, activeWorkspace])

  const deleteMutation = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  })

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => updateProject(id, { archived }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  })

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => reorderProjects(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  })

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const orderedProjects = localOrder
    ? localOrder.map(id => projects.find(p => p.id === id)!).filter(Boolean)
    : projects

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const ids = orderedProjects.map(p => p.id)
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    const next = arrayMove(ids, from, to)
    setLocalOrder(next)
    reorderMutation.mutate(next)
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-[var(--text-primary)]">Projects</h2>
          <p className="text-[var(--text-muted)] text-sm mt-1">{projects.length} project{projects.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)] cursor-pointer select-none">
            <input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} className="rounded text-indigo-500" />
            Archived
          </label>
          <button
            onClick={() => setModal({ open: true })}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />New Project
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border)] h-44 animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-[var(--text-muted)]">
          <div className="w-16 h-16 rounded-full bg-[var(--bg-surface)] border border-[var(--border)] flex items-center justify-center mb-4">
            <TrendingUp className="w-8 h-8" />
          </div>
          <p className="text-lg font-medium text-[var(--text-secondary)]">No projects yet</p>
          <button onClick={() => setModal({ open: true })} className="mt-4 bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors">
            Create Project
          </button>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={orderedProjects.map(p => p.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {orderedProjects.map(p => (
                <SortableProjectCard
                  key={p.id}
                  project={p}
                  onOpen={() => navigate(`/projects/${p.id}`)}
                  onEdit={() => setModal({ open: true, project: p })}
                  onArchive={() => archiveMutation.mutate({ id: p.id, archived: !p.archived })}
                  onDelete={() => { if (confirm(`Delete "${p.name}"?`)) deleteMutation.mutate(p.id) }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <ProjectModal open={modal.open} project={modal.project} defaultWorkspaceId={activeWorkspace} onClose={() => setModal({ open: false })} />
    </div>
  )
}

function SortableProjectCard(props: {
  project: Project; onOpen: () => void; onEdit: () => void; onArchive: () => void; onDelete: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.project.id })
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }

  return (
    <div ref={setNodeRef} style={style}>
      <ProjectCard {...props} dragHandleProps={{ ...listeners, ...attributes }} />
    </div>
  )
}

function ProjectCard({ project: p, onOpen, onEdit, onArchive, onDelete, dragHandleProps }: {
  project: Project; onOpen: () => void; onEdit: () => void; onArchive: () => void; onDelete: () => void
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}) {
  const s = p.stats

  const statusCounts = s ? [
    { key: 'in_progress', count: s.in_progress },
    { key: 'waiting',     count: s.waiting },
    { key: 'blocked',     count: s.blocked },
    { key: 'todo',        count: s.todo },
    { key: 'done',        count: s.done },
  ].filter(x => x.count > 0) : []

  return (
    <div
      className={cn(
        'bg-[var(--bg-surface)] rounded-xl border border-[var(--border)] p-5 cursor-pointer hover:border-[var(--text-muted)] transition-all group relative overflow-hidden',
        p.archived && 'opacity-55',
      )}
      onClick={onOpen}
    >
      {/* color bar */}
      <div className="absolute top-0 left-0 right-0 h-1 rounded-t-xl" style={{ backgroundColor: p.color }} />

      {/* header */}
      <div className="flex items-start justify-between mt-1 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            {...dragHandleProps}
            onClick={e => e.stopPropagation()}
            className="text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0 touch-none transition-opacity"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
          <h3 className="font-semibold text-[var(--text-primary)] truncate">{p.name}</h3>
          {s?.overdue != null && s.overdue > 0 && (
            <span className="flex items-center gap-0.5 text-xs text-red-400 shrink-0">
              <AlertCircle className="w-3 h-3" />{s.overdue}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" onClick={e => e.stopPropagation()}>
          <button onClick={onEdit} className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={onArchive} className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-yellow-400 hover:bg-[var(--bg-raised)] transition-colors">
            <Archive className="w-3.5 h-3.5" />
          </button>
          <button onClick={onDelete} className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-raised)] transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* status pills */}
      {statusCounts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {statusCounts.map(({ key, count }) => {
            const pill = STATUS_PILL[key]
            return (
              <span key={key} className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', pill.cls)}>
                {count} {pill.label}
              </span>
            )
          })}
        </div>
      )}

      {/* last done / next todo */}
      {s && (
        <div className="space-y-1.5 mb-3">
          {s.last_done_title && (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />
              <span className="truncate">{s.last_done_title}</span>
            </div>
          )}
          {s.next_todo_title && (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <ArrowRight className="w-3 h-3 text-indigo-400 shrink-0" />
              <span className="truncate">{s.next_todo_title}</span>
            </div>
          )}
        </div>
      )}

      {/* last activity */}
      <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Clock className="w-3 h-3" />
        {s?.last_activity_at
          ? `${formatDistanceToNow(new Date(s.last_activity_at))} ago`
          : 'No activity yet'
        }
        {s && <span className="ml-auto text-[var(--text-muted)]">{s.total} tasks</span>}
      </div>
    </div>
  )
}
