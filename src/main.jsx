import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
// Inter, bundled — this is an offline-first desktop app, so the typeface has
// to ship with it. Latin subset only, and only the four weights the UI uses.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
