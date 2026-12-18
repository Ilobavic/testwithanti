import { useCallback, useEffect, useState } from 'react';
import { Download, AlertTriangle, TrendingUp, CheckCircle2, Users } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api, getStoredToken, getStoredWorkspaceId } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { CardSkeleton } from '../components/ui/Skeleton';
import { formatDate } from '../utils/format';

export function AnalyticsPage() {
  const { activeWorkspaceId } = useAuth();
  const { toast } = useToast();

  const [data, setData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const [period, setPeriod] = useState('weekly');
  const [projectId, setProjectId] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        period,
        projectId,
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
      const [analyticsRes, projRes] = await Promise.all([
        api.get(`/analytics?${qs.toString()}`),
        api.get('/projects?limit=50'),
      ]);
      setData(analyticsRes);
      setProjects(projRes.projects || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [period, projectId, startDate, endDate, toast]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics, activeWorkspaceId]);

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams({
        period,
        projectId,
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
      const res = await fetch(`/api/analytics/export?${qs.toString()}`, {
        headers: {
          Authorization: `Bearer ${getStoredToken()}`,
          'X-Workspace-Id': getStoredWorkspaceId(),
        },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nexus-analytics-report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Analytics report exported as CSV');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const summary = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Analytics & Reports
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track project health, team velocity, overdue tasks, and export workspace reports.
          </p>
        </div>

        <Button onClick={handleExportCsv}>
          <Download className="h-4 w-4" />
          Export CSV Report
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 dark:border-slate-700">
            {['weekly', 'monthly'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3 py-1 text-xs font-medium capitalize ${
                  period === p
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter analytics by project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">From</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <span className="text-slate-500">To</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">Project Completion Rate</p>
                  <p className="mt-2 text-2xl font-semibold">
                    {summary.overallProjectCompletionRate ?? 0}%
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {summary.completedProjects}/{summary.totalProjects} projects done
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">Task Completion Rate</p>
                  <p className="mt-2 text-2xl font-semibold">{summary.taskCompletionRate ?? 0}%</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {summary.completedTasks}/{summary.totalTasks} tasks done
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">Team Productivity Avg</p>
                  <p className="mt-2 text-2xl font-semibold">{summary.teamProductivityAvg ?? 0}%</p>
                  <p className="mt-1 text-xs text-slate-400">Average member completion</p>
                </div>
                <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <Users className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">Overdue Tasks</p>
                  <p className="mt-2 text-2xl font-semibold">{summary.overdueCount ?? 0}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {summary.overdueRate ?? 0}% of total workload
                  </p>
                </div>
                <div className="rounded-xl bg-red-50 p-2.5 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                  <AlertTriangle className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Activity & Throughput ({period})</CardTitle>
                  <CardDescription>Tasks created, completed, and workspace actions</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data?.activitySeries || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <Tooltip />
                      <Line type="monotone" dataKey="completed" name="Completed" stroke="#10b981" strokeWidth={2} />
                      <Line type="monotone" dataKey="created" name="Created" stroke="#6366f1" strokeWidth={2} />
                      <Line type="monotone" dataKey="activities" name="Activity Logs" stroke="#3b82f6" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Project Performance</CardTitle>
                  <CardDescription>Completion percentage by project</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.projectPerformance || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <Tooltip />
                      <Bar dataKey="completionRate" name="Completion %" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Individual Member Performance</CardTitle>
              </CardHeader>
              <CardContent className="p-0 pt-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-y border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                      <tr>
                        <th className="px-4 py-2.5">Member</th>
                        <th className="px-4 py-2.5">Assigned</th>
                        <th className="px-4 py-2.5">Completed</th>
                        <th className="px-4 py-2.5">Overdue</th>
                        <th className="px-4 py-2.5 text-right">Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(data?.memberPerformance || []).map((m) => (
                        <tr key={m.userId}>
                          <td className="px-4 py-2.5 font-medium">{m.name}</td>
                          <td className="px-4 py-2.5">{m.assignedTasks}</td>
                          <td className="px-4 py-2.5 text-emerald-600">{m.completedTasks}</td>
                          <td className="px-4 py-2.5 text-red-600">{m.overdueTasks}</td>
                          <td className="px-4 py-2.5 text-right font-semibold">{m.completionRate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Overdue Task Analysis</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data?.overdueTasks?.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No overdue tasks right now. Great execution!
                  </p>
                ) : (
                  data.overdueTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-xl border border-red-100 bg-red-50/40 p-3 text-xs dark:border-red-900/40 dark:bg-red-950/20"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
                        <p className="text-slate-500">
                          {t.project?.name} · {t.assignee?.name || 'Unassigned'}
                        </p>
                      </div>
                      <span className="font-medium text-red-600 dark:text-red-400">
                        Due {formatDate(t.dueDate)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
