import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  MessageSquare,
  Repeat,
  Send,
  Trash2,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input, Select, Textarea } from '../ui/Input';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatRelativeTime, toInputDate } from '../../utils/format';

export function TaskModal({
  open,
  onClose,
  taskId,
  initialStatus = 'TODO',
  initialProjectId = '',
  initialDueDate = '',
  projects = [],
  members = [],
  labels = [],
  allTasks = [],
  onSaved,
}) {
  const { toast } = useToast();
  const isEdit = Boolean(taskId);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('TODO');
  const [priority, setPriority] = useState('MEDIUM');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [progress, setProgress] = useState(0);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState('WEEKLY');
  const [dependsOnTaskId, setDependsOnTaskId] = useState('');
  const [selectedLabels, setSelectedLabels] = useState([]);

  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (taskId) {
      setLoading(true);
      api
        .get(`/tasks/${taskId}`)
        .then(({ task }) => {
          setTitle(task.title || '');
          setDescription(task.description || '');
          setProjectId(task.projectId || '');
          setStatus(task.status || 'TODO');
          setPriority(task.priority || 'MEDIUM');
          setAssigneeId(task.assigneeId || '');
          setDueDate(toInputDate(task.dueDate));
          setProgress(task.progress ?? 0);
          setIsRecurring(Boolean(task.isRecurring));
          setRecurrenceRule(task.recurrenceRule || 'WEEKLY');
          setDependsOnTaskId(task.dependsOnTaskId || '');
          setSelectedLabels(task.labels?.map((l) => l.labelId) || []);
          setComments(task.comments || []);
        })
        .catch((err) => {
          toast.error(err.message);
          onClose();
        })
        .finally(() => setLoading(false));
    } else {
      setTitle('');
      setDescription('');
      setProjectId(initialProjectId || projects[0]?.id || '');
      setStatus(initialStatus || 'TODO');
      setPriority('MEDIUM');
      setAssigneeId('');
      setDueDate(initialDueDate || '');
      setProgress(0);
      setIsRecurring(false);
      setRecurrenceRule('WEEKLY');
      setDependsOnTaskId('');
      setSelectedLabels([]);
      setComments([]);
      setCommentText('');
    }
  }, [open, taskId, initialProjectId, initialStatus, initialDueDate, projects, onClose, toast]);

  const toggleLabel = (id) => {
    setSelectedLabels((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error('Task title must be at least 2 characters');
      return;
    }
    if (!projectId) {
      toast.error('Please select a project');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        projectId,
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        assigneeId: assigneeId || null,
        dueDate: dueDate || null,
        progress: Number(progress),
        isRecurring,
        recurrenceRule: isRecurring ? recurrenceRule : null,
        dependsOnTaskId: dependsOnTaskId || null,
        labelIds: selectedLabels,
      };

      const res = isEdit
        ? await api.patch(`/tasks/${taskId}`, payload)
        : await api.post('/tasks', payload);

      if (res.nextRecurringTask) {
        toast.success('Task completed & next recurring occurrence scheduled');
      } else {
        toast.success(isEdit ? 'Task updated' : 'Task created');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkDone = async () => {
    if (!isEdit) return;
    setSaving(true);
    try {
      const res = await api.patch(`/tasks/${taskId}`, { status: 'DONE', progress: 100 });
      toast.success(
        res.nextRecurringTask
          ? 'Completed! Next recurring task created.'
          : 'Task marked as completed'
      );
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await api.delete(`/tasks/${taskId}`);
      toast.success('Task deleted');
      setConfirmDelete(false);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !taskId) return;
    setSendingComment(true);
    try {
      const { comment } = await api.post(`/tasks/${taskId}/comments`, {
        content: commentText.trim(),
      });
      setComments((prev) => [...prev, comment]);
      setCommentText('');
      onSaved?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={isEdit ? 'Task Details' : 'Create New Task'}
        size="lg"
      >
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading task...</div>
        ) : (
          <div className="space-y-6">
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <Input
                    label="Task title"
                    placeholder="e.g. Implement OAuth callback error handling"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
                {isEdit && status !== 'DONE' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-6 shrink-0"
                    onClick={handleMarkDone}
                    disabled={saving}
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Mark Done
                  </Button>
                )}
              </div>

              <Textarea
                label="Description"
                placeholder="Acceptance criteria, links, or implementation notes..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Select label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>

                <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="BACKLOG">Backlog</option>
                  <option value="TODO">To do</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="IN_REVIEW">In review</option>
                  <option value="DONE">Done</option>
                </Select>

                <Select
                  label="Priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </Select>

                <Select
                  label="Assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.user?.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Due date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Progress</span>
                    <span>{progress}%</span>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    className="mt-2 w-full accent-indigo-600"
                  />
                </div>

                <Select
                  label="Blocked by (Dependency)"
                  value={dependsOnTaskId}
                  onChange={(e) => setDependsOnTaskId(e.target.value)}
                >
                  <option value="">None</option>
                  {allTasks
                    .filter((t) => t.id !== taskId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </Select>
              </div>

              {/* Recurring & Labels */}
              <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/60">
                <div>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <Repeat className="h-3.5 w-3.5 text-indigo-500" />
                    Recurring task
                  </label>
                  {isRecurring && (
                    <div className="mt-2">
                      <Select
                        value={recurrenceRule}
                        onChange={(e) => setRecurrenceRule(e.target.value)}
                      >
                        <option value="DAILY">Repeat Daily</option>
                        <option value="WEEKLY">Repeat Weekly</option>
                        <option value="MONTHLY">Repeat Monthly</option>
                      </Select>
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Labels
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {labels.map((lbl) => {
                      const active = selectedLabels.includes(lbl.id);
                      return (
                        <button
                          key={lbl.id}
                          type="button"
                          onClick={() => toggleLabel(lbl.id)}
                          className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-all ${
                            active
                              ? 'border-transparent text-white shadow-subtle'
                              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                          style={active ? { backgroundColor: lbl.color } : undefined}
                        >
                          {lbl.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                {isEdit ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={saving}>
                    {isEdit ? 'Save changes' : 'Create task'}
                  </Button>
                </div>
              </div>
            </form>

            {/* Comments Section (Edit Mode) */}
            {isEdit && (
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Comments ({comments.length})
                </h4>

                <div className="mb-3 max-h-48 space-y-2.5 overflow-y-auto">
                  {comments.length === 0 ? (
                    <p className="text-xs text-slate-400">No comments yet. Start the discussion below.</p>
                  ) : (
                    comments.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70"
                      >
                        <Avatar name={c.author?.name} src={c.author?.avatarUrl} size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {c.author?.name}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            {c.content}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Write a comment..."
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                  />
                  <Button type="submit" size="md" loading={sendingComment} disabled={!commentText.trim()}>
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete task"
        description="Are you sure you want to permanently delete this task?"
        confirmLabel="Delete task"
      />
    </>
  );
}
