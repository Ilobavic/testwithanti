import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRole, requireWorkspaceMember } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(80),
  description: z.string().trim().max(300).optional(),
});

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional().nullable(),
});

router.get('/', async (req, res, next) => {
  try {
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: req.user.id },
      include: {
        workspace: {
          include: {
            _count: {
              select: { members: true, projects: true },
            },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    res.json({
      workspaces: memberships.map((m) => ({
        ...m.workspace,
        role: m.role,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = createWorkspaceSchema.parse(req.body);
    const base = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'workspace';
    const slug = `${base}-${crypto.randomBytes(3).toString('hex')}`;

    const workspace = await prisma.workspace.create({
      data: {
        name: data.name,
        slug,
        description: data.description || null,
        members: {
          create: {
            userId: req.user.id,
            role: 'OWNER',
          },
        },
        taskLabels: {
          create: [
            { name: 'Feature', color: '#6366f1' },
            { name: 'Bug', color: '#ef4444' },
            { name: 'Design', color: '#ec4899' },
            { name: 'Docs', color: '#10b981' },
          ],
        },
      },
    });

    res.status(201).json({ workspace: { ...workspace, role: 'OWNER' } });
  } catch (err) {
    next(err);
  }
});

router.patch('/:workspaceId', requireWorkspaceMember, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const data = updateWorkspaceSchema.parse(req.body);
    const workspace = await prisma.workspace.update({
      where: { id: req.workspaceId },
      data,
    });
    res.json({ workspace: { ...workspace, role: req.workspaceRole } });
  } catch (err) {
    next(err);
  }
});

router.delete('/:workspaceId', requireWorkspaceMember, requireRole('OWNER'), async (req, res, next) => {
  try {
    const count = await prisma.workspaceMember.count({
      where: { userId: req.user.id },
    });
    if (count <= 1) {
      return res.status(400).json({ error: 'Cannot delete your only remaining workspace' });
    }

    await prisma.workspace.delete({ where: { id: req.workspaceId } });
    res.json({ message: 'Workspace deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
