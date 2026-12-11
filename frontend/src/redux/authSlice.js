import { createSlice } from '@reduxjs/toolkit'

const initialState = {
  isAuthenticated: false,
  isCheckingAuth: true,
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setIsAuthenticated(state, action) {
      state.isAuthenticated = action.payload
    },
    setIsCheckingAuth(state, action) {
      state.isCheckingAuth = action.payload
    },
  },
})

export const { setIsAuthenticated, setIsCheckingAuth } = authSlice.actions
export default authSlice.reducer
