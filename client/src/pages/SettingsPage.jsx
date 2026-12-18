import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sun, Moon, Monitor, Trash2, Upload } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'security', label: 'Password' },
  { id: 'preferences', label: 'Appearance & Notifications' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'account', label: 'Account' },
];

export function SettingsPage() {
  const {
    user,
    setUser,
    activeWorkspace,
    workspaces,
    setWorkspaces,
    selectWorkspace,
    hasRole,
    logout,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState('profile');

  // Profile state
  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Notification prefs state
  const [notifPrefs, setNotifPrefs] = useState({
    taskAssigned: true,
    deadline: true,
    projectUpdate: true,
    messages: true,
    taskCompleted: true,
    invitations: true,
  });

  // Workspace state
  const [wsName, setWsName] = useState(activeWorkspace?.name || '');
  const [wsDesc, setWsDesc] = useState(activeWorkspace?.description || '');
  const [savingWs, setSavingWs] = useState(false);

  // Account deletion state
  const [deletePwd, setDeletePwd] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setJobTitle(user.jobTitle || '');
      setBio(user.bio || '');
      setAvatarUrl(user.avatarUrl || '');
      try {
        const parsed = JSON.parse(user.notificationPrefs || '{}');
        setNotifPrefs((prev) => ({ ...prev, ...parsed }));
      } catch {
        // ignore parse error
      }
    }
  }, [user]);

  useEffect(() => {
    if (activeWorkspace) {
      setWsName(activeWorkspace.name || '');
      setWsDesc(activeWorkspace.description || '');
    }
  }, [activeWorkspace]);

  const handleAvatarFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250 * 1024) {
      toast.error('Profile image must be under 250 KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.patch('/settings/profile', {
        name: name.trim(),
        jobTitle: jobTitle.trim() || null,
        bio: bio.trim() || null,
        avatarUrl: avatarUrl || null,
      });
      setUser(res.user);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    setSavingPassword(true);
    try {
      await api.patch('/settings/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleThemeSelect = async (nextTheme) => {
    setTheme(nextTheme);
    try {
      const res = await api.patch('/settings/preferences', { themePreference: nextTheme });
      setUser(res.user);
      toast.success(`Theme set to ${nextTheme}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleNotifPref = async (key) => {
    const nextPrefs = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(nextPrefs);
    try {
      const res = await api.patch('/settings/preferences', { notificationPrefs: nextPrefs });
      setUser(res.user);
      toast.success('Notification preferences saved');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveWorkspace = async (e) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    setSavingWs(true);
    try {
      const res = await api.patch(`/workspaces/${activeWorkspace.id}`, {
        name: wsName.trim(),
        description: wsDesc.trim() || null,
      });
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === activeWorkspace.id ? res.workspace : w))
      );
      toast.success('Workspace settings updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingWs(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeWorkspace) return;
    try {
      await api.delete(`/workspaces/${activeWorkspace.id}`);
      const remaining = workspaces.filter((w) => w.id !== activeWorkspace.id);
      setWorkspaces(remaining);
      selectWorkspace(remaining[0]?.id || null);
      toast.success('Workspace deleted');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await api.delete('/settings/account', {
        body: { password: deletePwd },
      });
      toast.success('Account deleted');
      logout();
      navigate('/login');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeletingAccount(false);
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Settings</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Manage your profile, security, appearance, notification rules, and workspace.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === t.id
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <div>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Update how teammates see you across NEXUS.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar name={name || user?.name} src={avatarUrl} size="xl" />
                <div className="space-y-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload avatar</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleAvatarFile}
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl('')}
                      className="ml-2 text-xs text-slate-400 hover:text-red-500"
                    >
                      Remove
                    </button>
                  )}
                  <p className="text-[11px] text-slate-400">PNG, JPG, or WebP up to 250 KB.</p>
                </div>
              </div>

              <Input
                label="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input label="Email address" value={user?.email || ''} disabled />
              <Input
                label="Job title"
                placeholder="e.g. Staff Product Designer"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
              />
              <Textarea
                label="Bio"
                placeholder="A short note about your role..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
              <Button type="submit" loading={savingProfile}>
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'security' && (
        <Card className="max-w-xl">
          <CardHeader>
            <div>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>Use a strong password of at least 8 characters.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSavePassword} className="space-y-4">
              <Input
                label="Current password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <Input
                label="New password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Input
                label="Confirm new password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <Button type="submit" loading={savingPassword}>
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === 'preferences' && (
        <div className="grid max-w-3xl gap-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Appearance</CardTitle>
                <CardDescription>Choose light, dark, or system-matched theme.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {[
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleThemeSelect(opt.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-sm font-medium transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-300'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Notification Preferences</CardTitle>
                <CardDescription>Control which workspace events generate notifications.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
              {[
                { key: 'taskAssigned', label: 'Task assignments', desc: 'When a teammate assigns a task to you' },
                { key: 'deadline', label: 'Approaching deadlines', desc: 'Tasks due within the next 48 hours' },
                { key: 'projectUpdate', label: 'Project updates', desc: 'Status or team changes on your projects' },
                { key: 'messages', label: 'Direct & group messages', desc: 'New messages in workspace conversations' },
                { key: 'taskCompleted', label: 'Task completions', desc: 'When tasks you created are marked Done' },
                { key: 'invitations', label: 'Workspace invitations', desc: 'When you are added to a new workspace' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    aria-label={item.label}
                    checked={Boolean(notifPrefs[item.key])}
                    onChange={() => handleToggleNotifPref(item.key)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'workspace' && (
        <Card className="max-w-xl">
          <CardHeader>
            <div>
              <CardTitle>Workspace Settings</CardTitle>
              <CardDescription>
                Active workspace: {activeWorkspace?.name} ({activeWorkspace?.role})
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleSaveWorkspace} className="space-y-4">
              <Input
                label="Workspace name"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                disabled={!hasRole('ADMIN')}
                required
              />
              <Textarea
                label="Description"
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                disabled={!hasRole('ADMIN')}
              />
              {hasRole('ADMIN') ? (
                <Button type="submit" loading={savingWs}>
                  Save Workspace Settings
                </Button>
              ) : (
                <p className="text-xs text-slate-400">
                  Only Workspace Admins or Owners can modify workspace settings.
                </p>
              )}
            </form>

            {hasRole('OWNER') && workspaces.length > 1 && (
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="text-xs font-semibold text-red-600">Danger Zone</p>
                <p className="mt-1 text-xs text-slate-500">
                  Deleting this workspace permanently removes all projects, tasks, and files in it.
                </p>
                <Button
                  variant="danger"
                  size="sm"
                  className="mt-3"
                  onClick={handleDeleteWorkspace}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Workspace
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'account' && (
        <Card className="max-w-xl border-red-200 dark:border-red-900/50">
          <CardHeader>
            <div>
              <CardTitle className="text-red-600 dark:text-red-400">Delete Account</CardTitle>
              <CardDescription>
                Permanently remove your user profile and personal access.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Confirm your password"
              type="password"
              placeholder="Enter current password"
              value={deletePwd}
              onChange={(e) => setDeletePwd(e.target.value)}
            />
            <Button
              variant="danger"
              disabled={!deletePwd}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Delete My Account
            </Button>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteAccount}
        loading={deletingAccount}
        title="Permanently delete account?"
        description="This action cannot be undone. All your personal data will be removed."
        confirmLabel="Yes, delete account"
      />
    </div>
  );
}
