import { LayoutDashboard, MessageSquare, FileText, FolderOpen } from 'lucide-react'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'AI Assistant', icon: MessageSquare },
  { id: 'forms', label: 'Tax Forms', icon: FileText },
  { id: 'documents', label: 'Documents', icon: FolderOpen },
]

export default function Sidebar({ activePage, onNavigate }) {
  return (
    <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
      <div className="p-6 border-b border-gray-200">
        <h1 className="text-xl font-bold text-blue-700">TaxWise AI</h1>
        <p className="text-xs text-gray-500 mt-1">Your AI-powered CPA assistant</p>
      </div>

      <nav className="flex-1 p-4 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activePage === id
                ? 'bg-blue-50 text-blue-700'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-gray-200 text-xs text-gray-400">
        All data stored locally. Nothing sent to servers.
      </div>
    </aside>
  )
}
