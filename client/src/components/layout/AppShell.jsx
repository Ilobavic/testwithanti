import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Users,
  MessageSquare,
  Bell,
  Calendar,
  FileText,
  BarChart3,
  Settings,
  Search,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronsUpDown,
  Plus,
  Keyboard,
  HelpCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useWebSocket } from '../../context/WebSocketContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Dropdown } from '../ui/Dropdown';
import { CommandPalette } from './CommandPalette';
import { OnboardingModal } from './OnboardingModal';
import { ShortcutsModal } from './ShortcutsModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/messages', label: 'Messages', icon: MessageSquare, badgeKey: 'messages' },
  { to: '/notifications', label: 'Notifications', icon: Bell, badgeKey: 'notifications' },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/files', label: 'Files', icon: FileText },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const {
    user,
    workspaces,
    setWorkspaces,
    activeWorkspace,
    activeWorkspaceId,
    selectWorkspace,
    logout,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const ws = useWebSocket();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const gPrefixRef = useRef(false);
  const gTimerRef = useRef(null);

  useEffect(() => {
    if (user && user.onboardingDone === false) {
      setOnboardingOpen(true);
    }
  }, [user]);

  const fetchBadges = async () => {
    if (!activeWorkspaceId) return;
    try {
      const [notifRes, convRes] = await Promise.all([
        api.get('/notifications?filter=unread'),
        api.get('/messages/conversations'),
      ]);
      setUnreadNotifications(notifRes.unreadCount || 0);
      const totalUnreadMsgs = (convRes.conversations || []).reduce(
        (sum, c) => sum + (c.unreadCount || 0),
        0
      );
      setUnreadMessages(totalUnreadMsgs);
    } catch {
      // ignore badge poll errors
    }
  };

  useEffect(() => {
    fetchBadges();
  }, [activeWorkspaceId, location.pathname]);

  useEffect(() => {
    if (!ws?.subscribe) return;
    return ws.subscribe((event) => {
      if (event.type === 'NOTIFICATION_NEW') {
        setUnreadNotifications((c) => c + 1);
      } else if (event.type === 'MESSAGE_NEW') {
        if (event.payload?.message?.senderId !== user?.id) {
          setUnreadMessages((c) => c + 1);
        }
      }
    });
  }, [ws, user?.id]);

  // Global keyboard shortcuts (Ctrl/Cmd + K, G+D/P/T/M/C, ?)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const target = e.target;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }

      if (isInput) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'g') {
        gPrefixRef.current = true;
        clearTimeout(gTimerRef.current);
        gTimerRef.current = setTimeout(() => {
          gPrefixRef.current = false;
        }, 900);
        return;
      }

      if (gPrefixRef.current) {
        gPrefixRef.current = false;
        clearTimeout(gTimerRef.current);
        const routeMap = {
          d: '/dashboard',
          p: '/projects',
          t: '/tasks',
          m: '/messages',
          c: '/calendar',
        };
        if (routeMap[key]) {
          e.preventDefault();
          navigate(routeMap[key]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    try {
      const { workspace } = await api.post('/workspaces', {
        name: newWsName.trim(),
        description: newWsDesc.trim() || undefined,
      });
      setWorkspaces((prev) => [...prev, workspace]);
      selectWorkspace(workspace.id);
      setWorkspaceModalOpen(false);
      setNewWsName('');
      setNewWsDesc('');
      toast.success(`Switched to "${workspace.name}"`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingWs(false);
    }
  };

  const toggleDark = () => {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const next = isCurrentlyDark ? 'light' : 'dark';
    setTheme(next);
    api.patch('/settings/preferences', { themePreference: next }).catch(() => {});
  };

  const workspaceMenuItems = [
    ...workspaces.map((w) => ({
      label: `${w.name}${w.id === activeWorkspaceId ? ' (Active)' : ''}`,
      onClick: () => {
        selectWorkspace(w.id);
        toast.info(`Switched workspace to ${w.name}`);
      },
    })),
    { divider: true },
    {
      label: 'Create new workspace',
      icon: Plus,
      onClick: () => setWorkspaceModalOpen(true),
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-4">
        {/* Brand */}
        <div className="flex items-center justify-between px-3 pt-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-subtle">
              N
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              NEXUS
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Workspace Switcher */}
        <div className="px-2">
          <Dropdown
            align="left"
            items={workspaceMenuItems}
            trigger={
              <button
                type="button"
                aria-label="Switch workspace"
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:bg-slate-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {activeWorkspace?.name || 'Workspace'}
                  </p>
                  <p className="text-[11px] capitalize text-slate-500 dark:text-slate-400">
                    {activeWorkspace?.role?.toLowerCase() || 'member'}
                  </p>
                </div>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            }
          />
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="space-y-0.5 px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const badgeCount =
              item.badgeKey === 'notifications'
                ? unreadNotifications
                : item.badgeKey === 'messages'
                ? unreadMessages
                : 0;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {badgeCount > 0 && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Shortcuts & User Card */}
      <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="flex flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Shortcuts</span>
          </button>
          <button
            type="button"
            onClick={() => setOnboardingOpen(true)}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Show product tour"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-2 dark:bg-slate-900/60">
          <Avatar name={user?.name} src={user?.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {user?.name}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {user?.jobTitle || user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white py-4 lg:block dark:border-slate-800 dark:bg-slate-900/95">
        <div className="sticky top-4 h-[calc(100vh-2rem)]">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 border-r border-slate-200 bg-white py-4 dark:border-slate-800 dark:bg-slate-900">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 sm:w-64 md:w-80 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:border-slate-700"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1 truncate text-left">Search NEXUS...</span>
              <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:inline dark:border-slate-700 dark:bg-slate-900">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              title={ws?.connected ? 'Real-time sync active' : 'Reconnecting'}
              className={`hidden items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-medium sm:inline-flex ${
                ws?.connected
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ws?.connected ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {ws?.connected ? 'Live' : 'Offline'}
            </span>

            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle theme"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="View notifications"
              className="relative rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-600" />
              )}
            </button>

            <Dropdown
              align="right"
              items={[
                { label: user?.name || 'Profile', disabled: true },
                { divider: true },
                { label: 'Profile & Settings', icon: Settings, onClick: () => navigate('/settings') },
                {
                  label: 'Sign out',
                  icon: LogOut,
                  danger: true,
                  onClick: () => {
                    logout();
                    navigate('/login');
                  },
                },
              ]}
              trigger={
                <button
                  type="button"
                  aria-label="User menu"
                  className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Avatar name={user?.name} src={user?.avatarUrl} size="sm" />
                </button>
              }
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <Outlet key={activeWorkspaceId} />
        </main>
      </div>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />

      <Modal
        open={workspaceModalOpen}
        onClose={() => setWorkspaceModalOpen(false)}
        title="Create Workspace"
        description="Create an isolated workspace for a separate team, client, or initiative."
        size="sm"
      >
        <form onSubmit={handleCreateWorkspace} className="space-y-4">
          <Input
            label="Workspace name"
            placeholder="e.g. Design Ops"
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            required
          />
          <Textarea
            label="Description (optional)"
            placeholder="What does this workspace manage?"
            value={newWsDesc}
            onChange={(e) => setNewWsDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setWorkspaceModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingWs}>
              Create Workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
