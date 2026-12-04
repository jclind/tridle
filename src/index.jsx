import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import 'normalize.css'
import './index.scss'
import './themes.scss'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
