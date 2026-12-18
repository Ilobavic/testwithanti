import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  jobTitle: z.string().trim().max(80).optional().nullable(),
  bio: z.string().trim().max(500).optional().nullable(),
  avatarUrl: z.string().max(350000).optional().nullable(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

const prefsSchema = z.object({
  themePreference: z.enum(['light', 'dark', 'system']).optional(),
  notificationPrefs: z
    .object({
      taskAssigned: z.boolean(),
      deadline: z.boolean(),
      projectUpdate: z.boolean(),
      messages: z.boolean(),
      taskCompleted: z.boolean(),
      invitations: z.boolean(),
    })
    .optional(),
});

const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password confirmation is required'),
});

router.get('/', async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        jobTitle: true,
        bio: true,
        themePreference: true,
        notificationPrefs: true,
        onboardingDone: true,
        createdAt: true,
      },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', async (req, res, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        jobTitle: true,
        bio: true,
        themePreference: true,
        notificationPrefs: true,
        onboardingDone: true,
      },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.patch('/password', async (req, res, next) => {
  try {
    const data = passwordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const passwordHash = await bcrypt.hash(data.newPassword, 12);
    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash },
    });
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', async (req, res, next) => {
  try {
    const data = prefsSchema.parse(req.body);
    const updateData = {};
    if (data.themePreference) updateData.themePreference = data.themePreference;
    if (data.notificationPrefs) {
      updateData.notificationPrefs = JSON.stringify(data.notificationPrefs);
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        jobTitle: true,
        bio: true,
        themePreference: true,
        notificationPrefs: true,
        onboardingDone: true,
      },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.delete('/account', async (req, res, next) => {
  try {
    const { password } = deleteAccountSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(400).json({ error: 'Password is incorrect' });
    }

    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: req.user.id, role: 'OWNER' },
      include: {
        workspace: {
          include: { members: true },
        },
      },
    });

    for (const mem of memberships) {
      const otherOwners = mem.workspace.members.filter(
        (m) => m.userId !== req.user.id && m.role === 'OWNER'
      );
      if (mem.workspace.members.length > 1 && otherOwners.length === 0) {
        return res.status(400).json({
          error: `Please assign another Owner to "${mem.workspace.name}" before deleting your account.`,
        });
      }
    }

    // Delete solo workspaces owned solely by this user, reassign owned projects in surviving workspaces, then delete user
    await prisma.$transaction(async (tx) => {
      for (const mem of memberships) {
        if (mem.workspace.members.length === 1) {
          await tx.workspace.delete({ where: { id: mem.workspaceId } });
        }
      }

      const ownedProjects = await tx.project.findMany({
        where: { ownerId: req.user.id },
        include: { workspace: { include: { members: true } } },
      });
      for (const proj of ownedProjects) {
        const replacement =
          proj.workspace.members.find((m) => m.userId !== req.user.id && m.role === 'OWNER') ||
          proj.workspace.members.find((m) => m.userId !== req.user.id);
        if (replacement) {
          await tx.project.update({
            where: { id: proj.id },
            data: { ownerId: replacement.userId },
          });
        } else {
          await tx.project.delete({ where: { id: proj.id } });
        }
      }

      await tx.user.delete({ where: { id: req.user.id } });
    });

    res.json({ message: 'Account deleted permanently' });
  } catch (err) {
    next(err);
  }
});

export default router;
