import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import api from '../config/axios'
import { setIsAuthenticated } from '../redux/authSlice'
import PreviousPosts from '../components/PreviousPosts'
import SchedulePost from '../components/SchedulePost'

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', badge: null },
  { id: 'schedule', label: 'Schedule Post', badge: 'Upcoming' },
  { id: 'previous', label: 'Previous Posts', badge: 'Archive' },
]

function Dashboard() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  const handleLogout = async () => {
    setIsLoggingOut(true)
    setLogoutError('')

    try {
      await api.post('/auth/logout')
      dispatch(setIsAuthenticated(false))
      navigate('/signin', { replace: true })
    } catch (error) {
      setLogoutError(
        error.response?.data?.message || 'Unable to log out. Please try again.',
      )
    } finally {
      setIsLoggingOut(false)
    }
  }

  const handleSelectTab = (id) => {
    setActiveTab(id)
    setSidebarOpen(false)
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col justify-between border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
      
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
            <span className="text-lg font-bold tracking-tight text-slate-900">
              PostScheduler
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
              aria-label="Close sidebar"
            >
              ✕
            </button>
          </div>


          <nav className="space-y-1 p-4" aria-label="Sidebar Navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        isActive
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

    
        <div className="border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-100 hover:text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoggingOut ? 'Logging out...' : 'Logout'}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar"
            >
              ☰
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                {currentNav.label}
              </h1>
            </div>
          </div>
        </header>


        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {logoutError && (
            <div
              role="alert"
              className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {logoutError}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <SchedulePost onClick={() => setActiveTab('schedule')} />
              <PreviousPosts onClick={() => setActiveTab('previous')} />
            </div>
          )}

          {activeTab === 'schedule' && (
            <SchedulePost />
          )}

          {activeTab === 'previous' && (
            <PreviousPosts />
          )}
        </main>
      </div>
    </div>
  )
}

export default Dashboard