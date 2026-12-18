import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  MoreVertical,
  Archive,
  ArchiveRestore,
  Pencil,
  Trash2,
  FolderKanban,
  Calendar,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { Dropdown } from '../components/ui/Dropdown';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { CardSkeleton, TableSkeleton } from '../components/ui/Skeleton';
import { Pagination } from '../components/ui/Pagination';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { formatDate, PRIORITY_META, PROJECT_STATUS_META } from '../utils/format';

export function ProjectsPage() {
  const { hasRole, activeWorkspaceId } = useAuth();
  const { toast } = useToast();

  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('grid');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [priority, setPriority] = useState('ALL');
  const [archived, setArchived] = useState('false');
  const [sortBy, setSortBy] = useState('updatedAt');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = hasRole('MANAGER');
  const canDelete = hasRole('ADMIN');

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        status,
        priority,
        archived,
        sortBy,
        sortOrder: sortBy === 'name' ? 'asc' : 'desc',
        page: String(page),
        limit: '9',
      });
      const data = await api.get(`/projects?${qs.toString()}`);
      setProjects(data.projects || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, status, priority, archived, sortBy, page, toast]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects, activeWorkspaceId]);

  useEffect(() => {
    api
      .get('/team')
      .then((res) => setMembers(res.members || []))
      .catch(() => {});
  }, [activeWorkspaceId]);

  const handleToggleArchive = async (project) => {
    try {
      await api.patch(`/projects/${project.id}`, { archived: !project.archived });
      toast.success(project.archived ? 'Project restored' : 'Project archived');
      fetchProjects();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/projects/${deleteTarget.id}`);
      toast.success('Project deleted');
      setDeleteTarget(null);
      fetchProjects();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Projects</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Plan initiatives, track delivery milestones, and manage project teams.
          </p>
        </div>

        {canManage && (
          <Button
            onClick={() => {
              setEditingProject(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      {/* Filters Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search projects..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">All statuses</option>
              <option value="PLANNING">Planning</option>
              <option value="ACTIVE">Active</option>
              <option value="ON_HOLD">On hold</option>
              <option value="COMPLETED">Completed</option>
            </select>

            <select
              aria-label="Filter by priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">All priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>

            <select
              aria-label="Sort projects"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="updatedAt">Recently updated</option>
              <option value="createdAt">Newest first</option>
              <option value="name">Name (A-Z)</option>
              <option value="endDate">Due date</option>
              <option value="priority">Priority</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setArchived((a) => (a === 'false' ? 'true' : 'false'));
                setPage(1);
              }}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                archived === 'true'
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {archived === 'true' ? 'Viewing Archived' : 'Show Archived'}
            </button>
          </div>

          <div className="flex items-center gap-1 self-end rounded-lg border border-slate-200 p-0.5 lg:self-auto dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded-md p-1.5 ${
                viewMode === 'grid'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`rounded-md p-1.5 ${
                viewMode === 'list'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Projects Content */}
      {loading ? (
        viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : (
          <TableSkeleton rows={6} />
        )
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={archived === 'true' ? 'No archived projects' : 'No projects found'}
          description={
            search || status !== 'ALL' || priority !== 'ALL'
              ? 'Try adjusting your filters or search query.'
              : 'Create your first project to organize tasks and collaborate with your team.'
          }
          action={
            canManage && archived === 'false' ? (
              <Button
                onClick={() => {
                  setEditingProject(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Create Project
              </Button>
            ) : null
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const st = PROJECT_STATUS_META[p.status] || PROJECT_STATUS_META.PLANNING;
            const pr = PRIORITY_META[p.priority] || PRIORITY_META.MEDIUM;

            return (
              <Card key={p.id} className="group flex flex-col justify-between transition-shadow hover:shadow-elevated">
                <CardContent className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/projects/${p.id}`} className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <h3 className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                        {p.name}
                      </h3>
                    </Link>

                    {canManage && (
                      <Dropdown
                        items={[
                          {
                            label: 'Edit project',
                            icon: Pencil,
                            onClick: () => {
                              setEditingProject(p);
                              setModalOpen(true);
                            },
                          },
                          {
                            label: p.archived ? 'Restore project' : 'Archive project',
                            icon: p.archived ? ArchiveRestore : Archive,
                            onClick: () => handleToggleArchive(p),
                          },
                          {
                            label: 'Delete project',
                            icon: Trash2,
                            danger: true,
                            hidden: !canDelete,
                            onClick: () => setDeleteTarget(p),
                          },
                        ]}
                        trigger={
                          <button
                            type="button"
                            aria-label="Project actions"
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        }
                      />
                    )}
                  </div>

                  <p className="line-clamp-2 min-h-[36px] text-xs text-slate-500 dark:text-slate-400">
                    {p.description || 'No description provided.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={st.badge}>{st.label}</Badge>
                    <Badge className={pr.badge}>{pr.label}</Badge>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        {p.completedTasks}/{p.totalTasks} tasks
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {p.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${p.progress}%`, backgroundColor: p.color }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex -space-x-1.5">
                      {(p.members || []).slice(0, 4).map((m) => (
                        <Avatar
                          key={m.userId}
                          name={m.user?.name}
                          src={m.user?.avatarUrl}
                          size="xs"
                          className="ring-2 ring-white dark:ring-slate-900"
                        />
                      ))}
                      {(p.members?.length || 0) > 4 && (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-medium text-slate-600 ring-2 ring-white dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-900">
                          +{p.members.length - 4}
                        </span>
                      )}
                    </div>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500">
                      <Calendar className="h-3 w-3" />
                      {formatDate(p.endDate)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {projects.map((p) => {
                  const st = PROJECT_STATUS_META[p.status] || PROJECT_STATUS_META.PLANNING;
                  const pr = PRIORITY_META[p.priority] || PRIORITY_META.MEDIUM;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <Link
                          to={`/projects/${p.id}`}
                          className="flex items-center gap-2.5 font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <span>{p.name}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={st.badge}>{st.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={pr.badge}>{pr.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={p.owner?.name} src={p.owner?.avatarUrl} size="xs" />
                          <span className="text-xs text-slate-700 dark:text-slate-300">
                            {p.owner?.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-indigo-600"
                              style={{ width: `${p.progress}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium">{p.progress}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDate(p.endDate)}</td>
                      <td className="px-4 py-3 text-right">
                        {canManage && (
                          <Dropdown
                            items={[
                              {
                                label: 'Edit project',
                                icon: Pencil,
                                onClick: () => {
                                  setEditingProject(p);
                                  setModalOpen(true);
                                },
                              },
                              {
                                label: p.archived ? 'Restore project' : 'Archive project',
                                icon: p.archived ? ArchiveRestore : Archive,
                                onClick: () => handleToggleArchive(p),
                              },
                              {
                                label: 'Delete project',
                                icon: Trash2,
                                danger: true,
                                hidden: !canDelete,
                                onClick: () => setDeleteTarget(p),
                              },
                            ]}
                            trigger={
                              <button
                                type="button"
                                aria-label="Row actions"
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            }
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        onPageChange={(nextPage) => setPage(nextPage)}
      />

      <ProjectFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        project={editingProject}
        members={members}
        onSaved={() => fetchProjects()}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete project"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? All tasks inside this project will also be permanently deleted.`}
        confirmLabel="Delete project"
      />
    </div>
  );
}
