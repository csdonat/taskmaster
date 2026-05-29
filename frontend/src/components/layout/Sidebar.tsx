import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, Crosshair, Plus, X, Edit2, Trash2, Sun, Moon, Activity } from 'lucide-react'
import { getWorkspaces, createWorkspace, updateWorkspace, deleteWorkspace } from '../../api/client'
import { cn, PROJECT_COLORS } from '../../lib/utils'
import { useTheme } from '../../lib/theme'
import type { Workspace } from '../../types'

const WORKSPACE_ICONS = ['💼', '🏠', '🚀', '🎯', '⚙️', '🌱', '🔬', '🎨', '📚', '💡']

const nav = [
  { to: '/', icon: LayoutDashboard, label: 'All Projects' },
  { to: '/focus', icon: Crosshair, label: 'Daily Focus' },
  { to: '/activity', icon: Activity, label: 'Activity Feed' },
]

interface Props {
  activeWorkspace: string | null
  onWorkspaceChange: (id: string | null) => void
}

export function Sidebar({ activeWorkspace, onWorkspaceChange }: Props) {
  const { pathname } = useLocation()
  const qc = useQueryClient()
  const [wsModal, setWsModal] = useState<{ open: boolean; workspace?: Workspace }>({ open: false })

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: getWorkspaces,
  })

  const deleteMut = useMutation({
    mutationFn: deleteWorkspace,
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ['workspaces'] })
      if (activeWorkspace === id) onWorkspaceChange(null)
    },
  })

  const { theme, toggle } = useTheme()

  return (
    <aside className="w-56 shrink-0 bg-zinc-900 border-r border-zinc-800 flex flex-col h-screen sticky top-0">
      <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">TaskMaster</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Work, organized.</p>
        </div>
        <button
          onClick={toggle}
          className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
          title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <nav className="px-3 py-4 space-y-1 border-b border-zinc-800">
        {nav.map(({ to, icon: Icon, label }) => (
          <Link
            key={to}
            to={to}
            onClick={() => to === '/' && onWorkspaceChange(null)}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
              pathname === to && !activeWorkspace
                ? 'bg-indigo-600 text-white'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800',
            )}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>

      {/* Workspaces */}
      <div className="flex-1 overflow-auto px-3 py-4">
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-semibold text-zinc-600 uppercase tracking-wider">Workspaces</span>
          <button
            onClick={() => setWsModal({ open: true })}
            className="text-zinc-600 hover:text-zinc-400 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-0.5">
          {workspaces.map(ws => (
            <div
              key={ws.id}
              className={cn(
                'group flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition-all',
                activeWorkspace === ws.id
                  ? 'bg-zinc-700 text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800',
              )}
              onClick={() => {
                onWorkspaceChange(activeWorkspace === ws.id ? null : ws.id)
              }}
            >
              <span className="text-base leading-none">{ws.icon}</span>
              <span className="text-sm font-medium flex-1 truncate">{ws.name}</span>
              <span className="text-xs text-zinc-600 group-hover:hidden">{ws.project_count}</span>
              <div className="hidden group-hover:flex items-center gap-0.5" onClick={e => e.stopPropagation()}>
                <button
                  onClick={() => setWsModal({ open: true, workspace: ws })}
                  className="p-0.5 text-zinc-500 hover:text-white transition-colors"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
                <button
                  onClick={() => { if (confirm(`Delete workspace "${ws.name}"?`)) deleteMut.mutate(ws.id) }}
                  className="p-0.5 text-zinc-500 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
          {workspaces.length === 0 && (
            <p className="text-xs text-zinc-700 px-3 py-2">No workspaces yet</p>
          )}
        </div>
      </div>

      <div className="px-4 py-4 border-t border-zinc-800">
        <p className="text-xs text-zinc-600">v1.0.0</p>
      </div>

      {wsModal.open && createPortal(
        <WorkspaceModal
          workspace={wsModal.workspace}
          onClose={() => setWsModal({ open: false })}
        />,
        document.body,
      )}
    </aside>
  )
}

function WorkspaceModal({ workspace, onClose }: { workspace?: Workspace; onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState(workspace?.name ?? '')
  const [icon, setIcon] = useState(workspace?.icon ?? '💼')
  const [color, setColor] = useState(workspace?.color ?? PROJECT_COLORS[0])

  const mut = useMutation({
    mutationFn: () =>
      workspace
        ? updateWorkspace(workspace.id, { name, icon, color })
        : createWorkspace({ name, icon, color }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workspaces'] })
      onClose()
    },
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-6 w-full max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">{workspace ? 'Edit Workspace' : 'New Workspace'}</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors"><X className="w-5 h-5" /></button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wide">Name</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Work, Personal..."
              autoFocus
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-2 uppercase tracking-wide">Icon</label>
            <div className="flex flex-wrap gap-2">
              {WORKSPACE_ICONS.map(i => (
                <button
                  key={i}
                  onClick={() => setIcon(i)}
                  className={cn(
                    'text-xl w-9 h-9 rounded-lg border flex items-center justify-center transition-all',
                    icon === i ? 'border-indigo-500 bg-indigo-900/40' : 'border-zinc-700 hover:border-zinc-500',
                  )}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-2 uppercase tracking-wide">Color</label>
            <div className="flex gap-2 flex-wrap">
              {PROJECT_COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={cn('w-6 h-6 rounded-full ring-2 ring-offset-2 ring-offset-zinc-900', color === c ? 'ring-white' : 'ring-transparent')}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm text-zinc-400 hover:text-white transition-colors">Cancel</button>
          <button
            onClick={() => mut.mutate()}
            disabled={!name.trim() || mut.isPending}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {mut.isPending ? 'Saving...' : workspace ? 'Save' : 'Create'}
          </button>
        </div>
      </div>
    </div>
  )
}
