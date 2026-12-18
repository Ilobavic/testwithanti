import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, CheckSquare, Columns3, Plus, Search, Table2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { KanbanBoard } from '../components/tasks/KanbanBoard';
import { TaskTable } from '../components/tasks/TaskTable';
import { TaskCalendar } from '../components/tasks/TaskCalendar';
import { TaskModal } from '../components/tasks/TaskModal';

export function TasksPage() {
  const { hasRole, activeWorkspaceId } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tasks, setTasks] = useState([]);
  const [labels, setLabels] = useState([]);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [view, setView] = useState('kanban');
  const [search, setSearch] = useState('');
  const [projectId, setProjectId] = useState(searchParams.get('projectId') || 'ALL');
  const [status, setStatus] = useState('ALL');
  const [priority, setPriority] = useState('ALL');
  const [assigneeId, setAssigneeId] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [initialStatus, setInitialStatus] = useState('TODO');
  const [initialDueDate, setInitialDueDate] = useState('');

  useEffect(() => {
    const taskIdParam = searchParams.get('taskId');
    if (taskIdParam) {
      setActiveTaskId(taskIdParam);
      setModalOpen(true);
    }
  }, [searchParams]);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        projectId,
        status,
        priority,
        assigneeId,
      });
      const [taskRes, projRes, teamRes] = await Promise.all([
        api.get(`/tasks?${qs.toString()}`),
        api.get('/projects?limit=50'),
        api.get('/team'),
      ]);
      setTasks(taskRes.tasks || []);
      setLabels(taskRes.labels || []);
      setProjects(projRes.projects || []);
      setMembers(teamRes.members || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, projectId, status, priority, assigneeId, toast]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks, activeWorkspaceId]);

  const handleStatusChange = async (id, nextStatus) => {
    // Optimistic update so Kanban drag-and-drop feels instant
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: nextStatus, progress: nextStatus === 'DONE' ? 100 : t.progress }
          : t
      )
    );
    try {
      const res = await api.patch(`/tasks/${id}`, { status: nextStatus });
      if (res.nextRecurringTask) {
        toast.success('Completed recurring task & scheduled next occurrence');
        fetchTasks();
      } else {
        toast.success('Task status updated');
      }
    } catch (err) {
      toast.error(err.message);
      fetchTasks();
    }
  };

  const handleBulkAction = async (taskIds, action, value) => {
    try {
      const res = await api.post('/tasks/bulk', { taskIds, action, value });
      toast.success(res.message);
      fetchTasks();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const closeModal = () => {
    setModalOpen(false);
    setActiveTaskId(null);
    if (searchParams.has('taskId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('taskId');
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Tasks</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track execution across Kanban boards, bulk tables, and deadline calendars.
          </p>
        </div>

        <Button
          onClick={() => {
            setActiveTaskId(null);
            setInitialStatus('TODO');
            setInitialDueDate('');
            setModalOpen(true);
          }}
          disabled={projects.length === 0}
        >
          <Plus className="h-4 w-4" />
          New Task
        </Button>
      </div>

      {/* Filters & View Switcher */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <select
              aria-label="Filter by project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL">All statuses</option>
              <option value="BACKLOG">Backlog</option>
              <option value="TODO">To do</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="IN_REVIEW">In review</option>
              <option value="DONE">Done</option>
            </select>

            <select
              aria-label="Filter by priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL">All priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>

            <select
              aria-label="Filter by assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL">All assignees</option>
              <option value="UNASSIGNED">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.user?.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 self-end rounded-xl border border-slate-200 p-1 lg:self-auto dark:border-slate-700">
            {[
              { id: 'kanban', label: 'Board', icon: Columns3 },
              { id: 'table', label: 'Table', icon: Table2 },
              { id: 'calendar', label: 'Calendar', icon: Calendar },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    view === tab.id
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <TableSkeleton rows={7} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="Create a project first"
          description="Tasks belong to projects. Create a project on the Projects page before adding tasks."
        />
      ) : tasks.length === 0 && view === 'table' ? (
        <EmptyState
          icon={CheckSquare}
          title="No matching tasks"
          description="Try clearing filters or create a new task to get started."
          action={
            <Button
              onClick={() => {
                setActiveTaskId(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Create Task
            </Button>
          }
        />
      ) : view === 'kanban' ? (
        <KanbanBoard
          tasks={tasks}
          onStatusChange={handleStatusChange}
          onOpenTask={(id) => {
            setActiveTaskId(id);
            setModalOpen(true);
          }}
          onCreateInColumn={(colStatus) => {
            setActiveTaskId(null);
            setInitialStatus(colStatus);
            setInitialDueDate('');
            setModalOpen(true);
          }}
        />
      ) : view === 'table' ? (
        <TaskTable
          tasks={tasks}
          members={members}
          canBulkDelete={hasRole('MANAGER')}
          onOpenTask={(id) => {
            setActiveTaskId(id);
            setModalOpen(true);
          }}
          onStatusChange={handleStatusChange}
          onBulkAction={handleBulkAction}
        />
      ) : (
        <TaskCalendar
          tasks={tasks}
          onOpenTask={(id) => {
            setActiveTaskId(id);
            setModalOpen(true);
          }}
          onCreateOnDate={(dateStr) => {
            setActiveTaskId(null);
            setInitialStatus('TODO');
            setInitialDueDate(dateStr);
            setModalOpen(true);
          }}
        />
      )}

      <TaskModal
        open={modalOpen}
        onClose={closeModal}
        taskId={activeTaskId}
        initialStatus={initialStatus}
        initialProjectId={projectId !== 'ALL' ? projectId : projects[0]?.id}
        initialDueDate={initialDueDate}
        projects={projects}
        members={members}
        labels={labels}
        allTasks={tasks}
        onSaved={() => fetchTasks()}
      />
    </div>
  );
}
