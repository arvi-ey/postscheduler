import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import CheckAuth from './components/CheckAuth.jsx'
import store from './redux/store'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <CheckAuth>
          <App />
        </CheckAuth>
      </BrowserRouter>
    </Provider>
  </StrictMode>,
)
