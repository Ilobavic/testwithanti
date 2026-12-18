import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';
import { ROLE_HIERARCHY } from '../../../shared/constants.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

const eventSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  projectId: z.string().optional().nullable(),
  startTime: z.string().min(1, 'Start time is required'),
  endTime: z.string().min(1, 'End time is required'),
  allDay: z.boolean().default(false),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#6366f1'),
  type: z.enum(['MEETING', 'MILESTONE', 'DEADLINE', 'REMINDER']).default('MEETING'),
});

router.get('/', async (req, res, next) => {
  try {
    const { start, end } = req.query;
    const rangeFilter =
      start && end
        ? {
            gte: new Date(start),
            lte: new Date(end),
          }
        : undefined;

    const [events, projects, tasks] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: {
          workspaceId: req.workspaceId,
          ...(rangeFilter ? { startTime: rangeFilter } : {}),
        },
        include: {
          project: { select: { id: true, name: true, color: true } },
          creator: { select: { id: true, name: true } },
        },
        orderBy: { startTime: 'asc' },
      }),
      prisma.project.findMany({
        where: {
          workspaceId: req.workspaceId,
          archived: false,
          endDate: rangeFilter || { not: null },
        },
        select: { id: true, name: true, status: true, priority: true, color: true, endDate: true },
      }),
      prisma.task.findMany({
        where: {
          workspaceId: req.workspaceId,
          dueDate: rangeFilter || { not: null },
        },
        include: {
          project: { select: { id: true, name: true, color: true } },
          assignee: { select: { id: true, name: true } },
        },
      }),
    ]);

    res.json({
      events,
      projectDeadlines: projects,
      taskDeadlines: tasks,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = eventSchema.parse(req.body);
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);

    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      return res.status(400).json({ error: 'Invalid event date/time' });
    }
    if (endTime < startTime) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    if (data.projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: data.projectId, workspaceId: req.workspaceId },
      });
      if (!proj) return res.status(400).json({ error: 'Invalid project for workspace' });
    }

    const event = await prisma.calendarEvent.create({
      data: {
        workspaceId: req.workspaceId,
        creatorId: req.user.id,
        projectId: data.projectId || null,
        title: data.title,
        description: data.description || null,
        startTime,
        endTime,
        allDay: data.allDay,
        color: data.color,
        type: data.type,
      },
      include: {
        project: { select: { id: true, name: true, color: true } },
        creator: { select: { id: true, name: true } },
      },
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: event.projectId,
      action: 'CREATED_EVENT',
      entityType: 'CALENDAR_EVENT',
      entityId: event.id,
      details: `Scheduled "${event.title}"`,
    });

    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.calendarEvent.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!existing) return res.status(404).json({ error: 'Calendar event not found' });

    const isManager = (ROLE_HIERARCHY[req.workspaceRole] || 0) >= ROLE_HIERARCHY.MANAGER;
    if (!isManager && existing.creatorId !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own events' });
    }

    const data = eventSchema.partial().parse(req.body);
    const updateData = { ...data };
    if (data.startTime) updateData.startTime = new Date(data.startTime);
    if (data.endTime) updateData.endTime = new Date(data.endTime);

    const event = await prisma.calendarEvent.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        project: { select: { id: true, name: true, color: true } },
        creator: { select: { id: true, name: true } },
      },
    });

    res.json({ event });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.calendarEvent.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!existing) return res.status(404).json({ error: 'Calendar event not found' });

    const isManager = (ROLE_HIERARCHY[req.workspaceRole] || 0) >= ROLE_HIERARCHY.MANAGER;
    if (!isManager && existing.creatorId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own events' });
    }

    await prisma.calendarEvent.delete({ where: { id: existing.id } });
    res.json({ message: 'Calendar event deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
