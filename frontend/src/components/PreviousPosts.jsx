import { useEffect, useState } from 'react'
import api from '../config/axios'

const getPreviousPosts = async () => {
  const response = await api.get('/posts/previous', {
    withCredentials: true,
  })
  if (!Array.isArray(response.data.posts)) {
    throw new Error('Unexpected response while loading previous posts.')
  }
  return response.data.posts.filter((post) =>
    ['published', 'failed', 'verification_required'].includes(post.status),
  )
}

const getLoadErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  'Unable to load previous posts.'

const formatScheduledAt = (value) => {
  if (!value) return 'Time unavailable'

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function PreviousPosts({ onClick }) {
  const [posts, setPosts] = useState([])
  const [isLoadingPosts, setIsLoadingPosts] = useState(true)
  const [postsError, setPostsError] = useState('')

  const interactiveClasses = onClick
    ? 'cursor-pointer hover:border-slate-300'
    : ''

  useEffect(() => {
    let isActive = true

    const loadPreviousPosts = async () => {
      try {
        const previousPosts = await getPreviousPosts()
        if (isActive) {
          setPosts(previousPosts)
          setPostsError('')
        }
      } catch (error) {
        if (isActive) setPostsError(getLoadErrorMessage(error))
      } finally {
        if (isActive) setIsLoadingPosts(false)
      }
    }

    loadPreviousPosts()
    const refreshInterval = window.setInterval(loadPreviousPosts, 10000)

    return () => {
      isActive = false
      window.clearInterval(refreshInterval)
    }
  }, [])

  return (
    <section
      onClick={onClick}
      className={`rounded-xl border border-slate-200 bg-white p-6 shadow-2xs transition ${interactiveClasses}`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">Previous Posts</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          Archive
        </span>
      </div>
      <p className="text-sm leading-relaxed text-slate-600">
        Published posts, failures, and posts needing verification appear here.
      </p>

      <div className="mt-5 space-y-3" aria-live="polite">
        {isLoadingPosts && (
          <p className="text-sm text-slate-500">Loading previous posts...</p>
        )}
        {postsError && (
          <p role="alert" className="text-sm text-red-600">
            {postsError}
          </p>
        )}
        {!isLoadingPosts && !postsError && posts.length === 0 && (
          <p className="text-sm text-slate-500">
            No published, failed, or unverified posts yet.
          </p>
        )}
        {!isLoadingPosts && !postsError && posts.length > 0 && (
          <ul className="space-y-3">
            {posts.map((post) => (
              <li
                key={post.id}
                className="rounded-lg border border-slate-200 p-3"
              >
                <p className="whitespace-pre-wrap text-sm text-slate-800">
                  {post.content}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">
                    {formatScheduledAt(post.scheduled_at ?? post.scheduledAt)}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      post.status === 'published'
                        ? 'bg-emerald-50 text-emerald-700'
                        : post.status === 'verification_required'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {post.status}
                  </span>
                </div>
                {post.last_error && (
                  <p
                    className={`mt-2 text-xs ${
                      post.status === 'failed' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {post.last_error}
                  </p>
                )}
                {post.linkedin_post_id && (
                  <p className="mt-2 break-all text-xs text-slate-500">
                    LinkedIn post ID: {post.linkedin_post_id}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default PreviousPosts
