import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import {
  Bot, Calendar, ChevronLeft, ChevronRight,
  Mail, NotebookPen, Search, CheckSquare, Workflow,
} from 'lucide-react'
import clsx from 'clsx'

const NAV = [
  { to: '/chat',        icon: Bot,         label: 'AI Chat'      },
  { to: '/tasks',       icon: CheckSquare, label: 'Tasks'        },
  { to: '/notes',       icon: NotebookPen, label: 'Notes'        },
  { to: '/calendar',    icon: Calendar,    label: 'Calendar'     },
  { to: '/email',       icon: Mail,        label: 'Email'        },
  { to: '/search',      icon: Search,      label: 'Search'       },
  { to: '/automations', icon: Workflow,    label: 'Automations'  },
]

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-gray-950">
      <aside className={clsx(
        'flex flex-col shrink-0 border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 transition-all duration-200',
        collapsed ? 'w-16' : 'w-60'
      )}>
        <div className={clsx('flex items-center h-14 px-4 border-b border-gray-100 dark:border-gray-800', collapsed && 'justify-center')}>
          {collapsed
            ? <Bot className="w-6 h-6 text-brand-600" />
            : <Link to="/chat" className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white">
                <Bot className="w-5 h-5 text-brand-600 shrink-0" />
                <span className="truncate">PAI Assistant</span>
              </Link>
          }
        </div>

        <nav className="flex-1 py-3 space-y-0.5 px-2 overflow-y-auto">
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => clsx(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors duration-100',
                isActive
                  ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 font-medium'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
              )}
              title={collapsed ? label : undefined}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-gray-100 dark:border-gray-800 p-2">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            {collapsed
              ? <ChevronRight className="w-4 h-4" />
              : <><ChevronLeft className="w-4 h-4" /><span>Collapse</span></>
            }
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
