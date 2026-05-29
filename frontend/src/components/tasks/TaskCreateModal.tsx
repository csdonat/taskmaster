import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { createTask } from '../../api/client'
import type { Priority, Urgency, TaskStatus } from '../../types'

const TASK_TYPES = [
  'development', 'troubleshooting', 'planning', 'meeting',
  'customer_engagement', 'learning', 'review', 'other',
] as const
type TaskType = typeof TASK_TYPES[number]

const TASK_TYPE_LABELS: Record<TaskType, string> = {
  development: '⚙️ Development',
  troubleshooting: '🔍 Troubleshooting',
  planning: '🗺️ Planning',
  meeting: '🤝 Meeting',
  customer_engagement: '👥 Customer Engagement',
  learning: '📚 Learning',
  review: '🔎 Review',
  other: '📌 Other',
}

interface Props {
  open: boolean
  projectId: string
  onClose: () => void
}

export function TaskCreateModal({ open, projectId, onClose }: Props) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [priority, setPriority] = useState<Priority>('medium')
  const [urgency, setUrgency] = useState<Urgency>('medium')
  const [taskType, setTaskType] = useState<TaskType>('development')
  const [dueDate, setDueDate] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [tags, setTags] = useState<string[]>([])

  const mutation = useMutation({
    mutationFn: () => createTask({
      project_id: projectId,
      title,
      description: description || undefined,
      status,
      priority,
      urgency,
      due_date: dueDate ? new Date(dueDate).toISOString() : null,
      tags: taskType !== 'other' ? [taskType, ...tags] : tags,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      reset()
      onClose()
    },
  })

  const reset = () => {
    setTitle(''); setDescription(''); setStatus('todo')
    setPriority('medium'); setUrgency('medium')
    setTaskType('development'); setDueDate('')
    setTagInput(''); setTags([])
  }

  const addTag = () => {
    const t = tagInput.trim()
    if (t && !tags.includes(t)) { setTags(p => [...p, t]); setTagInput('') }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-zinc-900 border border-zinc-700 rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">New Task</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Title *</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              autoFocus
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Task Type</label>
            <div className="grid grid-cols-4 gap-1.5">
              {TASK_TYPES.map(t => (
                <button
                  key={t}
                  onClick={() => setTaskType(t)}
                  className={`text-xs py-2 px-1 rounded-lg border transition-all text-center leading-tight ${
                    taskType === t
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  {TASK_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Status</label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value as TaskStatus)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {['todo', 'in_progress', 'waiting', 'blocked', 'review'].map(s => (
                  <option key={s} value={s} className="capitalize">{s.replace('_', ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Priority</label>
              <select
                value={priority}
                onChange={e => setPriority(e.target.value as Priority)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {['low', 'medium', 'high', 'critical'].map(p => (
                  <option key={p} value={p} className="capitalize">{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Urgency</label>
              <select
                value={urgency}
                onChange={e => setUrgency(e.target.value as Urgency)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {['low', 'medium', 'high', 'immediate'].map(u => (
                  <option key={u} value={u} className="capitalize">{u}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Due Date <span className="normal-case text-zinc-600">(optional)</span></label>
            <input
              type="datetime-local"
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Add details..."
              rows={2}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Additional Tags</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {tags.map(t => (
                <span key={t} className="text-xs bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                  {t}
                  <button onClick={() => setTags(p => p.filter(x => x !== t))} className="text-zinc-500 hover:text-red-400">×</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={tagInput}
                onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addTag())}
                placeholder="Type and press Enter"
                className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm text-zinc-400 hover:text-white transition-colors">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!title.trim() || mutation.isPending}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {mutation.isPending ? 'Creating...' : 'Create Task'}
          </button>
        </div>
      </div>
    </div>
  )
}
