import { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Trash2,
  Activity,
  FolderPlus,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { formatRelativeTime, ROLE_META, TASK_STATUS_META } from '../utils/format';

export function TeamPage() {
  const { user, hasRole, activeWorkspaceId } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteTitle, setInviteTitle] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');
  const [inviting, setInviting] = useState(false);
  const [tempPwdInfo, setTempPwdInfo] = useState('');

  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const [activityModal, setActivityModal] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);

  const [assignModalMember, setAssignModalMember] = useState(null);
  const [assignProjectId, setAssignProjectId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const isAdmin = hasRole('ADMIN');
  const isOwner = hasRole('OWNER');
  const isManager = hasRole('MANAGER');

  const fetchTeam = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, role: roleFilter });
      const [teamRes, projRes] = await Promise.all([
        api.get(`/team?${qs.toString()}`),
        api.get('/projects?limit=50'),
      ]);
      setMembers(teamRes.members || []);
      setProjects(projRes.projects || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, toast]);

  useEffect(() => {
    fetchTeam();
  }, [fetchTeam, activeWorkspaceId]);

  const handleInvite = async (e) => {
    e.preventDefault();
    setInviting(true);
    setTempPwdInfo('');
    try {
      const res = await api.post('/team/invite', {
        email: inviteEmail.trim(),
        name: inviteName.trim() || undefined,
        jobTitle: inviteTitle.trim() || undefined,
        role: inviteRole,
      });
      toast.success(`Invited ${res.member.user.name} to workspace`);
      if (res.devTempPassword) {
        setTempPwdInfo(
          `New account created for ${res.member.user.email}. Temporary password: ${res.devTempPassword}`
        );
      } else {
        setInviteOpen(false);
      }
      setInviteEmail('');
      setInviteName('');
      setInviteTitle('');
      fetchTeam();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberId, nextRole) => {
    try {
      await api.patch(`/team/${memberId}/role`, { role: nextRole });
      toast.success('Member role updated');
      fetchTeam();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await api.delete(`/team/${removeTarget.id}`);
      toast.success('Member removed from workspace');
      setRemoveTarget(null);
      fetchTeam();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRemoving(false);
    }
  };

  const openActivity = async (member) => {
    setActivityModal({ member, activities: [], tasks: [] });
    setActivityLoading(true);
    try {
      const res = await api.get(`/team/${member.userId}/activity`);
      setActivityModal({ member, activities: res.activities || [], tasks: res.tasks || [] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActivityLoading(false);
    }
  };

  const handleAssignProject = async (e) => {
    e.preventDefault();
    if (!assignModalMember || !assignProjectId) return;
    setAssigning(true);
    try {
      await api.post(`/projects/${assignProjectId}/members`, {
        userId: assignModalMember.userId,
      });
      toast.success(`Assigned ${assignModalMember.user.name} to project`);
      setAssignModalMember(null);
      fetchTeam();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Team</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Manage workspace members, roles, project assignments, and individual workload.
          </p>
        </div>

        {isAdmin && (
          <Button
            onClick={() => {
              setTempPwdInfo('');
              setInviteOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Invite Member
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team members..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All roles</option>
            <option value="OWNER">Owner</option>
            <option value="ADMIN">Admin</option>
            <option value="MANAGER">Manager</option>
            <option value="MEMBER">Member</option>
          </select>
        </CardContent>
      </Card>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No team members match your filter"
          description="Try clearing the search query or invite a new teammate."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Projects</th>
                  <th className="px-4 py-3">Tasks</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => {
                  const roleMeta = ROLE_META[m.role] || ROLE_META.MEMBER;
                  const canEditThisRole =
                    isAdmin && (m.role !== 'OWNER' || isOwner) && m.userId !== user?.id;

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.user?.name} src={m.user?.avatarUrl} size="sm" />
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {m.user?.name}
                              {m.userId === user?.id && (
                                <span className="ml-1.5 text-xs text-slate-400">(You)</span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500">
                              {m.user?.jobTitle || 'Member'} · {m.user?.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {canEditThisRole ? (
                          <select
                            aria-label={`Role for ${m.user?.name}`}
                            value={m.role}
                            onChange={(e) => handleRoleChange(m.id, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
                          >
                            {isOwner && <option value="OWNER">Owner</option>}
                            <option value="ADMIN">Admin</option>
                            <option value="MANAGER">Manager</option>
                            <option value="MEMBER">Member</option>
                          </select>
                        ) : (
                          <Badge className={roleMeta.badge}>{roleMeta.label}</Badge>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {m.projects?.length === 0 ? (
                            <span className="text-xs text-slate-400">None</span>
                          ) : (
                            m.projects.slice(0, 3).map((p) => (
                              <span
                                key={p.id}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: p.color }}
                                />
                                {p.name}
                              </span>
                            ))
                          )}
                          {(m.projects?.length || 0) > 3 && (
                            <span className="text-xs text-slate-400">+{m.projects.length - 3}</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {m.stats.completedTasks}/{m.stats.totalTasks} done
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openActivity(m)}
                            title="View member activity"
                          >
                            <Activity className="h-3.5 w-3.5" />
                            Activity
                          </Button>
                          {isManager && projects.length > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setAssignModalMember(m);
                                setAssignProjectId(projects[0]?.id || '');
                              }}
                              title="Assign to project"
                            >
                              <FolderPlus className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {isAdmin && m.role !== 'OWNER' && m.userId !== user?.id && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                              onClick={() => setRemoveTarget(m)}
                              aria-label={`Remove ${m.user?.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        description="Add an existing user or create a new member account in this workspace."
        size="sm"
      >
        <form onSubmit={handleInvite} className="space-y-4">
          {tempPwdInfo && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              {tempPwdInfo}
            </div>
          )}

          <Input
            label="Email address"
            type="email"
            placeholder="teammate@company.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required
          />
          <Input
            label="Full name (for new accounts)"
            placeholder="Taylor Reed"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
          />
          <Input
            label="Job title (optional)"
            placeholder="Product Engineer"
            value={inviteTitle}
            onChange={(e) => setInviteTitle(e.target.value)}
          />
          <Select label="Workspace role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
            <option value="MEMBER">Member</option>
            <option value="MANAGER">Manager</option>
            <option value="ADMIN">Admin</option>
          </Select>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Close
            </Button>
            <Button type="submit" loading={inviting}>
              Send Invite
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign to Project Modal */}
      <Modal
        open={Boolean(assignModalMember)}
        onClose={() => setAssignModalMember(null)}
        title={`Assign ${assignModalMember?.user?.name || ''} to Project`}
        size="sm"
      >
        <form onSubmit={handleAssignProject} className="space-y-4">
          <Select
            label="Select project"
            value={assignProjectId}
            onChange={(e) => setAssignProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAssignModalMember(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={assigning}>
              Assign Member
            </Button>
          </div>
        </form>
      </Modal>

      {/* Individual Member Activity Modal */}
      <Modal
        open={Boolean(activityModal)}
        onClose={() => setActivityModal(null)}
        title={`${activityModal?.member?.user?.name || 'Member'} — Activity & Tasks`}
        size="lg"
      >
        {activityLoading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading member activity...</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Assigned Tasks ({activityModal?.tasks?.length || 0})
              </h4>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {activityModal?.tasks?.length === 0 ? (
                  <p className="text-xs text-slate-400">No assigned tasks.</p>
                ) : (
                  activityModal?.tasks?.map((t) => {
                    const meta = TASK_STATUS_META[t.status] || TASK_STATUS_META.TODO;
                    return (
                      <div
                        key={t.id}
                        className="rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{t.title}</span>
                          <Badge className={meta.badge}>{meta.label}</Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{t.project?.name}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recent Actions ({activityModal?.activities?.length || 0})
              </h4>
              <div className="max-h-72 space-y-2.5 overflow-y-auto">
                {activityModal?.activities?.length === 0 ? (
                  <p className="text-xs text-slate-400">No recent activity logged.</p>
                ) : (
                  activityModal?.activities?.map((a) => (
                    <div key={a.id} className="border-l-2 border-indigo-200 pl-3 text-xs dark:border-indigo-900">
                      <p className="text-slate-700 dark:text-slate-200">{a.details || a.action}</p>
                      <p className="text-[11px] text-slate-400">{formatRelativeTime(a.createdAt)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        loading={removing}
        title="Remove member"
        description={`Remove ${removeTarget?.user?.name} from this workspace?`}
        confirmLabel="Remove member"
      />
    </div>
  );
}
