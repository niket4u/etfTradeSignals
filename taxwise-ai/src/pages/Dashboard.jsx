import { MessageSquare, FileText, Download, ArrowRight } from 'lucide-react'

const QUICK_ACTIONS = [
  {
    icon: MessageSquare,
    title: 'Ask AI Assistant',
    description: 'Get answers about deductions, credits, and filing requirements.',
    page: 'chat',
    color: 'blue',
  },
  {
    icon: FileText,
    title: 'Fill Tax Forms',
    description: 'Guided form wizard for 1040, Schedule C, and more.',
    page: 'forms',
    color: 'emerald',
  },
  {
    icon: Download,
    title: 'Export to PDF',
    description: 'Generate a professional summary of your tax information.',
    page: 'documents',
    color: 'violet',
  },
]

const COLOR_MAP = {
  blue: 'bg-blue-50 text-blue-700 hover:bg-blue-100',
  emerald: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
  violet: 'bg-violet-50 text-violet-700 hover:bg-violet-100',
}

const ICON_COLOR_MAP = {
  blue: 'bg-blue-100 text-blue-600',
  emerald: 'bg-emerald-100 text-emerald-600',
  violet: 'bg-violet-100 text-violet-600',
}

export default function Dashboard({ onNavigate }) {
  const year = new Date().getFullYear()

  return (
    <div className="p-8 max-w-4xl">
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-gray-900">Welcome to TaxWise AI</h2>
        <p className="mt-2 text-gray-500">
          Tax year {year} &mdash; Your AI-powered CPA assistant. All data stays on this device.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        {QUICK_ACTIONS.map(({ icon: Icon, title, description, page, color }) => (
          <button
            key={page}
            onClick={() => onNavigate(page)}
            className={`text-left p-5 rounded-2xl border border-transparent transition-colors ${COLOR_MAP[color]}`}
          >
            <div className={`inline-flex p-2.5 rounded-xl mb-3 ${ICON_COLOR_MAP[color]}`}>
              <Icon size={20} />
            </div>
            <h3 className="font-semibold text-gray-900">{title}</h3>
            <p className="text-sm mt-1 text-gray-600">{description}</p>
            <div className="flex items-center gap-1 mt-3 text-sm font-medium">
              Get started <ArrowRight size={14} />
            </div>
          </button>
        ))}
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-800">
        <strong>Privacy first:</strong> TaxWise AI runs entirely in your browser. Your tax data is
        stored only in localStorage on this device and is never transmitted to any server — except
        the Claude API when you use the AI assistant (which uses only the text you send).
      </div>
    </div>
  )
}
