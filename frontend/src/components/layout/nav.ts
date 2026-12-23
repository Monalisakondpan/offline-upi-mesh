import { House, LayoutDashboard, List, Network, ReceiptText, Send, Sparkles, Users, Workflow, type LucideIcon } from 'lucide-react'
import type { Role } from '../../lib/types'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Match only this exact path (for the home links). */
  end?: boolean
}

export const NAV: Record<Role, NavItem[]> = {
  USER: [
    { to: '/', label: 'Home', icon: House, end: true },
    { to: '/pay', label: 'Send', icon: Send },
    { to: '/history', label: 'History', icon: ReceiptText },
    { to: '/mesh', label: 'Mesh', icon: Network },
    { to: '/assistant', label: 'Assistant', icon: Sparkles },
  ],
  ADMIN: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/payments', label: 'Payments', icon: List },
    { to: '/admin/accounts', label: 'Accounts', icon: Users },
    { to: '/admin/pipeline', label: 'Pipeline', icon: Workflow },
    { to: '/mesh', label: 'Mesh', icon: Network },
    { to: '/assistant', label: 'Assistant', icon: Sparkles },
  ],
}
