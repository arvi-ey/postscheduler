import { useEffect, useState } from 'react'
import api from '../config/axios'

const getScheduledPosts = async () => {
  const response = await api.get('/posts', { withCredentials: true })
  if (!Array.isArray(response.data.posts)) {
    throw new Error('Unexpected response while loading scheduled posts.')
  }
  return response.data.posts.filter((post) =>
    ['scheduled', 'queued', 'processing', 'retrying'].includes(post.status),
  )
}

const getLoadErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  'Unable to load scheduled posts.'

const formatScheduledAt = (value) => {
  if (!value) return 'Time unavailable'

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function SchedulePost({ onClick, onCreatePost }) {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [content, setContent] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [posts, setPosts] = useState([])
  const [isLoadingPosts, setIsLoadingPosts] = useState(true)
  const [postsError, setPostsError] = useState('')

  const interactiveClasses = onClick
    ? 'cursor-pointer hover:border-indigo-300'
    : ''

  const refreshScheduledPosts = async () => {
    setIsLoadingPosts(true)
    setPostsError('')
    try {
      setPosts(await getScheduledPosts())
    } catch (error) {
      setPostsError(getLoadErrorMessage(error))
    } finally {
      setIsLoadingPosts(false)
    }
  }

  useEffect(() => {
    let isActive = true

    const loadScheduledPosts = async () => {
      try {
        const scheduledPosts = await getScheduledPosts()
        if (isActive) {
          setPosts(scheduledPosts)
          setPostsError('')
        }
      } catch (error) {
        if (isActive) setPostsError(getLoadErrorMessage(error))
      } finally {
        if (isActive) setIsLoadingPosts(false)
      }
    }

    loadScheduledPosts()
    const refreshInterval = window.setInterval(loadScheduledPosts, 10000)

    return () => {
      isActive = false
      window.clearInterval(refreshInterval)
    }
  }, [])

  const openModal = (e) => {
    e?.stopPropagation()
    setErrorMessage('')
    setSuccessMessage('')
    setIsModalOpen(true)
  }

  const closeModal = () => {
    if (isSubmitting) return
    setIsModalOpen(false)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    const trimmedContent = content.trim()

    if (!trimmedContent || !scheduledAt) {
      setErrorMessage('Please complete all fields before scheduling.')
      return
    }

    const scheduledDate = new Date(scheduledAt)
    if (
      Number.isNaN(scheduledDate.getTime()) ||
      scheduledDate.getTime() <= Date.now()
    ) {
      setErrorMessage('Choose a publish date and time in the future.')
      return
    }

    const post = {
      content: trimmedContent,
      scheduledAt: scheduledDate.toISOString(),
    }

    setIsSubmitting(true)
    try {
      const response = await api.post('/posts', post, { withCredentials: true })
      onCreatePost?.(response.data.post ?? post)
      setContent('')
      setScheduledAt('')
      setSuccessMessage(response.data.message || 'Post scheduled successfully.')
      setIsModalOpen(false)
      await refreshScheduledPosts()
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          'Unable to schedule the post. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <section
        onClick={onClick}
        className={`rounded-xl border border-slate-200 bg-white p-6 shadow-2xs transition ${interactiveClasses}`}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Schedule Post
          </h2>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            Upcoming
          </span>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-slate-600">
          Create and track your scheduled posts here.
        </p>

        {successMessage && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
          >
            {successMessage}
          </p>
        )}

        <div className="mb-5 space-y-3" aria-live="polite">
          {isLoadingPosts && (
            <p className="text-sm text-slate-500">Loading scheduled posts...</p>
          )}
          {postsError && (
            <p role="alert" className="text-sm text-red-600">
              {postsError}
            </p>
          )}
          {!isLoadingPosts && !postsError && posts.length === 0 && (
            <p className="text-sm text-slate-500">No scheduled posts yet.</p>
          )}
          {!isLoadingPosts && !postsError && posts.length > 0 && (
            <ul className="space-y-3">
              {posts.map((post) => {
                const postScheduledAt = post.scheduled_at ?? post.scheduledAt

                return (
                  <li
                    key={post.id}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <p className="whitespace-pre-wrap text-sm text-slate-800">
                      {post.content}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      Scheduled for {formatScheduledAt(postScheduledAt)}
                      {post.status && ` · ${post.status}`}
                    </p>
                    {post.last_error && (
                      <p className="mt-2 text-xs text-amber-700">
                        {post.last_error}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-2xs transition hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:outline-none"
        >
          + Add Post
        </button>
      </section>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-post-modal-title"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3
                id="schedule-post-modal-title"
                className="text-lg font-semibold text-slate-900"
              >
                Schedule New Post
              </h3>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSubmitting}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {errorMessage}
                </p>
              )}

              <div>
                <label
                  htmlFor="post-schedule-time"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Publish Date &amp; Time
                </label>
                <input
                  id="post-schedule-time"
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="post-content"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Content
                </label>
                <textarea
                  id="post-content"
                  rows={4}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write your post content..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSubmitting}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-2xs transition hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? 'Scheduling...' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

export default SchedulePost