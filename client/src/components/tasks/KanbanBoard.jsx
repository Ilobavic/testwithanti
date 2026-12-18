import { useState } from 'react';
import { Calendar, Link2, MessageSquare, Plus, Repeat } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { formatDate, PRIORITY_META, TASK_STATUS_META } from '../../utils/format';

const COLUMNS = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];

export function KanbanBoard({ tasks, onStatusChange, onOpenTask, onCreateInColumn }) {
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  const handleDragStart = (e, taskId) => {
    setDraggingId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    setDragOverColumn(null);
    setDraggingId(null);
    if (!id) return;
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== targetStatus) {
      onStatusChange(id, targetStatus);
    }
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {COLUMNS.map((colKey) => {
        const meta = TASK_STATUS_META[colKey];
        const colTasks = tasks.filter((t) => t.status === colKey);
        const isOver = dragOverColumn === colKey;

        return (
          <div
            key={colKey}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverColumn(colKey);
            }}
            onDragLeave={() => setDragOverColumn(null)}
            onDrop={(e) => handleDrop(e, colKey)}
            className={`flex min-h-[460px] w-72 shrink-0 flex-col rounded-2xl border p-3 transition-colors ${
              isOver
                ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
                : 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/50'
            }`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {meta.label}
                </h3>
                <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {colTasks.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onCreateInColumn(colKey)}
                aria-label={`Add task to ${meta.label}`}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5">
              {colTasks.map((task) => {
                const prio = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
                const isOverdue =
                  task.status !== 'DONE' && task.dueDate && new Date(task.dueDate) < new Date();

                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverColumn(null);
                    }}
                    onClick={() => onOpenTask(task.id)}
                    className={`cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-subtle transition-all hover:border-indigo-300 hover:shadow-card dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700 ${
                      draggingId === task.id ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: task.project?.color || '#6366f1' }}
                        />
                        <span className="truncate max-w-[140px]">{task.project?.name}</span>
                      </span>
                      <Badge className={prio.badge}>{prio.label}</Badge>
                    </div>

                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {task.title}
                    </p>

                    {task.labels?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {task.labels.map(({ label }) => (
                          <span
                            key={label.id}
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                            style={{ backgroundColor: label.color }}
                          >
                            {label.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {(task.dependsOnTask || task.isRecurring) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        {task.dependsOnTask && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Link2 className="h-3 w-3" />
                            Blocked
                          </span>
                        )}
                        {task.isRecurring && (
                          <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                            <Repeat className="h-3 w-3" />
                            {task.recurrenceRule}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        {task.dueDate && (
                          <span
                            className={`flex items-center gap-1 ${
                              isOverdue ? 'font-medium text-red-600 dark:text-red-400' : ''
                            }`}
                          >
                            <Calendar className="h-3 w-3" />
                            {formatDate(task.dueDate)}
                          </span>
                        )}
                        {task._count?.comments > 0 && (
                          <span className="flex items-center gap-1">
                            <MessageSquare className="h-3 w-3" />
                            {task._count.comments}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <select
                          aria-label={`Change status for ${task.title}`}
                          value={task.status}
                          onChange={(e) => onStatusChange(task.id, e.target.value)}
                          className="rounded border border-slate-200 bg-transparent px-1 py-0.5 text-[10px] text-slate-500 dark:border-slate-700"
                        >
                          {COLUMNS.map((c) => (
                            <option key={c} value={c}>
                              {TASK_STATUS_META[c].label}
                            </option>
                          ))}
                        </select>
                        {task.assignee && (
                          <Avatar name={task.assignee.name} src={task.assignee.avatarUrl} size="xs" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
