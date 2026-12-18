import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

router.get('/', async (req, res, next) => {
  try {
    const q = (req.query.q || '').toString().trim();
    if (!q) {
      return res.json({ projects: [], tasks: [], members: [], files: [], events: [] });
    }

    const [projects, tasks, members, files, events] = await Promise.all([
      prisma.project.findMany({
        where: {
          workspaceId: req.workspaceId,
          OR: [{ name: { contains: q } }, { description: { contains: q } }],
        },
        select: { id: true, name: true, status: true, color: true },
        take: 6,
      }),
      prisma.task.findMany({
        where: {
          workspaceId: req.workspaceId,
          OR: [{ title: { contains: q } }, { description: { contains: q } }],
        },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          project: { select: { id: true, name: true, color: true } },
        },
        take: 8,
      }),
      prisma.workspaceMember.findMany({
        where: {
          workspaceId: req.workspaceId,
          user: {
            OR: [{ name: { contains: q } }, { email: { contains: q } }, { jobTitle: { contains: q } }],
          },
        },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
        },
        take: 6,
      }),
      prisma.uploadedFile.findMany({
        where: {
          workspaceId: req.workspaceId,
          originalName: { contains: q },
        },
        select: { id: true, originalName: true, size: true, createdAt: true },
        take: 5,
      }),
      prisma.calendarEvent.findMany({
        where: {
          workspaceId: req.workspaceId,
          title: { contains: q },
        },
        select: { id: true, title: true, startTime: true, type: true },
        take: 5,
      }),
    ]);

    res.json({
      projects,
      tasks,
      members: members.map((m) => ({ ...m.user, role: m.role })),
      files,
      events,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
