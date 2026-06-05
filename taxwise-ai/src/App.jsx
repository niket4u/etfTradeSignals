import { useState } from 'react'
import Sidebar from './components/Sidebar'
import ChatPanel from './components/ChatPanel'
import Dashboard from './pages/Dashboard'

const PAGES = ['dashboard', 'chat', 'forms', 'documents']

export default function App() {
  const [activePage, setActivePage] = useState('dashboard')

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <main className="flex-1 overflow-auto">
        {activePage === 'dashboard' && <Dashboard onNavigate={setActivePage} />}
        {activePage === 'chat' && <ChatPanel />}
        {activePage === 'forms' && (
          <div className="p-8">
            <h2 className="text-2xl font-semibold text-gray-800">Tax Forms</h2>
            <p className="mt-2 text-gray-500">Form builder coming soon.</p>
          </div>
        )}
        {activePage === 'documents' && (
          <div className="p-8">
            <h2 className="text-2xl font-semibold text-gray-800">Documents</h2>
            <p className="mt-2 text-gray-500">Document manager coming soon.</p>
          </div>
        )}
      </main>
    </div>
  )
}
