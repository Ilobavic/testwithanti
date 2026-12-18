import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Activity,
  ArrowRight,
  CalendarClock,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { CardSkeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDate, formatRelativeTime, PRIORITY_META, PROJECT_STATUS_META } from '../utils/format';

export function DashboardPage() {
  const { user, activeWorkspace } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace?.id]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Unable to load dashboard"
        description={error}
        action={<Button onClick={() => window.location.reload()}>Retry</Button>}
      />
    );
  }

  const stats = data?.stats || {};
  const kpis = [
    {
      label: 'Total Projects',
      value: stats.totalProjects ?? 0,
      sub: `${stats.activeProjects ?? 0} active`,
      icon: FolderKanban,
      color: 'text-indigo-600 bg-indigo-50 dark:text-indigo-400 dark:bg-indigo-950/60',
    },
    {
      label: 'Active Projects',
      value: stats.activeProjects ?? 0,
      sub: 'Currently in delivery',
      icon: Sparkles,
      color: 'text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-950/60',
    },
    {
      label: 'Completed Projects',
      value: stats.completedProjects ?? 0,
      sub: 'Shipped milestones',
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/60',
    },
    {
      label: 'Pending Tasks',
      value: stats.pendingTasks ?? 0,
      sub: `${stats.completedTasks ?? 0} done total`,
      icon: Clock,
      color: 'text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/60',
    },
    {
      label: 'Overdue Tasks',
      value: stats.overdueTasks ?? 0,
      sub: stats.overdueTasks > 0 ? 'Needs attention' : 'All on schedule',
      icon: AlertTriangle,
      color:
        stats.overdueTasks > 0
          ? 'text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/60'
          : 'text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-800',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & User Profile Summary */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <Avatar name={user?.name} src={user?.avatarUrl} size="lg" />
          <div>
            <h1 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-slate-100">
              Welcome back, {user?.name?.split(' ')[0]}
            </h1>
            <p className="text-xs text-slate-500 sm:text-sm dark:text-slate-400">
              {user?.jobTitle || 'Workspace Member'} · {activeWorkspace?.name} ({activeWorkspace?.role})
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/projects">
            <Button variant="secondary" size="sm">
              View Projects
            </Button>
          </Link>
          <Link to="/tasks">
            <Button size="sm">
              Open Tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</p>
                </div>
                <div className={`rounded-xl p-2.5 ${kpi.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Weekly Productivity</CardTitle>
              <CardDescription>Tasks created vs completed over the past 7 days</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.weeklyProductivity || []}>
                  <defs>
                    <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="createdGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#completedGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#createdGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Task Completion Pipeline</CardTitle>
              <CardDescription>Distribution of tasks across workflow stages</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.taskCompletionChart || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="status" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Tasks" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Middle Row: Project Progress + Upcoming Deadlines */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Project Progress Overview</CardTitle>
              <CardDescription>Live completion based on project tasks</CardDescription>
            </div>
            <Link to="/projects" className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              All projects
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {data?.projectProgress?.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No active projects yet.</p>
            ) : (
              data.projectProgress.map((p) => {
                const statusMeta = PROJECT_STATUS_META[p.status] || PROJECT_STATUS_META.PLANNING;
                return (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="block rounded-xl border border-slate-100 p-3 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {p.name}
                        </span>
                      </div>
                      <Badge className={statusMeta.badge}>{statusMeta.label}</Badge>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                          style={{ width: `${p.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {p.progress}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {p.completedTasks}/{p.totalTasks} tasks done
                      </span>
                      <span>Due {formatDate(p.endDate)}</span>
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming Deadlines</CardTitle>
              <CardDescription>Tasks due soon or overdue</CardDescription>
            </div>
            <Link to="/calendar" className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Calendar
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data?.upcomingDeadlines?.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No upcoming task deadlines in the next 14 days.
              </p>
            ) : (
              data.upcomingDeadlines.map((t) => {
                const isOverdue = t.dueDate && new Date(t.dueDate) < new Date();
                const prio = PRIORITY_META[t.priority] || PRIORITY_META.MEDIUM;
                return (
                  <Link
                    key={t.id}
                    to={`/tasks?taskId=${t.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {t.title}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <CalendarClock className="h-3.5 w-3.5" />
                        <span className={isOverdue ? 'font-medium text-red-600 dark:text-red-400' : ''}>
                          {isOverdue ? 'Overdue: ' : ''}
                          {formatDate(t.dueDate)}
                        </span>
                        {t.project && <span>· {t.project.name}</span>}
                      </div>
                    </div>
                    <Badge className={prio.badge}>{prio.label}</Badge>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Team Performance + Recent Activities */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Team Performance</CardTitle>
              <CardDescription>Task throughput by workspace member</CardDescription>
            </div>
            <Link to="/team" className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Manage team
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.teamPerformance || []).map((m) => (
              <div
                key={m.userId}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={m.name} src={m.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {m.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {m.completedCount}/{m.assignedCount} completed · {m.inProgressCount} in progress
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {m.completionRate}%
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Real-time workspace audit feed</CardDescription>
            </div>
            <Activity className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent>
            {data?.recentActivities?.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No recorded activity yet.</p>
            ) : (
              <div className="space-y-3">
                {data.recentActivities.map((act) => (
                  <div key={act.id} className="flex items-start gap-3">
                    <Avatar name={act.user?.name} src={act.user?.avatarUrl} size="xs" className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {act.user?.name}
                        </span>{' '}
                        {act.details || act.action}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatRelativeTime(act.createdAt)}
                        {act.project ? ` · ${act.project.name}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
