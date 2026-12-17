import { KeyRound, X } from 'lucide-react'
import { useState } from 'react'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  onSaved: () => void
}

export function SettingsModal({ isOpen, onClose, onSaved }: SettingsModalProps) {
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem('clarify_gemini_api_key') || ''
  )

  if (!isOpen) return null

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (apiKey.trim()) {
      localStorage.setItem('clarify_gemini_api_key', apiKey.trim())
    } else {
      localStorage.removeItem('clarify_gemini_api_key')
    }
    onSaved()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-500" />
            <h3 className="text-sm font-semibold text-slate-900">AI Engine Settings</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Clarify AI works out-of-the-box using the built-in <strong>Smart Local NLP</strong>{' '}
            parser. To enable live <strong>Gemini 2.5 Flash</strong> structured extraction, paste
            your Gemini API key below (stored only in your browser&apos;s localStorage) or set{' '}
            <code className="bg-slate-100 px-1 rounded">GEMINI_API_KEY</code> in{' '}
            <code className="bg-slate-100 px-1 rounded">.env</code>.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Gemini API Key (Optional)
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza..."
              className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-500 text-white text-xs font-semibold hover:bg-indigo-600"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
