import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRole, requireWorkspaceMember } from '../middleware/auth.js';
import { createNotification, logActivity } from '../utils/activity.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

const inviteSchema = z.object({
  email: z.string().trim().email('Valid email required').toLowerCase(),
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']).default('MEMBER'),
  jobTitle: z.string().trim().max(80).optional(),
});

const roleSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MANAGER', 'MEMBER']),
});

router.get('/', async (req, res, next) => {
  try {
    const { search = '', role } = req.query;

    const members = await prisma.workspaceMember.findMany({
      where: {
        workspaceId: req.workspaceId,
        ...(role && role !== 'ALL' ? { role } : {}),
        ...(search.trim()
          ? {
              user: {
                OR: [
                  { name: { contains: search.trim() } },
                  { email: { contains: search.trim() } },
                  { jobTitle: { contains: search.trim() } },
                ],
              },
            }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            jobTitle: true,
            bio: true,
            createdAt: true,
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    const userIds = members.map((m) => m.userId);
    const [tasks, projectMembers] = await Promise.all([
      prisma.task.findMany({
        where: { workspaceId: req.workspaceId, assigneeId: { in: userIds } },
        select: { id: true, assigneeId: true, status: true },
      }),
      prisma.projectMember.findMany({
        where: {
          userId: { in: userIds },
          project: { workspaceId: req.workspaceId },
        },
        include: { project: { select: { id: true, name: true, color: true } } },
      }),
    ]);

    const enriched = members.map((m) => {
      const userTasks = tasks.filter((t) => t.assigneeId === m.userId);
      const userProjects = projectMembers
        .filter((pm) => pm.userId === m.userId)
        .map((pm) => pm.project);
      return {
        id: m.id,
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt,
        user: m.user,
        stats: {
          totalTasks: userTasks.length,
          completedTasks: userTasks.filter((t) => t.status === 'DONE').length,
          activeTasks: userTasks.filter((t) => t.status !== 'DONE').length,
        },
        projects: userProjects,
      };
    });

    res.json({ members: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/invite', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const data = inviteSchema.parse(req.body);
    let user = await prisma.user.findUnique({ where: { email: data.email } });
    let tempPassword = null;

    if (!user) {
      tempPassword = `Nexus-${crypto.randomBytes(4).toString('hex')}!`;
      const passwordHash = await bcrypt.hash(tempPassword, 12);
      const fallbackName =
        data.name ||
        data.email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());

      user = await prisma.user.create({
        data: {
          name: fallbackName,
          email: data.email,
          passwordHash,
          jobTitle: data.jobTitle || 'Team Member',
        },
      });
    }

    const existingMembership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: req.workspaceId, userId: user.id },
      },
    });

    if (existingMembership) {
      return res.status(409).json({ error: 'User is already a member of this workspace' });
    }

    const member = await prisma.workspaceMember.create({
      data: {
        workspaceId: req.workspaceId,
        userId: user.id,
        role: data.role,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            jobTitle: true,
            createdAt: true,
          },
        },
      },
    });

    await createNotification({
      workspaceId: req.workspaceId,
      userId: user.id,
      type: 'TEAM_INVITATION',
      title: 'Workspace invitation',
      message: `${req.user.name} added you to ${req.workspace.name} as ${data.role}`,
      link: '/team',
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      action: 'INVITED_MEMBER',
      entityType: 'USER',
      entityId: user.id,
      details: `Invited ${user.email} as ${data.role}`,
    });

    res.status(201).json({
      member: {
        ...member,
        stats: { totalTasks: 0, completedTasks: 0, activeTasks: 0 },
        projects: [],
      },
      ...(tempPassword && process.env.NODE_ENV !== 'production' ? { devTempPassword: tempPassword } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:memberId/role', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { role } = roleSchema.parse(req.body);
    const target = await prisma.workspaceMember.findFirst({
      where: { id: req.params.memberId, workspaceId: req.workspaceId },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    if (!target) return res.status(404).json({ error: 'Member not found' });
    if (target.role === 'OWNER' && req.workspaceRole !== 'OWNER') {
      return res.status(403).json({ error: 'Only an Owner can modify another Owner' });
    }
    if (role === 'OWNER' && req.workspaceRole !== 'OWNER') {
      return res.status(403).json({ error: 'Only an Owner can grant the Owner role' });
    }
    if (target.userId === req.user.id && target.role === 'OWNER' && role !== 'OWNER') {
      const ownerCount = await prisma.workspaceMember.count({
        where: { workspaceId: req.workspaceId, role: 'OWNER' },
      });
      if (ownerCount <= 1) {
        return res.status(400).json({ error: 'Workspace must have at least one Owner' });
      }
    }

    const updated = await prisma.workspaceMember.update({
      where: { id: target.id },
      data: { role },
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      action: 'UPDATED_MEMBER_ROLE',
      entityType: 'USER',
      entityId: target.userId,
      details: `Changed ${target.user.name}'s role to ${role}`,
    });

    res.json({ member: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:memberId', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const target = await prisma.workspaceMember.findFirst({
      where: { id: req.params.memberId, workspaceId: req.workspaceId },
      include: { user: { select: { id: true, name: true } } },
    });
    if (!target) return res.status(404).json({ error: 'Member not found' });
    if (target.role === 'OWNER') {
      return res.status(403).json({ error: 'Workspace Owner cannot be removed' });
    }

    await prisma.workspaceMember.delete({ where: { id: target.id } });
    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      action: 'REMOVED_MEMBER',
      entityType: 'USER',
      entityId: target.userId,
      details: `Removed ${target.user.name} from workspace`,
    });

    res.json({ message: 'Member removed' });
  } catch (err) {
    next(err);
  }
});

router.get('/:userId/activity', async (req, res, next) => {
  try {
    const mem = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: req.workspaceId, userId: req.params.userId },
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true, bio: true },
        },
      },
    });
    if (!mem) return res.status(404).json({ error: 'Member not found in workspace' });

    const [activities, tasks] = await Promise.all([
      prisma.activityLog.findMany({
        where: { workspaceId: req.workspaceId, userId: req.params.userId },
        include: { project: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.task.findMany({
        where: { workspaceId: req.workspaceId, assigneeId: req.params.userId },
        include: { project: { select: { id: true, name: true, color: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    res.json({ member: mem, activities, tasks });
  } catch (err) {
    next(err);
  }
});

export default router;
