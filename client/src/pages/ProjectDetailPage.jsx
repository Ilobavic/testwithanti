import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  FileText,
  Pencil,
  Plus,
  Users,
  Activity,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { CardSkeleton } from '../components/ui/Skeleton';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import {
  formatBytes,
  formatDate,
  formatRelativeTime,
  PRIORITY_META,
  PROJECT_STATUS_META,
  TASK_STATUS_META,
} from '../utils/format';

export function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const { toast } = useToast();

  const [project, setProject] = useState(null);
  const [workspaceMembers, setWorkspaceMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);

  const canManage = hasRole('MANAGER');

  const fetchProject = useCallback(async () => {
    setLoading(true);
    try {
      const [projRes, teamRes] = await Promise.all([
        api.get(`/projects/${id}`),
        api.get('/team'),
      ]);
      setProject(projRes.project);
      setWorkspaceMembers(teamRes.members || []);
    } catch (err) {
      toast.error(err.message);
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    fetchProject();
  }, [fetchProject]);

  if (loading || !project) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const st = PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.PLANNING;
  const pr = PRIORITY_META[project.priority] || PRIORITY_META.MEDIUM;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <Breadcrumbs
            items={[
              { label: 'Projects', to: '/projects' },
              { label: project.name },
            ]}
          />
          <div className="flex items-center gap-3">
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {project.name}
            </h1>
            <Badge className={st.badge}>{st.label}</Badge>
            <Badge className={pr.badge}>{pr.label}</Badge>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate('/projects')}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          {canManage && (
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" />
              Edit Project
            </Button>
          )}
          <Button size="sm" onClick={() => navigate(`/tasks?projectId=${project.id}`)}>
            <Plus className="h-4 w-4" />
            Manage Tasks
          </Button>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Completion</p>
            <p className="mt-1 text-2xl font-semibold">{project.progress}%</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full"
                style={{ width: `${project.progress}%`, backgroundColor: project.color }}
              />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Tasks</p>
            <p className="mt-1 text-2xl font-semibold">
              {project.completedTasks}/{project.totalTasks}
            </p>
            <p className="mt-1 text-xs text-slate-400">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Timeline</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
              <Calendar className="h-4 w-4 text-slate-400" />
              {formatDate(project.startDate)} → {formatDate(project.endDate)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Project Owner</p>
            <div className="mt-2 flex items-center gap-2">
              <Avatar name={project.owner?.name} src={project.owner?.avatarUrl} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{project.owner?.name}</p>
                <p className="truncate text-xs text-slate-400">{project.owner?.jobTitle}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Description & Members */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>About this project</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {project.description || 'No project description added yet.'}
            </p>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Project Tasks ({project.tasks?.length || 0})
                </h4>
                <Link
                  to={`/tasks?projectId=${project.id}`}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400"
                >
                  Open in Kanban / Table
                </Link>
              </div>
              {project.tasks?.length === 0 ? (
                <p className="rounded-xl border border-dashed p-4 text-center text-xs text-slate-400">
                  No tasks created for this project yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {project.tasks.map((t) => {
                    const tMeta = TASK_STATUS_META[t.status] || TASK_STATUS_META.TODO;
                    return (
                      <Link
                        key={t.id}
                        to={`/tasks?taskId=${t.id}`}
                        className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${tMeta.dot}`} />
                          <span className="truncate font-medium">{t.title}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {t.assignee && (
                            <Avatar name={t.assignee.name} src={t.assignee.avatarUrl} size="xs" />
                          )}
                          <Badge className={tMeta.badge}>{tMeta.label}</Badge>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-400" />
                Team ({project.members?.length || 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(project.members || []).map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={m.user?.name} src={m.user?.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{m.user?.name}</p>
                      <p className="truncate text-[11px] text-slate-400">
                        {m.user?.jobTitle || m.user?.email}
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {m.role}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-400" />
                Files ({project.uploadedFiles?.length || 0})
              </CardTitle>
              <Link to="/files" className="text-xs text-indigo-600 dark:text-indigo-400">
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {project.uploadedFiles?.length === 0 ? (
                <p className="text-xs text-slate-400">No files attached to this project.</p>
              ) : (
                project.uploadedFiles.map((f) => (
                  <div key={f.id} className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium">{f.originalName}</span>
                    <span className="text-slate-400">{formatBytes(f.size)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-400" />
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {project.activityLogs?.length === 0 ? (
                <p className="text-xs text-slate-400">No activity recorded yet.</p>
              ) : (
                project.activityLogs.slice(0, 6).map((a) => (
                  <div key={a.id} className="text-xs">
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-medium">{a.user?.name}</span> {a.details}
                    </p>
                    <p className="text-[11px] text-slate-400">{formatRelativeTime(a.createdAt)}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ProjectFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        project={project}
        members={workspaceMembers}
        onSaved={() => fetchProject()}
      />
    </div>
  );
}
