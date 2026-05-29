import { useState, useRef, useCallback, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { addTaskDep, removeTaskDep } from '../../api/client'
import { STATUS_LABELS, cn } from '../../lib/utils'
import type { Task, TaskStatus } from '../../types'
import { Plus, Info } from 'lucide-react'

const NODE_W = 200
const NODE_H = 72
const CANVAS_W = 1200
const CANVAS_H = 700

interface Edge {
  blockerId: string
  blockedId: string
}

function layoutNodes(tasks: Task[]): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {}
  const cols = Math.max(1, Math.ceil(Math.sqrt(tasks.length)))
  tasks.forEach((t, i) => {
    positions[t.id] = {
      x: 60 + (i % cols) * (NODE_W + 80),
      y: 60 + Math.floor(i / cols) * (NODE_H + 80),
    }
  })
  return positions
}

interface Props {
  projectId: string
  tasks: Task[]
  onTaskClick: (id: string) => void
}

export function TaskGraphView({ projectId, tasks, onTaskClick }: Props) {
  const qc = useQueryClient()
  const svgRef = useRef<SVGSVGElement>(null)
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({})
  const [dragging, setDragging] = useState<{ id: string; ox: number; oy: number } | null>(null)
  const [addingEdge, setAddingEdge] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  // Fetch all deps for this project's tasks in one query
  const { data: edges = [], refetch: refetchEdges } = useQuery<Edge[]>({
    queryKey: ['project-task-graph', projectId],
    queryFn: async () => {
      if (tasks.length === 0) return []
      const results = await Promise.all(
        tasks.map(t => fetch(`/api/tasks/${t.id}/deps`).then(r => r.json()))
      )
      const seen = new Set<string>()
      const collected: Edge[] = []
      results.forEach((deps, i) => {
        const taskId = tasks[i].id
        deps.blocked_by?.forEach((b: { id: string }) => {
          const key = `${b.id}→${taskId}`
          if (!seen.has(key)) {
            seen.add(key)
            collected.push({ blockerId: b.id, blockedId: taskId })
          }
        })
      })
      return collected
    },
    enabled: tasks.length > 0,
  })

  // Initialize / sync positions when task list changes
  useEffect(() => {
    if (tasks.length === 0) return
    setPositions(prev => {
      const layout = layoutNodes(tasks)
      const merged: Record<string, { x: number; y: number }> = {}
      tasks.forEach(t => { merged[t.id] = prev[t.id] ?? layout[t.id] })
      return merged
    })
  }, [tasks.map(t => t.id).join(',')])

  const addDepMut = useMutation({
    mutationFn: ({ blockerId, blockedId }: { blockerId: string; blockedId: string }) =>
      addTaskDep(blockerId, blockedId),
    onSuccess: () => {
      refetchEdges()
      setAddingEdge(null)
    },
  })

  const removeDepMut = useMutation({
    mutationFn: ({ blockerId, blockedId }: { blockerId: string; blockedId: string }) =>
      removeTaskDep(blockerId, blockedId),
    onSuccess: () => refetchEdges(),
  })

  const getSVGPoint = (e: React.MouseEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    return pt.matrixTransform(svg.getScreenCTM()!.inverse())
  }

  const onMouseDown = (e: React.MouseEvent, id: string) => {
    if (addingEdge) return
    const svgP = getSVGPoint(e)
    const pos = positions[id] ?? { x: 0, y: 0 }
    setDragging({ id, ox: svgP.x - pos.x, oy: svgP.y - pos.y })
    e.stopPropagation()
    e.preventDefault()
  }

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging) return
    const svgP = getSVGPoint(e)
    setPositions(p => ({ ...p, [dragging.id]: { x: svgP.x - dragging.ox, y: svgP.y - dragging.oy } }))
  }, [dragging])

  const onNodeClick = (id: string) => {
    if (dragging) return
    if (addingEdge) {
      if (addingEdge === id) { setAddingEdge(null); return }
      addDepMut.mutate({ blockerId: addingEdge, blockedId: id })
      return
    }
    onTaskClick(id)
  }

  const taskMap = Object.fromEntries(tasks.map(t => [t.id, t]))

  const statusColorMap: Record<TaskStatus, string> = {
    todo: '#3b82f6',
    in_progress: '#6366f1',
    waiting: '#eab308',
    blocked: '#ef4444',
    review: '#a855f7',
    done: '#22c55e',
    cancelled: '#71717a',
  }

  if (tasks.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-[var(--text-muted)]">
        <p className="text-sm">No tasks to graph yet</p>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* toolbar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)] shrink-0 bg-[var(--bg-surface)]">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Drag to rearrange · Click node to open · Arrow = blocks
        </div>
        {addingEdge ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-indigo-400 animate-pulse">
              Click target — will be blocked by &quot;{taskMap[addingEdge]?.title.slice(0, 28)}&quot;
            </span>
            <button
              onClick={() => setAddingEdge(null)}
              className="text-xs border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] px-3 py-1.5 rounded-lg transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            disabled={tasks.length < 2}
            onClick={() => setAddingEdge(tasks[0].id)}
            className="flex items-center gap-1.5 text-xs bg-[var(--bg-raised)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-secondary)] px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40"
          >
            <Plus className="w-3 h-3" />Add dep
          </button>
        )}
      </div>

      {/* canvas */}
      <div className="flex-1 overflow-auto bg-[var(--bg-base)]">
        <svg
          ref={svgRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className={cn('select-none', addingEdge ? 'cursor-crosshair' : '')}
          onMouseMove={onMouseMove}
          onMouseUp={() => setDragging(null)}
          onMouseLeave={() => setDragging(null)}
        >
          <defs>
            <marker id="task-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L0,6 L8,3 z" fill="#6366f1" />
            </marker>
            <pattern id="dot-grid" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="var(--border)" opacity="0.6" />
            </pattern>
          </defs>
          <rect width={CANVAS_W} height={CANVAS_H} fill="url(#dot-grid)" />

          {/* edges */}
          {edges.map(edge => {
            const s = positions[edge.blockerId]
            const t = positions[edge.blockedId]
            if (!s || !t) return null
            const sx = s.x + NODE_W / 2, sy = s.y + NODE_H / 2
            const tx = t.x + NODE_W / 2, ty = t.y + NODE_H / 2
            const mx = (sx + tx) / 2, my = (sy + ty) / 2
            const dx = tx - sx, dy = ty - sy
            const len = Math.sqrt(dx * dx + dy * dy) || 1
            const ex = tx - (dx / len) * (NODE_W / 2 + 6)
            const ey = ty - (dy / len) * (NODE_H / 2 + 6)
            return (
              <g key={`${edge.blockerId}-${edge.blockedId}`}>
                <line x1={sx} y1={sy} x2={ex} y2={ey}
                  stroke="#6366f1" strokeWidth={1.5} markerEnd="url(#task-arrow)" opacity={0.7}
                />
                <circle cx={mx} cy={my} r={8}
                  fill="var(--bg-surface)" stroke="var(--border)" strokeWidth={1}
                  className="cursor-pointer"
                  onClick={() => removeDepMut.mutate({ blockerId: edge.blockerId, blockedId: edge.blockedId })}
                />
                <text x={mx} y={my + 4} fill="#ef4444" fontSize={12} textAnchor="middle"
                  className="cursor-pointer pointer-events-none">×</text>
              </g>
            )
          })}

          {/* nodes */}
          {tasks.map(task => {
            const pos = positions[task.id] ?? { x: 50, y: 50 }
            const isSource = addingEdge === task.id
            const isTarget = addingEdge != null && addingEdge !== task.id
            const title = task.title.length > 24 ? task.title.slice(0, 22) + '…' : task.title
            const nodeColor = statusColorMap[task.status] ?? '#6366f1'
            return (
              <g
                key={task.id}
                transform={`translate(${pos.x},${pos.y})`}
                className="cursor-pointer"
                onMouseDown={e => onMouseDown(e, task.id)}
                onClick={() => onNodeClick(task.id)}
                onMouseEnter={() => setHovered(task.id)}
                onMouseLeave={() => setHovered(null)}
              >
                <rect width={NODE_W} height={NODE_H} rx={10}
                  fill="rgba(0,0,0,0.25)" transform="translate(2,3)" />
                <rect width={NODE_W} height={NODE_H} rx={10}
                  fill={hovered === task.id ? 'var(--bg-raised)' : 'var(--bg-surface)'}
                  stroke={isSource ? '#6366f1' : isTarget ? '#22c55e' : hovered === task.id ? 'var(--text-muted)' : 'var(--border)'}
                  strokeWidth={isSource || isTarget ? 2 : 1}
                />
                <rect x={0} y={0} width={NODE_W} height={4} rx={10} fill={nodeColor} />
                <text x={10} y={24} fill="var(--text-primary)" fontSize={11} fontWeight={600}>{title}</text>
                <text x={10} y={40} fill="var(--text-muted)" fontSize={10}>{STATUS_LABELS[task.status]}</text>
                <text x={10} y={56} fill="var(--text-muted)" fontSize={9}>{task.priority} · {task.urgency}</text>
                {task.is_overdue && (
                  <text x={NODE_W - 10} y={56} fill="#ef4444" fontSize={9} textAnchor="end">overdue</text>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {/* legend */}
      <div className="px-5 py-2 border-t border-[var(--border)] bg-[var(--bg-surface)] flex items-center gap-4 text-xs text-[var(--text-muted)] shrink-0 flex-wrap">
        {[
          { color: '#6366f1', label: 'In Progress' },
          { color: '#eab308', label: 'Waiting' },
          { color: '#ef4444', label: 'Blocked' },
          { color: '#3b82f6', label: 'Todo' },
          { color: '#22c55e', label: 'Done' },
        ].map(({ color, label }) => (
          <span key={label} className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
        <span>× on arrow = remove dep</span>
      </div>
    </div>
  )
}
