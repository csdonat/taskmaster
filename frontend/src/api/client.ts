import axios from 'axios'
import type {
  Project, Task, TaskHistory, FocusTask, DeadlineItem, GlobalActivityItem, DailyPlan,
  ContactItem, LinkItem, Priority, Urgency, TaskStatus, Workspace,
} from '../types'

const api = axios.create({ baseURL: '/api' })

// ── Workspaces ────────────────────────────────────────────────────────────────

export const getWorkspaces = () =>
  api.get<Workspace[]>('/workspaces/').then(r => r.data)

export const createWorkspace = (data: { name: string; icon?: string; color?: string }) =>
  api.post<Workspace>('/workspaces/', data).then(r => r.data)

export const updateWorkspace = (id: string, data: Partial<{ name: string; icon: string; color: string }>) =>
  api.patch<Workspace>(`/workspaces/${id}`, data).then(r => r.data)

export const deleteWorkspace = (id: string) =>
  api.delete(`/workspaces/${id}`)

// ── Projects ──────────────────────────────────────────────────────────────────

export const getProjects = (includeArchived = false, workspaceId?: string | null) =>
  api.get<Project[]>('/projects/', {
    params: {
      include_archived: includeArchived,
      ...(workspaceId ? { workspace_id: workspaceId } : {}),
    },
  }).then(r => r.data)

export const createProject = (data: { name: string; description?: string; color?: string; workspace_id?: string | null }) =>
  api.post<Project>('/projects/', data).then(r => r.data)

export const updateProject = (id: string, data: Partial<{ name: string; description: string; color: string; archived: boolean; workspace_id: string | null }>) =>
  api.patch<Project>(`/projects/${id}`, data).then(r => r.data)

export const reorderProjects = (projectIds: string[]) =>
  api.put('/projects/reorder', { project_ids: projectIds })

export const deleteProject = (id: string) =>
  api.delete(`/projects/${id}`)

// ── Tasks ─────────────────────────────────────────────────────────────────────

export const getTasks = (projectId: string) =>
  api.get<Task[]>(`/tasks/by-project/${projectId}`).then(r => r.data)

export const createTask = (data: {
  project_id: string; title: string; description?: string
  status?: TaskStatus; priority?: Priority; urgency?: Urgency
  due_date?: string | null; contacts?: ContactItem[]; links?: LinkItem[]; tags?: string[]
}) => api.post<Task>('/tasks/', data).then(r => r.data)

export const getTask = (id: string) =>
  api.get<Task>(`/tasks/${id}`).then(r => r.data)

export const updateTask = (id: string, data: Partial<{
  title: string; description: string | null; status: TaskStatus
  priority: Priority; urgency: Urgency; due_date: string | null
  contacts: ContactItem[]; links: LinkItem[]; tags: string[]
  stale_threshold_days: number
}>) => api.patch<Task>(`/tasks/${id}`, data).then(r => r.data)

export const deleteTask = (id: string) =>
  api.delete(`/tasks/${id}`)

export const getTaskHistory = (id: string) =>
  api.get<TaskHistory[]>(`/tasks/${id}/history`).then(r => r.data)

export const addTaskNote = (id: string, content: string) =>
  api.post<TaskHistory>(`/tasks/${id}/notes`, { content }).then(r => r.data)

// ── Smart ─────────────────────────────────────────────────────────────────────

export const getDailyFocus = (limit = 20) =>
  api.get<FocusTask[]>('/smart/focus', { params: { limit } }).then(r => r.data)

export const getGlobalActivity = (limit = 100) =>
  api.get<GlobalActivityItem[]>('/smart/activity', { params: { limit } }).then(r => r.data)

export const getDailyPlan = (planDate: string) =>
  api.get<DailyPlan>('/smart/daily-plan', { params: { plan_date: planDate } }).then(r => r.data)

export const saveDailyPlan = (data: DailyPlan) =>
  api.put<DailyPlan>('/smart/daily-plan', data).then(r => r.data)

export const getUpcomingDeadlines = (days = 14) =>
  api.get<DeadlineItem[]>('/smart/deadlines', { params: { days } }).then(r => r.data)

// ── Task dependencies ─────────────────────────────────────────────────────────

export interface TaskDepSummary {
  id: string
  title: string
  status: string
  project_id: string
  project_name: string
}

export interface TaskDepsOut {
  blocked_by: TaskDepSummary[]
  blocking: TaskDepSummary[]
}

export const getTaskDeps = (taskId: string) =>
  api.get<TaskDepsOut>(`/tasks/${taskId}/deps`).then(r => r.data)

export const addTaskDep = (blockerId: string, blockedId: string) =>
  api.post('/tasks/deps', { blocker_id: blockerId, blocked_id: blockedId })

export const removeTaskDep = (blockerId: string, blockedId: string) =>
  api.delete(`/tasks/deps/${blockerId}/${blockedId}`)

// ── Project graph ─────────────────────────────────────────────────────────────

export interface GraphNode { id: string; name: string; color: string; health_score: number; task_count: number }
export interface GraphEdge { id: string; source: string; target: string; label: string | null }
export interface ProjectGraph { nodes: GraphNode[]; edges: GraphEdge[] }

export const getProjectGraph = () =>
  api.get<ProjectGraph>('/projects/graph').then(r => r.data)

export const addProjectDep = (dependentId: string, dependsOnId: string, label?: string) =>
  api.post('/projects/deps', { dependent_id: dependentId, depends_on_id: dependsOnId, label: label ?? null })

export const removeProjectDep = (depId: string) =>
  api.delete(`/projects/deps/${depId}`)

// ── Project history ───────────────────────────────────────────────────────────

export interface ProjectActivityItem {
  task_id: string
  task_title: string
  entry_type: string
  content: string
  field_name: string | null
  created_at: string
}

export const getProjectHistory = (projectId: string, limit = 50) =>
  api.get<ProjectActivityItem[]>(`/projects/${projectId}/history`, { params: { limit } }).then(r => r.data)

// ── Contacts ──────────────────────────────────────────────────────────────────

export interface ContactTaskRef {
  task_id: string
  task_title: string
  project_id: string
  project_name: string
  status: string
}

export interface ContactSummary {
  name: string
  email: string | null
  task_count: number
  tasks: ContactTaskRef[]
}

export const getContacts = () =>
  api.get<ContactSummary[]>('/smart/contacts').then(r => r.data)
