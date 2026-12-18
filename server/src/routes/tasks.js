import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRole, requireWorkspaceMember } from '../middleware/auth.js';
import { createNotification, logActivity } from '../utils/activity.js';
import { ROLE_HIERARCHY } from '../../../shared/constants.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

const taskCreateSchema = z.object({
  projectId: z.string().min(1, 'Project is required'),
  title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']).default('TODO'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  progress: z.number().int().min(0).max(100).default(0),
  position: z.number().int().default(0),
  isRecurring: z.boolean().default(false),
  recurrenceRule: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).optional().nullable(),
  dependsOnTaskId: z.string().optional().nullable(),
  labelIds: z.array(z.string()).optional(),
});

const taskUpdateSchema = taskCreateSchema.partial();

const bulkTaskSchema = z.object({
  taskIds: z.array(z.string()).min(1),
  action: z.enum(['status', 'assign', 'priority', 'delete']),
  value: z.string().optional().nullable(),
});

function parseDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function nextOccurrenceDate(baseDate, rule) {
  const d = baseDate ? new Date(baseDate) : new Date();
  if (rule === 'DAILY') d.setDate(d.getDate() + 1);
  else if (rule === 'WEEKLY') d.setDate(d.getDate() + 7);
  else if (rule === 'MONTHLY') d.setMonth(d.getMonth() + 1);
  return d;
}

const taskInclude = {
  project: { select: { id: true, name: true, color: true } },
  creator: { select: { id: true, name: true, avatarUrl: true } },
  assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
  dependsOnTask: { select: { id: true, title: true, status: true } },
  labels: { include: { label: true } },
  _count: { select: { comments: true, blockedTasks: true } },
};

router.get('/', async (req, res, next) => {
  try {
    const { projectId, status, priority, assigneeId, labelId, search } = req.query;

    const where = { workspaceId: req.workspaceId };
    if (projectId && projectId !== 'ALL') where.projectId = projectId;
    if (status && status !== 'ALL') where.status = status;
    if (priority && priority !== 'ALL') where.priority = priority;
    if (assigneeId === 'UNASSIGNED') where.assigneeId = null;
    else if (assigneeId && assigneeId !== 'ALL') where.assigneeId = assigneeId;
    if (labelId && labelId !== 'ALL') {
      where.labels = { some: { labelId } };
    }
    if (search && search.trim()) {
      where.OR = [
        { title: { contains: search.trim() } },
        { description: { contains: search.trim() } },
      ];
    }

    const [tasks, labels] = await Promise.all([
      prisma.task.findMany({
        where,
        include: taskInclude,
        orderBy: [{ position: 'asc' }, { updatedAt: 'desc' }],
      }),
      prisma.taskLabel.findMany({
        where: { workspaceId: req.workspaceId },
        orderBy: { name: 'asc' },
      }),
    ]);

    res.json({ tasks, labels });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const task = await prisma.task.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
      include: {
        ...taskInclude,
        blockedTasks: { select: { id: true, title: true, status: true } },
        comments: {
          include: { author: { select: { id: true, name: true, avatarUrl: true, jobTitle: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = taskCreateSchema.parse(req.body);

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, workspaceId: req.workspaceId },
    });
    if (!project) return res.status(400).json({ error: 'Invalid project for this workspace' });

    if (data.assigneeId) {
      const mem = await prisma.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: data.assigneeId } },
      });
      if (!mem) return res.status(400).json({ error: 'Assignee must be a workspace member' });
    }

    if (data.dependsOnTaskId) {
      const dep = await prisma.task.findFirst({
        where: { id: data.dependsOnTaskId, workspaceId: req.workspaceId },
      });
      if (!dep) return res.status(400).json({ error: 'Dependency task not found in workspace' });
    }

    const validLabels = data.labelIds?.length
      ? await prisma.taskLabel.findMany({
          where: { id: { in: data.labelIds }, workspaceId: req.workspaceId },
          select: { id: true },
        })
      : [];

    const task = await prisma.task.create({
      data: {
        workspaceId: req.workspaceId,
        projectId: data.projectId,
        creatorId: req.user.id,
        assigneeId: data.assigneeId || null,
        title: data.title,
        description: data.description || null,
        status: data.status,
        priority: data.priority,
        position: data.position,
        progress: data.status === 'DONE' ? 100 : data.progress,
        completedAt: data.status === 'DONE' ? new Date() : null,
        dueDate: parseDate(data.dueDate),
        isRecurring: data.isRecurring,
        recurrenceRule: data.isRecurring ? data.recurrenceRule || 'WEEKLY' : null,
        dependsOnTaskId: data.dependsOnTaskId || null,
        labels: validLabels.length
          ? { create: validLabels.map((l) => ({ labelId: l.id })) }
          : undefined,
      },
      include: taskInclude,
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: task.projectId,
      action: 'CREATED_TASK',
      entityType: 'TASK',
      entityId: task.id,
      details: `Created task "${task.title}"`,
    });

    if (task.assigneeId && task.assigneeId !== req.user.id) {
      await createNotification({
        workspaceId: req.workspaceId,
        userId: task.assigneeId,
        type: 'TASK_ASSIGNED',
        title: 'New task assigned',
        message: `${req.user.name} assigned "${task.title}" to you`,
        link: `/tasks?taskId=${task.id}`,
      });
    }

    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.task.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!existing) return res.status(404).json({ error: 'Task not found' });

    const data = taskUpdateSchema.parse(req.body);
    const updateData = {};

    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.priority !== undefined) updateData.priority = data.priority;
    if (data.position !== undefined) updateData.position = data.position;
    if (data.progress !== undefined) updateData.progress = data.progress;
    if (data.dueDate !== undefined) updateData.dueDate = parseDate(data.dueDate);
    if (data.isRecurring !== undefined) updateData.isRecurring = data.isRecurring;
    if (data.recurrenceRule !== undefined) updateData.recurrenceRule = data.recurrenceRule;

    if (data.projectId !== undefined) {
      const proj = await prisma.project.findFirst({
        where: { id: data.projectId, workspaceId: req.workspaceId },
      });
      if (!proj) return res.status(400).json({ error: 'Invalid project' });
      updateData.projectId = data.projectId;
    }

    if (data.assigneeId !== undefined) {
      if (data.assigneeId) {
        const mem = await prisma.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: data.assigneeId } },
        });
        if (!mem) return res.status(400).json({ error: 'Assignee must be a workspace member' });
      }
      updateData.assigneeId = data.assigneeId || null;
    }

    if (data.dependsOnTaskId !== undefined) {
      if (data.dependsOnTaskId === existing.id) {
        return res.status(400).json({ error: 'A task cannot depend on itself' });
      }
      if (data.dependsOnTaskId) {
        const dep = await prisma.task.findFirst({
          where: { id: data.dependsOnTaskId, workspaceId: req.workspaceId },
        });
        if (!dep) return res.status(400).json({ error: 'Dependency task not found' });
        if (dep.dependsOnTaskId === existing.id) {
          return res.status(400).json({ error: 'Circular task dependency detected' });
        }
      }
      updateData.dependsOnTaskId = data.dependsOnTaskId || null;
    }

    const transitionedToDone = data.status === 'DONE' && existing.status !== 'DONE';
    if (data.status !== undefined) {
      updateData.status = data.status;
      if (data.status === 'DONE') {
        updateData.completedAt = existing.completedAt || new Date();
        updateData.progress = 100;
      } else {
        updateData.completedAt = null;
        if (data.progress === undefined && existing.status === 'DONE') {
          updateData.progress = data.status === 'IN_REVIEW' ? 80 : data.status === 'IN_PROGRESS' ? 50 : 0;
        }
      }
    }

    if (data.labelIds !== undefined) {
      const validLabels = await prisma.taskLabel.findMany({
        where: { id: { in: data.labelIds }, workspaceId: req.workspaceId },
        select: { id: true },
      });
      await prisma.taskLabelOnTask.deleteMany({ where: { taskId: existing.id } });
      if (validLabels.length) {
        await prisma.taskLabelOnTask.createMany({
          data: validLabels.map((l) => ({ taskId: existing.id, labelId: l.id })),
        });
      }
    }

    const task = await prisma.task.update({
      where: { id: existing.id },
      data: updateData,
      include: taskInclude,
    });

    // Recurring task automation
    let nextRecurringTask = null;
    if (transitionedToDone && task.isRecurring && task.recurrenceRule) {
      nextRecurringTask = await prisma.task.create({
        data: {
          workspaceId: task.workspaceId,
          projectId: task.projectId,
          creatorId: task.creatorId,
          assigneeId: task.assigneeId,
          title: task.title,
          description: task.description,
          status: 'TODO',
          priority: task.priority,
          dueDate: nextOccurrenceDate(task.dueDate, task.recurrenceRule),
          isRecurring: true,
          recurrenceRule: task.recurrenceRule,
        },
        include: taskInclude,
      });
    }

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: task.projectId,
      action: transitionedToDone ? 'COMPLETED_TASK' : 'UPDATED_TASK',
      entityType: 'TASK',
      entityId: task.id,
      details: transitionedToDone
        ? `Completed task "${task.title}"`
        : `Updated task "${task.title}"`,
    });

    if (data.assigneeId && data.assigneeId !== existing.assigneeId && data.assigneeId !== req.user.id) {
      await createNotification({
        workspaceId: req.workspaceId,
        userId: data.assigneeId,
        type: 'TASK_ASSIGNED',
        title: 'Task assigned to you',
        message: `${req.user.name} assigned "${task.title}" to you`,
        link: `/tasks?taskId=${task.id}`,
      });
    }

    if (transitionedToDone && task.creatorId !== req.user.id) {
      await createNotification({
        workspaceId: req.workspaceId,
        userId: task.creatorId,
        type: 'TASK_COMPLETED',
        title: 'Task completed',
        message: `${req.user.name} marked "${task.title}" as Done`,
        link: `/tasks?taskId=${task.id}`,
      });
    }

    res.json({ task, nextRecurringTask });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk', async (req, res, next) => {
  try {
    const { taskIds, action, value } = bulkTaskSchema.parse(req.body);

    const tasks = await prisma.task.findMany({
      where: { id: { in: taskIds }, workspaceId: req.workspaceId },
    });
    if (tasks.length === 0) {
      return res.status(404).json({ error: 'No matching tasks found in workspace' });
    }

    const validIds = tasks.map((t) => t.id);

    if (action === 'delete') {
      if ((ROLE_HIERARCHY[req.workspaceRole] || 0) < ROLE_HIERARCHY.MANAGER) {
        return res.status(403).json({ error: 'Requires MANAGER role or higher for bulk deletion' });
      }
      await prisma.task.deleteMany({ where: { id: { in: validIds } } });
      return res.json({ message: `Deleted ${validIds.length} tasks` });
    }

    if (action === 'status') {
      const validStatus = z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']).parse(value);
      await prisma.task.updateMany({
        where: { id: { in: validIds } },
        data: {
          status: validStatus,
          completedAt: validStatus === 'DONE' ? new Date() : null,
          progress: validStatus === 'DONE' ? 100 : undefined,
        },
      });
    } else if (action === 'priority') {
      const validPriority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).parse(value);
      await prisma.task.updateMany({
        where: { id: { in: validIds } },
        data: { priority: validPriority },
      });
    } else if (action === 'assign') {
      if (value) {
        const mem = await prisma.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: value } },
        });
        if (!mem) return res.status(400).json({ error: 'Assignee must belong to workspace' });
      }
      await prisma.task.updateMany({
        where: { id: { in: validIds } },
        data: { assigneeId: value || null },
      });
    }

    res.json({ message: `Updated ${validIds.length} tasks` });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.task.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!existing) return res.status(404).json({ error: 'Task not found' });

    const isManager = (ROLE_HIERARCHY[req.workspaceRole] || 0) >= ROLE_HIERARCHY.MANAGER;
    if (!isManager && existing.creatorId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete tasks you created' });
    }

    await prisma.task.delete({ where: { id: existing.id } });
    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: existing.projectId,
      action: 'DELETED_TASK',
      entityType: 'TASK',
      entityId: existing.id,
      details: `Deleted task "${existing.title}"`,
    });

    res.json({ message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/comments', async (req, res, next) => {
  try {
    const { content } = z.object({ content: z.string().trim().min(1).max(2000) }).parse(req.body);
    const task = await prisma.task.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const comment = await prisma.taskComment.create({
      data: {
        taskId: task.id,
        authorId: req.user.id,
        content,
      },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true, jobTitle: true } },
      },
    });

    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/comments/:commentId', async (req, res, next) => {
  try {
    const comment = await prisma.taskComment.findFirst({
      where: { id: req.params.commentId, taskId: req.params.id },
    });
    if (!comment) return res.status(404).json({ error: 'Comment not found' });

    const isAdmin = (ROLE_HIERARCHY[req.workspaceRole] || 0) >= ROLE_HIERARCHY.ADMIN;
    if (!isAdmin && comment.authorId !== req.user.id) {
      return res.status(403).json({ error: 'Cannot delete another user comment' });
    }

    await prisma.taskComment.delete({ where: { id: comment.id } });
    res.json({ message: 'Comment deleted' });
  } catch (err) {
    next(err);
  }
});

router.post('/labels', requireRole('MANAGER'), async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(1).max(30),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#6366f1'),
      })
      .parse(req.body);

    const label = await prisma.taskLabel.create({
      data: {
        workspaceId: req.workspaceId,
        name: data.name,
        color: data.color,
      },
    });
    res.status(201).json({ label });
  } catch (err) {
    next(err);
  }
});

export default router;
