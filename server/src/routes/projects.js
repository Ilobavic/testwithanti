import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRole, requireWorkspaceMember } from '../middleware/auth.js';
import { createNotification, logActivity } from '../utils/activity.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

const projectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED']).default('PLANNING'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#6366f1'),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  ownerId: z.string().optional(),
  memberIds: z.array(z.string()).optional(),
  archived: z.boolean().optional(),
});

const projectUpdateSchema = projectSchema.partial();

function parseDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

router.get('/', async (req, res, next) => {
  try {
    const {
      search = '',
      status,
      priority,
      archived = 'false',
      sortBy = 'updatedAt',
      sortOrder = 'desc',
      page = '1',
      limit = '12',
    } = req.query;

    const where = {
      workspaceId: req.workspaceId,
    };

    if (archived === 'true') where.archived = true;
    else if (archived === 'false') where.archived = false;

    if (status && status !== 'ALL') where.status = status;
    if (priority && priority !== 'ALL') where.priority = priority;
    if (search.trim()) {
      where.OR = [
        { name: { contains: search.trim() } },
        { description: { contains: search.trim() } },
      ];
    }

    const allowedSort = ['updatedAt', 'createdAt', 'name', 'endDate', 'priority', 'status'];
    const orderField = allowedSort.includes(sortBy) ? sortBy : 'updatedAt';
    const orderDir = sortOrder === 'asc' ? 'asc' : 'desc';

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        include: {
          owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, email: true, avatarUrl: true } },
            },
          },
          tasks: { select: { id: true, status: true } },
          _count: { select: { tasks: true, uploadedFiles: true } },
        },
        orderBy: { [orderField]: orderDir },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
    ]);

    const formatted = projects.map((p) => {
      const totalTasks = p.tasks.length;
      const completedTasks = p.tasks.filter((t) => t.status === 'DONE').length;
      const progress =
        totalTasks > 0
          ? Math.round((completedTasks / totalTasks) * 100)
          : p.status === 'COMPLETED'
          ? 100
          : 0;
      const { tasks: _tasks, ...rest } = p;
      return {
        ...rest,
        totalTasks,
        completedTasks,
        progress,
      };
    });

    res.json({
      projects: formatted,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
      include: {
        owner: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
          },
        },
        tasks: {
          include: {
            assignee: { select: { id: true, name: true, avatarUrl: true } },
            labels: { include: { label: true } },
            _count: { select: { comments: true } },
          },
          orderBy: { updatedAt: 'desc' },
        },
        uploadedFiles: {
          include: { uploader: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        activityLogs: {
          include: { user: { select: { id: true, name: true, avatarUrl: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const totalTasks = project.tasks.length;
    const completedTasks = project.tasks.filter((t) => t.status === 'DONE').length;

    res.json({
      project: {
        ...project,
        totalTasks,
        completedTasks,
        progress: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRole('MANAGER'), async (req, res, next) => {
  try {
    const data = projectSchema.parse(req.body);
    const ownerId = data.ownerId || req.user.id;

    // Verify owner is a workspace member
    const ownerMember = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: ownerId } },
    });
    if (!ownerMember) {
      return res.status(400).json({ error: 'Project owner must belong to this workspace' });
    }

    const uniqueMemberIds = Array.from(new Set([ownerId, req.user.id, ...(data.memberIds || [])]));
    const validMembers = await prisma.workspaceMember.findMany({
      where: { workspaceId: req.workspaceId, userId: { in: uniqueMemberIds } },
      select: { userId: true },
    });

    const project = await prisma.project.create({
      data: {
        workspaceId: req.workspaceId,
        ownerId,
        name: data.name,
        description: data.description || null,
        status: data.status,
        priority: data.priority,
        color: data.color,
        startDate: parseDate(data.startDate),
        endDate: parseDate(data.endDate),
        members: {
          create: validMembers.map((m) => ({
            userId: m.userId,
            role: m.userId === ownerId ? 'OWNER' : 'MEMBER',
          })),
        },
      },
      include: {
        owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
        members: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      },
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: project.id,
      action: 'CREATED_PROJECT',
      entityType: 'PROJECT',
      entityId: project.id,
      details: `Created project "${project.name}"`,
    });

    for (const m of validMembers) {
      if (m.userId !== req.user.id) {
        await createNotification({
          workspaceId: req.workspaceId,
          userId: m.userId,
          type: 'PROJECT_UPDATED',
          title: 'Added to project',
          message: `${req.user.name} added you to "${project.name}"`,
          link: `/projects/${project.id}`,
        });
      }
    }

    res.status(201).json({
      project: { ...project, totalTasks: 0, completedTasks: 0, progress: 0 },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireRole('MANAGER'), async (req, res, next) => {
  try {
    const existing = await prisma.project.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
      include: { members: true },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const data = projectUpdateSchema.parse(req.body);
    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.priority !== undefined) updateData.priority = data.priority;
    if (data.color !== undefined) updateData.color = data.color;
    if (data.archived !== undefined) updateData.archived = data.archived;
    if (data.startDate !== undefined) updateData.startDate = parseDate(data.startDate);
    if (data.endDate !== undefined) updateData.endDate = parseDate(data.endDate);
    if (data.ownerId !== undefined) {
      const ownerMem = await prisma.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: req.workspaceId, userId: data.ownerId } },
      });
      if (!ownerMem) {
        return res.status(400).json({ error: 'Selected owner is not in this workspace' });
      }
      updateData.ownerId = data.ownerId;
    }

    if (data.memberIds !== undefined) {
      const validMembers = await prisma.workspaceMember.findMany({
        where: { workspaceId: req.workspaceId, userId: { in: data.memberIds } },
        select: { userId: true },
      });
      const ownerIdToKeep = updateData.ownerId || existing.ownerId;
      const memberSet = Array.from(new Set([ownerIdToKeep, ...validMembers.map((m) => m.userId)]));

      await prisma.projectMember.deleteMany({ where: { projectId: existing.id } });
      await prisma.projectMember.createMany({
        data: memberSet.map((uid) => ({
          projectId: existing.id,
          userId: uid,
          role: uid === ownerIdToKeep ? 'OWNER' : 'MEMBER',
        })),
      });
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
        members: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
        tasks: { select: { id: true, status: true } },
      },
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: project.id,
      action: data.archived !== undefined ? (data.archived ? 'ARCHIVED_PROJECT' : 'RESTORED_PROJECT') : 'UPDATED_PROJECT',
      entityType: 'PROJECT',
      entityId: project.id,
      details: `Updated project "${project.name}"`,
    });

    for (const m of project.members) {
      if (m.userId !== req.user.id) {
        await createNotification({
          workspaceId: req.workspaceId,
          userId: m.userId,
          type: 'PROJECT_UPDATED',
          title: 'Project updated',
          message: `${req.user.name} updated "${project.name}"`,
          link: `/projects/${project.id}`,
        });
      }
    }

    const totalTasks = project.tasks.length;
    const completedTasks = project.tasks.filter((t) => t.status === 'DONE').length;
    const { tasks: _tasks, ...rest } = project;

    res.json({
      project: {
        ...rest,
        totalTasks,
        completedTasks,
        progress: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const existing = await prisma.project.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    await prisma.project.delete({ where: { id: existing.id } });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      action: 'DELETED_PROJECT',
      entityType: 'PROJECT',
      entityId: existing.id,
      details: `Deleted project "${existing.name}"`,
    });

    res.json({ message: 'Project deleted successfully' });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/members', requireRole('MANAGER'), async (req, res, next) => {
  try {
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const wsMember = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: req.workspaceId, userId } },
    });
    if (!wsMember) return res.status(400).json({ error: 'User is not a member of this workspace' });

    const member = await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId } },
      create: { projectId: project.id, userId, role: 'MEMBER' },
      update: {},
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });

    res.status(201).json({ member });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/members/:userId', requireRole('MANAGER'), async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (project.ownerId === req.params.userId) {
      return res.status(400).json({ error: 'Cannot remove the project owner' });
    }

    await prisma.projectMember.deleteMany({
      where: { projectId: project.id, userId: req.params.userId },
    });

    res.json({ message: 'Member removed from project' });
  } catch (err) {
    next(err);
  }
});

export default router;
