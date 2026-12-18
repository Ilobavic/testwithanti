import { Modal } from '../ui/Modal';

const SHORTCUTS = [
  { keys: ['Ctrl / Cmd', 'K'], label: 'Open global command palette' },
  { keys: ['G', 'D'], label: 'Go to Dashboard' },
  { keys: ['G', 'P'], label: 'Go to Projects' },
  { keys: ['G', 'T'], label: 'Go to Tasks' },
  { keys: ['G', 'M'], label: 'Go to Messages' },
  { keys: ['G', 'C'], label: 'Go to Calendar' },
  { keys: ['?'], label: 'Toggle keyboard shortcuts' },
];

export function ShortcutsModal({ open, onClose }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard Shortcuts"
      description="Navigate NEXUS rapidly without lifting your hands from the keyboard."
      size="sm"
    >
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {SHORTCUTS.map((s) => (
          <div key={s.label} className="flex items-center justify-between py-2.5 text-sm">
            <span className="text-slate-600 dark:text-slate-300">{s.label}</span>
            <div className="flex items-center gap-1">
              {s.keys.map((k) => (
                <kbd
                  key={k}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
