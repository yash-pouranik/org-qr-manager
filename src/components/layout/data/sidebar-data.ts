import {
  LayoutDashboard,
  QrCode,
  Sparkles,
  Building2,
  Users,
  BarChart3,
  Settings,
  ClipboardCheck,
  PlusCircle,
  LayoutGrid,
  LifeBuoy,
  FileQuestion,
  UserCheck,
  Trophy,
  FileSpreadsheet,
} from 'lucide-react'
import { type NavGroup } from '../types'

export const hubNavGroups: NavGroup[] = [
  {
    title: 'Tools Hub',
    items: [
      {
        title: 'All Tools',
        url: '/',
        icon: LayoutGrid,
      },
      {
        title: 'QR Management',
        url: '/qr',
        icon: QrCode,
      },
      {
        title: 'Assessment Portal',
        url: '/assessments',
        icon: ClipboardCheck,
      },
      {
        title: 'Form Builder',
        url: '/forms',
        icon: FileSpreadsheet,
      },
    ],
  },
]

export const formNavGroups: NavGroup[] = [
  {
    title: 'Form Builder',
    items: [
      {
        title: 'All Forms',
        url: '/forms',
        icon: FileSpreadsheet,
      },
      {
        title: 'Create Form',
        url: '/forms/create',
        icon: PlusCircle,
      },
    ],
  },
]

export const qrNavGroups: NavGroup[] = [
  {
    title: 'QR Operations',
    items: [
      {
        title: 'QR Overview',
        url: '/qr',
        icon: LayoutDashboard,
      },
      {
        title: 'QR Directory',
        url: '/qr-codes',
        icon: QrCode,
      },
      {
        title: 'QR Generator',
        url: '/qr-codes/create',
        icon: Sparkles,
      },
      {
        title: 'Scan Analytics',
        url: '/analytics',
        icon: BarChart3,
      },
    ],
  },
]

export const assessmentNavGroups: NavGroup[] = [
  {
    title: 'Assessments',
    items: [
      {
        title: 'All Assessments',
        url: '/assessments',
        icon: ClipboardCheck,
      },
      {
        title: 'Create Assessment',
        url: '/assessments/create',
        icon: PlusCircle,
      },
      {
        title: 'Questions & Timers',
        url: '/assessments/questions',
        icon: FileQuestion,
      },
      {
        title: 'Participants & Ops',
        url: '/assessments/participants',
        icon: UserCheck,
      },
      {
        title: 'Results & Leaderboard',
        url: '/assessments/results',
        icon: Trophy,
      },
    ],
  },
]

export const sharedNavGroups: NavGroup[] = [
  {
    title: 'Organization & Access',
    items: [
      {
        title: 'Departments',
        url: '/departments',
        icon: Building2,
      },
      {
        title: 'User Management',
        url: '/users',
        icon: Users,
      },
    ],
  },
  {
    title: 'Preferences',
    items: [
      {
        title: 'Settings',
        url: '/settings',
        icon: Settings,
      },
      {
        title: 'Help & Support',
        url: '/help',
        icon: LifeBuoy,
      },
    ],
  },
]

export const sidebarData = {
  user: {
    name: 'Administrator',
    email: 'admin@organization.local',
    avatar: '/images/favicon.png',
  },
  teams: [],
  navGroups: [...qrNavGroups, ...assessmentNavGroups, ...sharedNavGroups],
}
