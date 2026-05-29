export type Priority = 'low' | 'medium' | 'high' | 'critical'
export type Urgency = 'low' | 'medium' | 'high' | 'immediate'
export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'blocked' | 'review' | 'done' | 'cancelled'

export interface Workspace {
  id: string
  name: string
  icon: string
  color: string
  created_at: string
  updated_at: string
  project_count: number
}

export interface ProjectStats {
  total: number
  done: number
  in_progress: number
  waiting: number
  blocked: number
  todo: number
  overdue: number
  health_score: number
  last_activity_at: string | null
  last_done_title: string | null
  next_todo_title: string | null
}

export interface Project {
  id: string
  workspace_id: string | null
  name: string
  description: string | null
  color: string
  archived: boolean
  sort_order: number
  created_at: string
  updated_at: string
  stats: ProjectStats | null
}

export interface ContactItem {
  name: string
  email?: string
}

export interface LinkItem {
  label: string
  url: string
}

export interface Task {
  id: string
  project_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: Priority
  urgency: Urgency
  due_date: string | null
  contacts: ContactItem[]
  links: LinkItem[]
  tags: string[]
  stale_threshold_days: number
  created_at: string
  updated_at: string
  last_activity_at: string
  is_stale: boolean
  is_overdue: boolean
}

export interface TaskHistory {
  id: string
  task_id: string
  entry_type: 'note' | 'change'
  content: string
  field_name: string | null
  old_value: string | null
  new_value: string | null
  created_at: string
}

export interface FocusTask extends Task {
  project_name: string
  project_color: string
  focus_score: number
}

export interface DeadlineItem {
  task_id: string
  task_title: string
  project_id: string
  project_name: string
  project_color: string
  due_date: string
  priority: Priority
  urgency: Urgency
  status: TaskStatus
  days_until_due: number
}

export interface GlobalActivityItem {
  task_id: string
  task_title: string
  project_id: string
  project_name: string
  project_color: string
  entry_type: 'note' | 'change'
  content: string
  field_name: string | null
  created_at: string
}

export interface DailyPlan {
  plan_date: string
  today_task_ids: string[]
  tomorrow_task_ids: string[]
}
