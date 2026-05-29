import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { X, Plus, Trash2, ExternalLink, User, Tag, Clock, AlertTriangle, FileText, History, GitFork } from 'lucide-react'
import { getTask, updateTask, getTaskHistory, addTaskNote, deleteTask, getTaskDeps, addTaskDep, removeTaskDep, getTasks } from '../../api/client'
import { STATUS_COLORS, STATUS_LABELS, PRIORITY_COLORS, URGENCY_COLORS, cn } from '../../lib/utils'
import type { TaskStatus, Priority, Urgency, ContactItem, LinkItem } from '../../types'
import { format, formatDistanceToNow } from 'date-fns'

const STATUSES: TaskStatus[] = ['todo', 'in_progress', 'waiting', 'blocked', 'review', 'done', 'cancelled']
const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'critical']
const URGENCIES: Urgency[] = ['low', 'medium', 'high', 'immediate']

interface Props {
  taskId: string
  projectId: string
  onClose: () => void
}

export function TaskPanel({ taskId, projectId, onClose }: Props) {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'history' | 'details' | 'deps'>('history')
  const [noteText, setNoteText] = useState('')
  const [newContact, setNewContact] = useState<ContactItem>({ name: '', email: '' })
  const [newLink, setNewLink] = useState<LinkItem>({ label: '', url: '' })
  const [newTag, setNewTag] = useState('')

  const { data: task, isLoading } = useQuery({
    queryKey: ['task', taskId],
    queryFn: () => getTask(taskId),
  })

  const { data: history = [] } = useQuery({
    queryKey: ['task-history', taskId],
    queryFn: () => getTaskHistory(taskId),
    enabled: tab === 'history',
    staleTime: 0,
  })

  const updateMut = useMutation({
    mutationFn: (data: Parameters<typeof updateTask>[1]) => updateTask(taskId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['task', taskId] })
      qc.invalidateQueries({ queryKey: ['tasks', projectId] })
      qc.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const noteMut = useMutation({
    mutationFn: (content: string) => addTaskNote(taskId, content),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['task-history', taskId] })
      qc.invalidateQueries({ queryKey: ['task', taskId] })
      setNoteText('')
    },
  })

  const deleteMut = useMutation({
    mutationFn: () => deleteTask(taskId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      onClose()
    },
  })

  if (isLoading || !task) {
    return (
      <div className="flex-1 bg-[var(--bg-base)] p-8">
        <div className="animate-pulse space-y-4 max-w-2xl">
          {[...Array(6)].map((_, i) => <div key={i} className="bg-[var(--bg-surface)] rounded-lg h-10 border border-[var(--border)]" />)}
        </div>
      </div>
    )
  }

  const set = (data: Parameters<typeof updateMut.mutate>[0]) => updateMut.mutate(data)

  const addContact = () => {
    if (!newContact.name.trim()) return
    set({ contacts: [...task.contacts, newContact] })
    setNewContact({ name: '', email: '' })
  }
  const removeContact = (i: number) => set({ contacts: task.contacts.filter((_, idx) => idx !== i) })

  const addLink = () => {
    if (!newLink.label.trim() || !newLink.url.trim()) return
    set({ links: [...task.links, newLink] })
    setNewLink({ label: '', url: '' })
  }
  const removeLink = (i: number) => set({ links: task.links.filter((_, idx) => idx !== i) })

  const addTag = () => {
    if (!newTag.trim() || task.tags.includes(newTag.trim())) return
    set({ tags: [...task.tags, newTag.trim()] })
    setNewTag('')
  }
  const removeTag = (tag: string) => set({ tags: task.tags.filter(t => t !== tag) })

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[var(--bg-base)]">
      {/* header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0 bg-[var(--bg-surface)]">
        <div className="flex gap-1">
          <TabBtn active={tab === 'history'} onClick={() => setTab('history')}>
            <History className="w-3.5 h-3.5" />History
          </TabBtn>
          <TabBtn active={tab === 'details'} onClick={() => setTab('details')}>Details</TabBtn>
          <TabBtn active={tab === 'deps'} onClick={() => setTab('deps')}>
            <GitFork className="w-3.5 h-3.5" />Deps
          </TabBtn>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { if (confirm('Delete this task?')) deleteMut.mutate() }}
            className="text-[var(--text-muted)] hover:text-red-400 transition-colors p-1.5"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="max-w-2xl px-6 py-6 space-y-6">
          {tab === 'details' ? (
            <>
              {/* title */}
              <div>
                <input
                  key={task.id}
                  defaultValue={task.title}
                  onBlur={e => { if (e.target.value !== task.title) set({ title: e.target.value }) }}
                  className="w-full bg-transparent text-xl font-bold text-[var(--text-primary)] border-b border-transparent hover:border-[var(--border)] focus:border-indigo-500 focus:outline-none pb-1.5 transition-colors"
                />
                {(task.is_stale || task.is_overdue) && (
                  <div className="flex gap-2 mt-2">
                    {task.is_overdue && (
                      <span className="flex items-center gap-1 text-xs text-red-400 bg-red-500/10 px-2 py-1 rounded-full border border-red-500/20">
                        <AlertTriangle className="w-3 h-3" />Overdue
                      </span>
                    )}
                    {task.is_stale && (
                      <span className="flex items-center gap-1 text-xs text-yellow-400 bg-yellow-500/10 px-2 py-1 rounded-full border border-yellow-500/20">
                        <Clock className="w-3 h-3" />Stale
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* status / priority / urgency */}
              <div className="grid grid-cols-3 gap-3">
                <Field label="Status">
                  <select
                    value={task.status}
                    onChange={e => set({ status: e.target.value as TaskStatus })}
                    className={cn('w-full text-xs rounded-lg px-2 py-2 border focus:outline-none bg-transparent cursor-pointer', STATUS_COLORS[task.status])}
                  >
                    {STATUSES.map(s => <option key={s} value={s} className="bg-zinc-900 text-white">{STATUS_LABELS[s]}</option>)}
                  </select>
                </Field>
                <Field label="Priority">
                  <select
                    value={task.priority}
                    onChange={e => set({ priority: e.target.value as Priority })}
                    className={cn('w-full text-xs rounded-lg px-2 py-2 border focus:outline-none bg-transparent cursor-pointer', PRIORITY_COLORS[task.priority])}
                  >
                    {PRIORITIES.map(p => <option key={p} value={p} className="bg-zinc-900 text-white capitalize">{p}</option>)}
                  </select>
                </Field>
                <Field label="Urgency">
                  <select
                    value={task.urgency}
                    onChange={e => set({ urgency: e.target.value as Urgency })}
                    className={cn('w-full text-xs rounded-lg px-2 py-2 border focus:outline-none bg-transparent cursor-pointer', URGENCY_COLORS[task.urgency])}
                  >
                    {URGENCIES.map(u => <option key={u} value={u} className="bg-zinc-900 text-white capitalize">{u}</option>)}
                  </select>
                </Field>
              </div>

              {/* due date */}
              <Field label="Due date">
                <input
                  type="datetime-local"
                  defaultValue={task.due_date ? task.due_date.slice(0, 16) : ''}
                  onBlur={e => set({ due_date: e.target.value ? new Date(e.target.value).toISOString() : null })}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-indigo-500"
                />
              </Field>

              {/* description */}
              <Field label="Description">
                <textarea
                  key={task.id}
                  defaultValue={task.description ?? ''}
                  onBlur={e => { if (e.target.value !== (task.description ?? '')) set({ description: e.target.value || null }) }}
                  rows={4}
                  placeholder="Add details about this task..."
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500 resize-none"
                />
              </Field>

              {/* contacts */}
              <Field label={<span className="flex items-center gap-1.5"><User className="w-3 h-3" />Contacts</span>}>
                <div className="space-y-2">
                  {task.contacts.map((c, i) => (
                    <div key={i} className="flex items-center justify-between bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-3 py-2">
                      <div>
                        <p className="text-sm text-[var(--text-primary)]">{c.name}</p>
                        {c.email && <p className="text-xs text-[var(--text-muted)]">{c.email}</p>}
                      </div>
                      <button onClick={() => removeContact(i)} className="text-[var(--text-muted)] hover:text-red-400 transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input value={newContact.name} onChange={e => setNewContact(p => ({ ...p, name: e.target.value }))}
                      placeholder="Name"
                      className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
                    />
                    <input value={newContact.email ?? ''} onChange={e => setNewContact(p => ({ ...p, email: e.target.value }))}
                      placeholder="Email (optional)"
                      className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
                    />
                    <button onClick={addContact} className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg px-2.5 py-2 text-xs transition-colors">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Field>

              {/* links */}
              <Field label={<span className="flex items-center gap-1.5"><ExternalLink className="w-3 h-3" />Links</span>}>
                <div className="space-y-2">
                  {task.links.map((l, i) => (
                    <div key={i} className="flex items-center justify-between bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-3 py-2">
                      <a href={l.url} target="_blank" rel="noreferrer"
                        className="text-sm text-indigo-400 hover:text-indigo-300 truncate"
                        onClick={e => e.stopPropagation()}
                      >
                        {l.label}
                      </a>
                      <button onClick={() => removeLink(i)} className="text-[var(--text-muted)] hover:text-red-400 transition-colors ml-2 shrink-0">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input value={newLink.label} onChange={e => setNewLink(p => ({ ...p, label: e.target.value }))}
                      placeholder="Label"
                      className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
                    />
                    <input value={newLink.url} onChange={e => setNewLink(p => ({ ...p, url: e.target.value }))}
                      placeholder="https://..."
                      className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
                    />
                    <button onClick={addLink} className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg px-2.5 py-2 text-xs transition-colors">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Field>

              {/* tags */}
              <Field label={<span className="flex items-center gap-1.5"><Tag className="w-3 h-3" />Tags</span>}>
                <div className="flex flex-wrap gap-2 mb-2">
                  {task.tags.map(tag => (
                    <span key={tag} className="flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-2.5 py-1 rounded-full">
                      {tag}
                      <button onClick={() => removeTag(tag)} className="text-[var(--text-muted)] hover:text-red-400 transition-colors">
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={newTag} onChange={e => setNewTag(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTag()}
                    placeholder="Add tag..."
                    className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
                  />
                  <button onClick={addTag} className="bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg px-2.5 py-2 text-xs transition-colors">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Field>

              {/* meta */}
              <div className="text-xs text-[var(--text-muted)] space-y-1 pt-2 border-t border-[var(--border)]">
                <p>Created {formatDistanceToNow(new Date(task.created_at))} ago</p>
                <p>Last activity {formatDistanceToNow(new Date(task.last_activity_at))} ago</p>
              </div>
            </>
          ) : tab === 'deps' ? (
            <DepsTab taskId={taskId} projectId={projectId} />
          ) : (
            <>
              {/* sticky note input at top */}
              <div className="mb-5 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4">
                <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-2">Add note / update</p>
                <textarea
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  placeholder="What did you do? What's the current status?..."
                  rows={3}
                  className="w-full bg-[var(--bg-raised)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500 resize-none"
                />
                <button
                  onClick={() => noteText.trim() && noteMut.mutate(noteText.trim())}
                  disabled={!noteText.trim() || noteMut.isPending}
                  className="mt-2 w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm py-2 rounded-lg transition-colors font-medium"
                >
                  {noteMut.isPending ? 'Saving...' : 'Add Note'}
                </button>
              </div>
              <div className="space-y-2">
                {history.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)] text-center py-8">No history yet — add a note above</p>
                ) : history.map(entry => (
                  <div key={entry.id} className={cn(
                    'rounded-xl px-4 py-3 text-sm border',
                    entry.entry_type === 'note'
                      ? 'bg-indigo-500/10 border-indigo-500/20'
                      : 'bg-[var(--bg-surface)] border-[var(--border)]',
                  )}>
                    <div className="flex items-center gap-2 mb-1">
                      {entry.entry_type === 'note'
                        ? <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        : <History className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      }
                      <span className="text-xs text-[var(--text-muted)]">
                        {format(new Date(entry.created_at), 'MMM d, yyyy · HH:mm')}
                      </span>
                    </div>
                    <p className={cn('text-sm', entry.entry_type === 'note' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]')}>
                      {entry.content}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
        active ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
      )}
    >
      {children}
    </button>
  )
}

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5 uppercase tracking-wide">{label}</label>
      {children}
    </div>
  )
}

function DepsTab({ taskId, projectId }: { taskId: string; projectId: string }) {
  const qc = useQueryClient()
  const [searchVal, setSearchVal] = useState('')
  const [depType, setDepType] = useState<'blocked_by' | 'blocks'>('blocked_by')

  const { data: deps } = useQuery({
    queryKey: ['task-deps', taskId],
    queryFn: () => getTaskDeps(taskId),
  })

  const { data: projectTasks = [] } = useQuery({
    queryKey: ['tasks', projectId],
    queryFn: () => getTasks(projectId),
  })

  const addMut = useMutation({
    mutationFn: ({ blockerId, blockedId }: { blockerId: string; blockedId: string }) =>
      addTaskDep(blockerId, blockedId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task-deps', taskId] }),
  })

  const removeMut = useMutation({
    mutationFn: ({ blockerId, blockedId }: { blockerId: string; blockedId: string }) =>
      removeTaskDep(blockerId, blockedId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task-deps', taskId] }),
  })

  const filtered = projectTasks.filter(t =>
    t.id !== taskId && t.title.toLowerCase().includes(searchVal.toLowerCase())
  ).slice(0, 8)

  const handleAdd = (otherId: string) => {
    if (depType === 'blocked_by') {
      addMut.mutate({ blockerId: otherId, blockedId: taskId })
    } else {
      addMut.mutate({ blockerId: taskId, blockedId: otherId })
    }
    setSearchVal('')
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">Blocked by</p>
        {deps?.blocked_by.length === 0 && <p className="text-xs text-[var(--text-muted)]">None</p>}
        <div className="space-y-2">
          {deps?.blocked_by.map(d => (
            <div key={d.id} className="flex items-center justify-between bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2.5">
              <div>
                <p className="text-sm text-[var(--text-primary)]">{d.title}</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{d.project_name} · <span className="capitalize">{d.status.replace('_', ' ')}</span></p>
              </div>
              <button onClick={() => removeMut.mutate({ blockerId: d.id, blockedId: taskId })}
                className="text-[var(--text-muted)] hover:text-red-400 transition-colors ml-2">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">Blocking</p>
        {deps?.blocking.length === 0 && <p className="text-xs text-[var(--text-muted)]">None</p>}
        <div className="space-y-2">
          {deps?.blocking.map(d => (
            <div key={d.id} className="flex items-center justify-between bg-orange-500/10 border border-orange-500/20 rounded-lg px-3 py-2.5">
              <div>
                <p className="text-sm text-[var(--text-primary)]">{d.title}</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{d.project_name} · <span className="capitalize">{d.status.replace('_', ' ')}</span></p>
              </div>
              <button onClick={() => removeMut.mutate({ blockerId: taskId, blockedId: d.id })}
                className="text-[var(--text-muted)] hover:text-red-400 transition-colors ml-2">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-[var(--border)] pt-5">
        <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">Add dependency</p>
        <div className="flex gap-2 mb-3">
          <button onClick={() => setDepType('blocked_by')}
            className={cn('text-xs px-3 py-1.5 rounded-lg border transition-colors', depType === 'blocked_by' ? 'bg-red-500/20 border-red-500/40 text-red-400' : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
          >Is blocked by...</button>
          <button onClick={() => setDepType('blocks')}
            className={cn('text-xs px-3 py-1.5 rounded-lg border transition-colors', depType === 'blocks' ? 'bg-orange-500/20 border-orange-500/40 text-orange-400' : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
          >Blocks...</button>
        </div>
        <input
          value={searchVal}
          onChange={e => setSearchVal(e.target.value)}
          placeholder="Search tasks in this project..."
          className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500 mb-2"
        />
        {searchVal && (
          <div className="space-y-1">
            {filtered.length === 0 && <p className="text-xs text-[var(--text-muted)] px-2">No tasks found</p>}
            {filtered.map(t => (
              <button key={t.id} onClick={() => handleAdd(t.id)}
                className="w-full text-left bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] transition-colors"
              >
                {t.title}
                <span className="text-xs text-[var(--text-muted)] ml-2 capitalize">{t.status.replace('_', ' ')}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
