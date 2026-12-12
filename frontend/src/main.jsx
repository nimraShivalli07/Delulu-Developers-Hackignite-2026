import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#F8F6F1] p-8 text-[#280B0F]">
          <div className="mx-auto max-w-lg rounded-lg border border-[#8D3A3C]/30 bg-white p-6">
            <h1 className="text-lg font-bold text-[#8D3A3C]">Application Error</h1>
            <p className="mt-2 text-xs text-[#61564D]">{this.state.error.message}</p>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
