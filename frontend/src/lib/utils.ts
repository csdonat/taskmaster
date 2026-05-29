import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Priority, Urgency, TaskStatus } from '../types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const PRIORITY_COLORS: Record<Priority, string> = {
  low: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  medium: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  high: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  critical: 'bg-red-500/20 text-red-300 border-red-500/30',
}

export const URGENCY_COLORS: Record<Urgency, string> = {
  low: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  medium: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  high: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  immediate: 'bg-red-500/20 text-red-300 border-red-500/30',
}

export const STATUS_COLORS: Record<TaskStatus, string> = {
  todo: 'bg-blue-500/20 text-blue-300',
  in_progress: 'bg-indigo-500/20 text-indigo-300',
  waiting: 'bg-yellow-500/20 text-yellow-300',
  blocked: 'bg-red-500/20 text-red-300',
  review: 'bg-purple-500/20 text-purple-300',
  done: 'bg-green-500/20 text-green-300',
  cancelled: 'bg-slate-600/20 text-slate-500 line-through',
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  waiting: 'Waiting',
  blocked: 'Blocked',
  review: 'Review',
  done: 'Done',
  cancelled: 'Cancelled',
}

export const HEALTH_COLOR = (score: number) => {
  if (score >= 75) return 'text-green-400'
  if (score >= 50) return 'text-yellow-400'
  if (score >= 25) return 'text-orange-400'
  return 'text-red-400'
}

export const HEALTH_LABEL = (score: number) => {
  if (score >= 75) return 'Healthy'
  if (score >= 50) return 'Moderate'
  if (score >= 25) return 'At Risk'
  return 'Critical'
}

export const PROJECT_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
  '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#06b6d4', '#3b82f6',
]
