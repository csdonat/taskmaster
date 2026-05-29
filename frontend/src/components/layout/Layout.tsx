import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'

export function Layout() {
  const [activeWorkspace, setActiveWorkspace] = useState<string | null>(null)

  return (
    <div className="flex min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      <Sidebar activeWorkspace={activeWorkspace} onWorkspaceChange={setActiveWorkspace} />
      <main className="flex-1 overflow-auto">
        <Outlet context={{ activeWorkspace }} />
      </main>
    </div>
  )
}
