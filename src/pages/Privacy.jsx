import Icon from '../components/Icon'
import { FOLDER_NAME } from '../lib/drive'

const SECTIONS = [
  [
    'What the app stores',
    'Your business templates (logo, address, bank details, QR, signature), invoices, products and customers. They are kept on your device, in the browser.',
  ],
  [
    'Google Drive',
    `If you connect Google Drive, the app saves a copy of this data in a folder called “${FOLDER_NAME}” in your own Google Drive (compressed), small files with recent changes in its “changes” folder, and one copy per day for the last 10 days. The app asks only for the “drive.file” permission: it can see and change only the files it created itself. It cannot see any other file in your Drive.`,
  ],
  [
    'Who can see your data',
    'Only you. The app has no server: your data goes straight from your phone to your own Google Drive. The app maker cannot see your invoices, customers or Drive files.',
  ],
  [
    'Your Google account',
    'The app reads only your name and email address, to show which account is connected. It does not share them with anyone.',
  ],
  [
    'Removing your data',
    `Tap Disconnect in Settings to stop saving to Drive. To remove the Drive copy, delete the “${FOLDER_NAME}” folder in Google Drive. To remove access completely, open myaccount.google.com/permissions and remove Invoice Generator. “Delete all data” in Settings removes the data from this device.`,
  ],
]

export default function Privacy({ go }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          className="btn-ghost -ml-2 px-2"
          onClick={() => (history.length > 1 ? history.back() : go('settings'))}
          aria-label="Back"
        >
          <Icon name="back" />
        </button>
        <h1 className="text-xl font-bold text-slate-900">Privacy</h1>
      </div>
      <div className="card space-y-5">
        {SECTIONS.map(([title, text]) => (
          <section key={title}>
            <h2 className="font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
          </section>
        ))}
        <p className="text-xs text-slate-400">Last updated: 8 December 2026</p>
      </div>
    </div>
  )
}
