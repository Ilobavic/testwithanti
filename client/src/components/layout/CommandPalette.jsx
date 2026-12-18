import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  FolderKanban,
  CheckSquare,
  Users,
  FileText,
  Calendar,
  LayoutDashboard,
  MessageSquare,
  BarChart3,
  Settings,
  Bell,
} from 'lucide-react';
import { api } from '../../services/api';

const QUICK_NAV = [
  { label: 'Go to Dashboard', path: '/dashboard', icon: LayoutDashboard, shortcut: 'G D' },
  { label: 'Go to Projects', path: '/projects', icon: FolderKanban, shortcut: 'G P' },
  { label: 'Go to Tasks', path: '/tasks', icon: CheckSquare, shortcut: 'G T' },
  { label: 'Go to Team', path: '/team', icon: Users },
  { label: 'Go to Messages', path: '/messages', icon: MessageSquare, shortcut: 'G M' },
  { label: 'Go to Notifications', path: '/notifications', icon: Bell },
  { label: 'Go to Calendar', path: '/calendar', icon: Calendar },
  { label: 'Go to Files', path: '/files', icon: FileText },
  { label: 'Go to Analytics', path: '/analytics', icon: BarChart3 },
  { label: 'Go to Settings', path: '/settings', icon: Settings },
];

export function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ projects: [], tasks: [], members: [], files: [], events: [] });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults({ projects: [], tasks: [], members: [], files: [], events: [] });
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults({ projects: [], tasks: [], members: [], files: [], events: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api.get(`/search?q=${encodeURIComponent(query.trim())}`);
        setResults(data);
      } catch {
        // ignore search errors
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const go = (path) => {
    onClose();
    navigate(path);
  };

  const filteredNav = query.trim()
    ? QUICK_NAV.filter((n) => n.label.toLowerCase().includes(query.toLowerCase()))
    : QUICK_NAV;

  const hasSearchResults =
    results.projects.length > 0 ||
    results.tasks.length > 0 ||
    results.members.length > 0 ||
    results.files.length > 0 ||
    results.events.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated animate-scale-in dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects, tasks, people, files, or jump to a page..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 dark:border-slate-700">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {loading && (
            <p className="px-3 py-2 text-xs text-slate-400">Searching workspace...</p>
          )}

          {results.projects.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Projects
              </p>
              {results.projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => go(`/projects/${p.id}`)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                  <span className="flex-1 truncate font-medium">{p.name}</span>
                  <span className="text-xs text-slate-400">{p.status}</span>
                </button>
              ))}
            </div>
          )}

          {results.tasks.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Tasks
              </p>
              {results.tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => go(`/tasks?taskId=${t.id}`)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <CheckSquare className="h-4 w-4 text-indigo-500" />
                  <span className="flex-1 truncate">{t.title}</span>
                  <span className="text-xs text-slate-400">{t.project?.name}</span>
                </button>
              ))}
            </div>
          )}

          {results.members.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Team
              </p>
              {results.members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => go('/team')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Users className="h-4 w-4 text-slate-400" />
                  <span className="flex-1 truncate font-medium">{m.name}</span>
                  <span className="text-xs text-slate-400">{m.email}</span>
                </button>
              ))}
            </div>
          )}

          {results.files.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Files
              </p>
              {results.files.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => go('/files')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FileText className="h-4 w-4 text-slate-400" />
                  <span className="flex-1 truncate">{f.originalName}</span>
                </button>
              ))}
            </div>
          )}

          {filteredNav.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Navigation
              </p>
              {filteredNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => go(item.path)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Icon className="h-4 w-4 text-slate-400" />
                    <span className="flex-1">{item.label}</span>
                    {item.shortcut && (
                      <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400 dark:border-slate-700">
                        {item.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {query.trim() && !loading && !hasSearchResults && filteredNav.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">No matches found for &ldquo;{query}&rdquo;</p>
          )}
        </div>
      </div>
    </div>
  );
}
