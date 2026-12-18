import { useState } from 'react';
import { Trash2, CheckSquare } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { formatDate, PRIORITY_META, TASK_STATUS_META } from '../../utils/format';

export function TaskTable({
  tasks,
  members = [],
  canBulkDelete = false,
  onOpenTask,
  onStatusChange,
  onBulkAction,
}) {
  const [selectedIds, setSelectedIds] = useState([]);

  const toggleAll = () => {
    if (selectedIds.length === tasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(tasks.map((t) => t.id));
    }
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const runBulk = async (action, value) => {
    await onBulkAction(selectedIds, action, value);
    setSelectedIds([]);
  };

  return (
    <div className="space-y-3">
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
            <CheckSquare className="h-4 w-4" />
            <span>{selectedIds.length} selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk change status"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) runBulk('status', e.target.value);
                e.target.value = '';
              }}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-indigo-800 dark:bg-slate-900"
            >
              <option value="" disabled>
                Set status...
              </option>
              <option value="BACKLOG">Backlog</option>
              <option value="TODO">To do</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="IN_REVIEW">In review</option>
              <option value="DONE">Done</option>
            </select>

            <select
              aria-label="Bulk assign"
              defaultValue=""
              onChange={(e) => {
                runBulk('assign', e.target.value === 'UNASSIGNED' ? null : e.target.value);
                e.target.value = '';
              }}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-indigo-800 dark:bg-slate-900"
            >
              <option value="" disabled>
                Assign to...
              </option>
              <option value="UNASSIGNED">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.user?.name}
                </option>
              ))}
            </select>

            {canBulkDelete && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => runBulk('delete', null)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            )}
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all tasks"
                    checked={tasks.length > 0 && selectedIds.length === tasks.length}
                    onChange={toggleAll}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.map((task) => {
                const prio = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
                const isOverdue =
                  task.status !== 'DONE' && task.dueDate && new Date(task.dueDate) < new Date();
                return (
                  <tr
                    key={task.id}
                    onClick={() => onOpenTask(task.id)}
                    className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${task.title}`}
                        checked={selectedIds.includes(task.id)}
                        onChange={() => toggleOne(task.id)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-2">
                        <span>{task.title}</span>
                        {task.labels?.map(({ label }) => (
                          <span
                            key={label.id}
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                            style={{ backgroundColor: label.color }}
                          >
                            {label.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {task.project?.name}
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        onChange={(e) => onStatusChange(task.id, e.target.value)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
                      >
                        {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                          <option key={key} value={key}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={prio.badge}>{prio.label}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {task.assignee ? (
                        <div className="flex items-center gap-2">
                          <Avatar name={task.assignee.name} src={task.assignee.avatarUrl} size="xs" />
                          <span className="text-xs">{task.assignee.name}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {task.progress}%
                    </td>
                    <td
                      className={`px-4 py-3 text-xs ${
                        isOverdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500'
                      }`}
                    >
                      {formatDate(task.dueDate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
