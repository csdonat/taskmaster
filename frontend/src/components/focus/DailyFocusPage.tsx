import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors,
  DragEndEvent, DragStartEvent, DragOverEvent, useDroppable,
} from '@dnd-kit/core'
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { getDailyFocus, getDailyPlan, saveDailyPlan, getGlobalActivity } from '../../api/client'
import { STATUS_COLORS, STATUS_LABELS, cn } from '../../lib/utils'
import type { FocusTask, GlobalActivityItem, TaskStatus } from '../../types'
import { Crosshair, GripVertical, ExternalLink, ChevronDown, FileText, RefreshCw, CalendarDays, Activity } from 'lucide-react'
import { format, subDays } from 'date-fns'

const TODAY = format(new Date(), 'yyyy-MM-dd')

function groupActivityByDay(items: GlobalActivityItem[]) {
  const map = new Map<string, GlobalActivityItem[]>()
  for (const item of items) {
    const key = format(new Date(item.created_at), 'yyyy-MM-dd')
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(item)
  }
  return map
}

// Droppable zone for each list
function DroppableList({ id, children, isEmpty }: { id: string; children: React.ReactNode; isEmpty: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'min-h-[60px] space-y-1.5 rounded-xl transition-colors',
        isOver && 'bg-indigo-500/5 ring-1 ring-indigo-500/30',
      )}
    >
      {isEmpty && (
        <div className={cn(
          'border-2 border-dashed rounded-xl px-4 py-6 text-center text-xs text-[var(--text-muted)] transition-colors',
          isOver ? 'border-indigo-500/50 text-indigo-400' : 'border-[var(--border)]',
        )}>
          {id === 'today' ? 'Drag tasks here or add from below' : 'Plan ahead — drag tasks here'}
        </div>
      )}
      {children}
    </div>
  )
}

export function DailyFocusPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const [todayIds, setTodayIds] = useState<string[]>([])
  const [tomorrowIds, setTomorrowIds] = useState<string[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set())

  const { data: allFocusTasks = [] } = useQuery({
    queryKey: ['focus'],
    queryFn: () => getDailyFocus(50),
  })

  const { data: plan } = useQuery({
    queryKey: ['daily-plan', TODAY],
    queryFn: () => getDailyPlan(TODAY),
  })

  const { data: activity = [] } = useQuery({
    queryKey: ['global-activity'],
    queryFn: () => getGlobalActivity(300),
    staleTime: 30_000,
  })

  const savePlan = useMutation({
    mutationFn: (data: { today_task_ids: string[]; tomorrow_task_ids: string[] }) =>
      saveDailyPlan({ plan_date: TODAY, ...data }),
  })

  useEffect(() => {
    if (!plan) return
    if (plan.today_task_ids.length > 0 || plan.tomorrow_task_ids.length > 0) {
      setTodayIds(plan.today_task_ids)
      setTomorrowIds(plan.tomorrow_task_ids)
    } else {
      setTodayIds(allFocusTasks.slice(0, 8).map(t => t.id))
    }
  }, [plan?.plan_date, allFocusTasks.length])

  const taskMap = Object.fromEntries(allFocusTasks.map(t => [t.id, t]))
  const todayTasks = todayIds.map(id => taskMap[id]).filter(Boolean)
  const tomorrowTasks = tomorrowIds.map(id => taskMap[id]).filter(Boolean)
  const unplanned = allFocusTasks.filter(t => !todayIds.includes(t.id) && !tomorrowIds.includes(t.id))

  const persist = (newToday: string[], newTomorrow: string[]) => {
    savePlan.mutate({ today_task_ids: newToday, tomorrow_task_ids: newTomorrow })
  }

  // Which list does an id belong to?
  const getList = (id: string): 'today' | 'tomorrow' | null => {
    if (todayIds.includes(id)) return 'today'
    if (tomorrowIds.includes(id)) return 'tomorrow'
    return null
  }

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id))

  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = e
    if (!over) return
    const aid = String(active.id)
    const oid = String(over.id)
    const srcList = getList(aid)
    // over.id can be either a task id or a droppable container id ('today' / 'tomorrow')
    const dstList = oid === 'today' ? 'today' : oid === 'tomorrow' ? 'tomorrow' : getList(oid)

    if (!srcList || !dstList) return

    if (srcList === dstList) {
      // reorder within same list
      const ids = srcList === 'today' ? todayIds : tomorrowIds
      const setIds = srcList === 'today' ? setTodayIds : setTomorrowIds
      const from = ids.indexOf(aid)
      const to = ids.includes(oid) ? ids.indexOf(oid) : ids.length
      if (from === to) return
      const next = arrayMove(ids, from, to)
      setIds(next)
      persist(srcList === 'today' ? next : todayIds, srcList === 'tomorrow' ? next : tomorrowIds)
    } else {
      // move across lists
      const newSrc = (srcList === 'today' ? todayIds : tomorrowIds).filter(id => id !== aid)
      const dstIds = dstList === 'today' ? todayIds : tomorrowIds
      const insertAt = dstIds.includes(oid) ? dstIds.indexOf(oid) : dstIds.length
      const newDst = [...dstIds.slice(0, insertAt), aid, ...dstIds.slice(insertAt)]
      const newToday = srcList === 'today' ? newSrc : dstList === 'today' ? newDst : todayIds
      const newTmrw = srcList === 'tomorrow' ? newSrc : dstList === 'tomorrow' ? newDst : tomorrowIds
      setTodayIds(newToday)
      setTomorrowIds(newTmrw)
      persist(newToday, newTmrw)
    }
  }

  const addToToday = (taskId: string) => {
    const n = [...todayIds, taskId]
    setTodayIds(n)
    persist(n, tomorrowIds)
  }
  const addToTomorrow = (taskId: string) => {
    const n = [...tomorrowIds, taskId]
    setTomorrowIds(n)
    persist(todayIds, n)
  }
  const removeFromToday = (taskId: string) => {
    const n = todayIds.filter(id => id !== taskId)
    setTodayIds(n)
    persist(n, tomorrowIds)
  }
  const removeFromTomorrow = (taskId: string) => {
    const n = tomorrowIds.filter(id => id !== taskId)
    setTomorrowIds(n)
    persist(todayIds, n)
  }

  const activityByDay = groupActivityByDay(activity)
  const todayActivity = activityByDay.get(TODAY) ?? []
  const pastDays = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), i + 1)
    const key = format(d, 'yyyy-MM-dd')
    return { key, label: i === 0 ? 'Yesterday' : format(d, 'EEEE, MMM d'), items: activityByDay.get(key) ?? [] }
  }).filter(d => d.items.length > 0)

  const toggleDay = (key: string) => setExpandedDays(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  const activeTask = activeId ? taskMap[activeId] : null

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="flex h-screen overflow-hidden">
        {/* ── Left: plans ── */}
        <div className="w-[420px] shrink-0 border-r border-[var(--border)] flex flex-col overflow-hidden bg-[var(--bg-surface)]">
          <div className="px-5 py-4 border-b border-[var(--border)] shrink-0">
            <div className="flex items-center gap-2">
              <Crosshair className="w-5 h-5 text-indigo-400" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Daily Focus</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">Drag to prioritize · plan ahead</p>
          </div>

          <div className="flex-1 overflow-auto px-4 py-4 space-y-6">
            {/* Today */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Crosshair className="w-3.5 h-3.5 text-indigo-400" />
                <span className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">Today</span>
                <span className="text-xs text-[var(--text-muted)]">{format(new Date(), 'MMM d')}</span>
                <span className="ml-auto text-xs text-[var(--text-muted)]">{todayTasks.length} tasks</span>
              </div>
              <SortableContext items={todayIds} strategy={verticalListSortingStrategy}>
                <DroppableList id="today" isEmpty={todayTasks.length === 0}>
                  {todayTasks.map((task, i) => (
                    <SortableTaskItem
                      key={task.id}
                      task={task}
                      rank={i + 1}
                      onOpen={() => navigate(`/projects/${task.project_id}`)}
                      onRemove={() => removeFromToday(task.id)}
                    />
                  ))}
                </DroppableList>
              </SortableContext>
            </section>

            {/* Tomorrow */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <CalendarDays className="w-3.5 h-3.5 text-purple-400" />
                <span className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">Tomorrow</span>
                <span className="text-xs text-[var(--text-muted)]">{format(new Date(Date.now() + 86400000), 'MMM d')}</span>
                <span className="ml-auto text-xs text-[var(--text-muted)]">{tomorrowTasks.length} tasks</span>
              </div>
              <SortableContext items={tomorrowIds} strategy={verticalListSortingStrategy}>
                <DroppableList id="tomorrow" isEmpty={tomorrowTasks.length === 0}>
                  {tomorrowTasks.map((task, i) => (
                    <SortableTaskItem
                      key={task.id}
                      task={task}
                      rank={i + 1}
                      onOpen={() => navigate(`/projects/${task.project_id}`)}
                      onRemove={() => removeFromTomorrow(task.id)}
                      dimmed
                    />
                  ))}
                </DroppableList>
              </SortableContext>
            </section>

            {/* Unplanned */}
            {unplanned.length > 0 && (
              <section>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">Other active tasks</span>
                </div>
                <div className="space-y-1">
                  {unplanned.map(task => (
                    <div key={task.id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-raised)] border border-[var(--border)]">
                      <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: task.project_color }} />
                      <span className="text-xs text-[var(--text-secondary)] truncate flex-1">{task.title}</span>
                      <button onClick={() => addToToday(task.id)} className="text-xs text-indigo-400 hover:text-indigo-300 shrink-0 px-1.5 py-0.5 rounded hover:bg-indigo-500/10 transition-colors">Today</button>
                      <button onClick={() => addToTomorrow(task.id)} className="text-xs text-purple-400 hover:text-purple-300 shrink-0 px-1.5 py-0.5 rounded hover:bg-purple-500/10 transition-colors">Tmrw</button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* ── Right: activity ── */}
        <div className="flex-1 overflow-auto p-6">
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-indigo-400" />
              <span className="text-sm font-bold text-[var(--text-primary)]">Today's Activity</span>
              <span className="text-xs text-[var(--text-muted)]">{format(new Date(), 'MMM d')}</span>
            </div>
            {todayActivity.length === 0 ? (
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-4 py-8 text-center">
                <p className="text-sm text-[var(--text-muted)]">Nothing logged yet today</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">Open a task and add a note, or change its status</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {todayActivity.map((item, i) => (
                  <ActivityItem key={i} item={item} onNavigate={() => navigate(`/projects/${item.project_id}`)} />
                ))}
              </div>
            )}
          </div>

          {pastDays.length > 0 && (
            <div className="space-y-3">
              <span className="text-sm font-bold text-[var(--text-primary)]">Previous Days</span>
              {pastDays.map(day => (
                <div key={day.key} className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl overflow-hidden">
                  <button onClick={() => toggleDay(day.key)} className="w-full flex items-center justify-between px-4 py-3 hover:bg-[var(--bg-raised)] transition-colors">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)]">{day.label}</span>
                      <span className="text-xs text-[var(--text-muted)]">{day.items.length} notes</span>
                    </div>
                    <ChevronDown className={cn('w-4 h-4 text-[var(--text-muted)] transition-transform', expandedDays.has(day.key) && 'rotate-180')} />
                  </button>
                  {expandedDays.has(day.key) && (
                    <div className="border-t border-[var(--border)] px-4 py-3 space-y-1.5">
                      {day.items.map((item, i) => (
                        <ActivityItem key={i} item={item} onNavigate={() => navigate(`/projects/${item.project_id}`)} />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DndContext>
  )
}

function SortableTaskItem({ task, rank, onOpen, onRemove, dimmed }: {
  task: FocusTask; rank: number; onOpen: () => void; onRemove: () => void; dimmed?: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-center gap-2.5 px-3 py-2.5 rounded-xl border bg-[var(--bg-raised)] transition-colors',
        isDragging ? 'border-indigo-500/50 shadow-lg z-50' : 'border-[var(--border)]',
        dimmed && 'opacity-70',
      )}
    >
      <span className="text-xs font-bold text-[var(--text-muted)] w-4 shrink-0 text-right">{rank}</span>
      <button
        {...listeners} {...attributes}
        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0 touch-none"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>
      <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: task.project_color }} />
      <button onClick={onOpen} className="flex-1 min-w-0 text-left">
        <p className={cn('text-xs font-medium text-[var(--text-primary)] truncate', task.status === 'done' && 'line-through text-[var(--text-muted)]')}>
          {task.title}
        </p>
        <p className="text-xs text-[var(--text-muted)] truncate">{task.project_name}</p>
      </button>
      <span className={cn('text-xs px-1.5 py-0.5 rounded-full border shrink-0', STATUS_COLORS[task.status as TaskStatus])}>
        {STATUS_LABELS[task.status as TaskStatus]}
      </span>
      {task.links.length > 0 && (
        <a href={task.links[0].url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="shrink-0 text-[var(--text-muted)] hover:text-indigo-400">
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
      <button onClick={onRemove} className="text-[var(--text-muted)] hover:text-red-400 transition-colors shrink-0 text-sm leading-none px-1">×</button>
    </div>
  )
}

function ActivityItem({ item, onNavigate }: { item: GlobalActivityItem; onNavigate: () => void }) {
  return (
    <div
      onClick={onNavigate}
      className="flex items-start gap-3 px-3 py-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/8 cursor-pointer hover:border-indigo-500/40 transition-all"
    >
      <div className="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: item.project_color }} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="text-xs text-[var(--text-muted)] truncate">{item.project_name} · {item.task_title}</span>
        </div>
        <div className="flex items-start gap-1.5">
          <FileText className="w-3 h-3 text-indigo-400 shrink-0 mt-0.5" />
          <p className="text-xs text-[var(--text-primary)]">{item.content}</p>
        </div>
      </div>
      <span className="text-xs text-[var(--text-muted)] shrink-0">{format(new Date(item.created_at), 'HH:mm')}</span>
    </div>
  )
}
