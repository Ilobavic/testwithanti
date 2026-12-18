import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/Input';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { formatDateTime } from '../utils/format';

function toLocalDateKey(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function toDatetimeLocalInput(d) {
  const dt = new Date(d);
  const offset = dt.getTimezoneOffset();
  const local = new Date(dt.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function CalendarPage() {
  const { activeWorkspaceId } = useAuth();
  const { toast } = useToast();

  const [viewMode, setViewMode] = useState('month'); // month | week | day
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [events, setEvents] = useState([]);
  const [projectDeadlines, setProjectDeadlines] = useState([]);
  const [taskDeadlines, setTaskDeadlines] = useState([]);
  const [projects, setProjects] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [type, setType] = useState('MEETING');
  const [color, setColor] = useState('#6366f1');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const fetchCalendar = useCallback(async () => {
    try {
      const [calRes, projRes] = await Promise.all([
        api.get('/calendar'),
        api.get('/projects?limit=50'),
      ]);
      setEvents(calRes.events || []);
      setProjectDeadlines(calRes.projectDeadlines || []);
      setTaskDeadlines(calRes.taskDeadlines || []);
      setProjects(projRes.projects || []);
    } catch (err) {
      toast.error(err.message);
    }
  }, [toast]);

  useEffect(() => {
    fetchCalendar();
  }, [fetchCalendar, activeWorkspaceId]);

  const allItems = useMemo(() => {
    const items = [];
    for (const ev of events) {
      items.push({
        id: ev.id,
        kind: 'event',
        title: ev.title,
        dateKey: toLocalDateKey(ev.startTime),
        time: ev.startTime,
        color: ev.color || '#6366f1',
        badge: ev.type,
        raw: ev,
      });
    }
    for (const p of projectDeadlines) {
      if (!p.endDate) continue;
      items.push({
        id: `proj-${p.id}`,
        kind: 'project',
        title: `Project Due: ${p.name}`,
        dateKey: toLocalDateKey(p.endDate),
        time: p.endDate,
        color: p.color || '#10b981',
        badge: 'PROJECT',
      });
    }
    for (const t of taskDeadlines) {
      if (!t.dueDate) continue;
      items.push({
        id: `task-${t.id}`,
        kind: 'task',
        title: `Task Due: ${t.title}`,
        dateKey: toLocalDateKey(t.dueDate),
        time: t.dueDate,
        color: '#f59e0b',
        badge: 'TASK',
      });
    }
    return items.sort((a, b) => new Date(a.time) - new Date(b.time));
  }, [events, projectDeadlines, taskDeadlines]);

  const itemsByDay = useMemo(() => {
    const map = {};
    for (const item of allItems) {
      if (!map[item.dateKey]) map[item.dateKey] = [];
      map[item.dateKey].push(item);
    }
    return map;
  }, [allItems]);

  const openCreateModal = (dateObj = new Date()) => {
    setEditingEvent(null);
    const start = new Date(dateObj);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    setTitle('');
    setDescription('');
    setProjectId('');
    setType('MEETING');
    setColor('#6366f1');
    setStartTime(toDatetimeLocalInput(start));
    setEndTime(toDatetimeLocalInput(end));
    setModalOpen(true);
  };

  const openEditModal = (ev) => {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDescription(ev.description || '');
    setProjectId(ev.projectId || '');
    setType(ev.type || 'MEETING');
    setColor(ev.color || '#6366f1');
    setStartTime(toDatetimeLocalInput(ev.startTime));
    setEndTime(toDatetimeLocalInput(ev.endTime));
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        projectId: projectId || null,
        type,
        color,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
      };
      if (editingEvent) {
        await api.patch(`/calendar/${editingEvent.id}`, payload);
        toast.success('Event updated');
      } else {
        await api.post('/calendar', payload);
        toast.success('Event scheduled');
      }
      setModalOpen(false);
      fetchCalendar();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.delete(`/calendar/${deleteTarget.id}`);
      toast.success('Event deleted');
      setDeleteTarget(null);
      setModalOpen(false);
      fetchCalendar();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const stepDate = (dir) => {
    const next = new Date(cursorDate);
    if (viewMode === 'month') next.setMonth(next.getMonth() + dir);
    else if (viewMode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursorDate(next);
  };

  const monthCells = useMemo(() => {
    const y = cursorDate.getFullYear();
    const m = cursorDate.getMonth();
    const first = new Date(y, m, 1).getDay();
    const total = new Date(y, m + 1, 0).getDate();
    const arr = [];
    for (let i = 0; i < first; i++) arr.push(null);
    for (let d = 1; d <= total; d++) arr.push(new Date(y, m, d));
    return arr;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const upcomingItems = allItems
    .filter((item) => new Date(item.time) >= new Date(new Date().setHours(0, 0, 0, 0)))
    .slice(0, 8);

  const todayKey = toLocalDateKey(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Calendar</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track team meetings, milestones, project due dates, and task deadlines.
          </p>
        </div>

        <Button onClick={() => openCreateModal(cursorDate)}>
          <Plus className="h-4 w-4" />
          New Event
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => stepDate(-1)} aria-label="Previous">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setCursorDate(new Date())}>
                Today
              </Button>
              <Button variant="secondary" size="sm" onClick={() => stepDate(1)} aria-label="Next">
                <ChevronRight className="h-4 w-4" />
              </Button>
              <h2 className="ml-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {viewMode === 'day'
                  ? cursorDate.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : cursorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </h2>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 dark:border-slate-700">
              {['month', 'week', 'day'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    viewMode === m
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'month' && (
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div
                  key={d}
                  className="bg-slate-50 py-2 text-center text-[11px] font-semibold text-slate-500 dark:bg-slate-950 dark:text-slate-400"
                >
                  {d}
                </div>
              ))}
              {monthCells.map((dateObj, idx) => {
                if (!dateObj) {
                  return <div key={`e-${idx}`} className="min-h-[95px] bg-slate-50/50 dark:bg-slate-950/40" />;
                }
                const key = toLocalDateKey(dateObj);
                const dayItems = itemsByDay[key] || [];
                return (
                  <div key={key} className="group min-h-[95px] bg-white p-1.5 dark:bg-slate-900">
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                          key === todayKey
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {dateObj.getDate()}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreateModal(dateObj)}
                        className="rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-100 group-hover:opacity-100 dark:hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1">
                      {dayItems.slice(0, 3).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => item.kind === 'event' && openEditModal(item.raw)}
                          className="flex w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-white"
                          style={{ backgroundColor: item.color }}
                        >
                          <span className="truncate">{item.title}</span>
                        </button>
                      ))}
                      {dayItems.length > 3 && (
                        <p className="px-1 text-[10px] text-slate-400">+{dayItems.length - 3} more</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'week' && (
            <div className="grid gap-3 sm:grid-cols-7">
              {weekDays.map((dateObj) => {
                const key = toLocalDateKey(dateObj);
                const dayItems = itemsByDay[key] || [];
                return (
                  <div
                    key={key}
                    className={`min-h-[260px] rounded-xl border p-2.5 ${
                      key === todayKey
                        ? 'border-indigo-300 bg-indigo-50/30 dark:border-indigo-700 dark:bg-indigo-950/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        {dateObj.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreateModal(dateObj)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {dayItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => item.kind === 'event' && openEditModal(item.raw)}
                          className="block w-full rounded-lg p-2 text-left text-xs text-white"
                          style={{ backgroundColor: item.color }}
                        >
                          <p className="font-medium truncate">{item.title}</p>
                          <p className="text-[10px] opacity-85">{item.badge}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  {(itemsByDay[toLocalDateKey(cursorDate)] || []).length} items scheduled
                </p>
                <Button size="sm" variant="secondary" onClick={() => openCreateModal(cursorDate)}>
                  <Plus className="h-3.5 w-3.5" />
                  Add event for this day
                </Button>
              </div>
              {(itemsByDay[toLocalDateKey(cursorDate)] || []).length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  Nothing scheduled for this day.
                </p>
              ) : (
                (itemsByDay[toLocalDateKey(cursorDate)] || []).map((item) => (
                  <div
                    key={item.id}
                    onClick={() => item.kind === 'event' && openEditModal(item.raw)}
                    className={`flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800 ${
                      item.kind === 'event' ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <div>
                        <p className="text-sm font-medium">{item.title}</p>
                        <p className="text-xs text-slate-400">{formatDateTime(item.time)}</p>
                      </div>
                    </div>
                    <Badge className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {item.badge}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          )}
        </Card>

        {/* Upcoming Sidebar */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-indigo-500" />
              Upcoming Schedule
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No upcoming events or deadlines.
              </p>
            ) : (
              upcomingItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => item.kind === 'event' && openEditModal(item.raw)}
                  className={`rounded-xl border border-slate-100 p-3 dark:border-slate-800 ${
                    item.kind === 'event' ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.title}</span>
                    </span>
                    <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {item.badge}
                    </Badge>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(item.time)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Event Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEvent ? 'Edit Event' : 'Schedule Calendar Event'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Event title"
            placeholder="e.g. Sprint Planning"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <Textarea
            label="Description"
            placeholder="Agenda or meeting notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Event type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="MEETING">Meeting</option>
              <option value="MILESTONE">Milestone</option>
              <option value="DEADLINE">Deadline</option>
              <option value="REMINDER">Reminder</option>
            </Select>
            <Select
              label="Related project (optional)"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">Workspace-wide</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Start time"
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              label="End time"
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {editingEvent ? (
              <Button
                type="button"
                variant="ghost"
                className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                onClick={() => setDeleteTarget(editingEvent)}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editingEvent ? 'Save changes' : 'Create event'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete event"
        description={`Delete "${deleteTarget?.title}" from the calendar?`}
        confirmLabel="Delete event"
      />
    </div>
  );
}
