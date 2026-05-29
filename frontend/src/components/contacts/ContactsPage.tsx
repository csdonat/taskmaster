import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Users, Mail, ChevronDown, ChevronRight } from 'lucide-react'
import { getContacts } from '../../api/client'
import { STATUS_COLORS, STATUS_LABELS, cn } from '../../lib/utils'
import type { TaskStatus } from '../../types'

export function ContactsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['contacts'],
    queryFn: getContacts,
  })

  const filtered = contacts.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.email ?? '').toLowerCase().includes(search.toLowerCase())
  )

  const toggle = (key: string) =>
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center gap-3 mb-2">
        <Users className="w-6 h-6 text-indigo-400" />
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Contacts</h2>
      </div>
      <p className="text-[var(--text-secondary)] text-sm mb-6">
        All people linked to your tasks, aggregated across projects.
      </p>

      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search by name or email..."
        className="w-full mb-6 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
      />

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => <div key={i} className="bg-[var(--bg-surface)] h-14 rounded-xl animate-pulse border border-[var(--border)]" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-[var(--text-muted)]">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No contacts found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(contact => {
            const key = `${contact.name}|${contact.email}`
            const open = expanded.has(key)
            return (
              <div key={key} className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl overflow-hidden">
                <button
                  onClick={() => toggle(key)}
                  className="w-full flex items-center gap-4 px-4 py-3 hover:bg-[var(--bg-raised)] transition-colors text-left"
                >
                  <div className="w-9 h-9 rounded-full bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                    <span className="text-sm font-semibold text-indigo-400">
                      {contact.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">{contact.name}</p>
                    {contact.email && (
                      <p className="text-xs text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3" />{contact.email}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-[var(--text-muted)] shrink-0">
                    {contact.task_count} task{contact.task_count !== 1 ? 's' : ''}
                  </span>
                  {open
                    ? <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    : <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  }
                </button>

                {open && (
                  <div className="border-t border-[var(--border)] px-4 py-2 space-y-1.5 bg-[var(--bg-raised)]">
                    {contact.tasks.map(t => (
                      <div
                        key={t.task_id}
                        onClick={() => navigate(`/projects/${t.project_id}`)}
                        className="flex items-center gap-3 py-1.5 px-2 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <span className={cn('text-xs px-2 py-0.5 rounded-full', STATUS_COLORS[t.status as TaskStatus])}>
                          {STATUS_LABELS[t.status as TaskStatus]}
                        </span>
                        <span className="text-sm text-[var(--text-primary)] truncate flex-1">{t.task_title}</span>
                        <span className="text-xs text-[var(--text-muted)] truncate hidden sm:block">{t.project_name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
