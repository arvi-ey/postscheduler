import { useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import api from '../config/axios'
import {
  setIsAuthenticated,
  setIsCheckingAuth,
} from '../redux/authSlice'

function CheckAuth({ children }) {
  const dispatch = useDispatch()
  const isCheckingAuth = useSelector((state) => state.auth.isCheckingAuth)
  const hasCheckedAuth = useRef(false)

  useEffect(() => {
    if (hasCheckedAuth.current) return
    hasCheckedAuth.current = true

    const checkAuth = async () => {
      try {
        await api.get('/auth/me')
        dispatch(setIsAuthenticated(true))
      } catch {
        dispatch(setIsAuthenticated(false))
      } finally {
        dispatch(setIsCheckingAuth(false))
      }
    }

    checkAuth()
  }, [dispatch])

  if (isCheckingAuth) {
    return <p>Loading...</p>
  }

  return children
}

export default CheckAuth
