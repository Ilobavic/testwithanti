import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

// Generate approaching deadline notifications once per task per 24h
async function syncDeadlineNotifications(workspaceId, userId) {
  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const dueSoonTasks = await prisma.task.findMany({
    where: {
      workspaceId,
      assigneeId: userId,
      status: { not: 'DONE' },
      dueDate: { gte: now, lte: in48Hours },
    },
    select: { id: true, title: true, dueDate: true },
  });

  for (const task of dueSoonTasks) {
    const link = `/tasks?taskId=${task.id}`;
    const alreadyNotified = await prisma.notification.findFirst({
      where: {
        workspaceId,
        userId,
        type: 'DEADLINE_APPROACHING',
        link,
        createdAt: { gte: oneDayAgo },
      },
    });
    if (!alreadyNotified) {
      await prisma.notification.create({
        data: {
          workspaceId,
          userId,
          type: 'DEADLINE_APPROACHING',
          title: 'Deadline approaching',
          message: `"${task.title}" is due soon (${new Date(task.dueDate).toLocaleDateString()})`,
          link,
        },
      });
    }
  }
}

router.get('/', async (req, res, next) => {
  try {
    await syncDeadlineNotifications(req.workspaceId, req.user.id);

    const { filter = 'all', type } = req.query;
    const where = {
      workspaceId: req.workspaceId,
      userId: req.user.id,
    };

    if (filter === 'unread') where.isRead = false;
    else if (filter === 'read') where.isRead = true;
    if (type && type !== 'ALL') where.type = type;

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.notification.count({
        where: { workspaceId: req.workspaceId, userId: req.user.id, isRead: false },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findFirst({
      where: { id: req.params.id, userId: req.user.id, workspaceId: req.workspaceId },
    });
    if (!existing) return res.status(404).json({ error: 'Notification not found' });

    const notification = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    res.json({ notification });
  } catch (err) {
    next(err);
  }
});

router.post('/mark-all-read', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { workspaceId: req.workspaceId, userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findFirst({
      where: { id: req.params.id, userId: req.user.id, workspaceId: req.workspaceId },
    });
    if (!existing) return res.status(404).json({ error: 'Notification not found' });

    await prisma.notification.delete({ where: { id: existing.id } });
    res.json({ message: 'Notification removed' });
  } catch (err) {
    next(err);
  }
});

export default router;
