import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  workspaceName: z.string().trim().min(2).max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

const resetSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const profileSetupSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  bio: z.string().trim().max(500).optional(),
  avatarUrl: z.string().trim().max(500).optional().nullable(),
  onboardingDone: z.boolean().optional(),
});

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    jobTitle: user.jobTitle,
    bio: user.bio,
    themePreference: user.themePreference,
    notificationPrefs: user.notificationPrefs,
    onboardingDone: user.onboardingDone,
    createdAt: user.createdAt,
  };
}

function makeSlug(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'workspace';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

const DEFAULT_LABELS = [
  { name: 'Feature', color: '#6366f1' },
  { name: 'Bug', color: '#ef4444' },
  { name: 'Design', color: '#ec4899' },
  { name: 'Performance', color: '#f59e0b' },
  { name: 'Docs', color: '#10b981' },
];

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const workspaceTitle = data.workspaceName || `${data.name.split(' ')[0]}'s Workspace`;

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          passwordHash,
          jobTitle: data.jobTitle || 'Workspace Owner',
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          name: workspaceTitle,
          slug: makeSlug(workspaceTitle),
          description: 'Primary team workspace',
          members: {
            create: {
              userId: user.id,
              role: 'OWNER',
            },
          },
          taskLabels: {
            create: DEFAULT_LABELS,
          },
        },
      });

      return { user, workspace };
    });

    const token = signToken(result.user);
    res.status(201).json({
      token,
      user: sanitizeUser(result.user),
      workspaces: [{ ...result.workspace, role: 'OWNER' }],
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        workspaceMemberships: {
          include: { workspace: true },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken(user);
    const workspaces = user.workspaceMemberships.map((m) => ({
      ...m.workspace,
      role: m.role,
    }));

    res.json({
      token,
      user: sanitizeUser(user),
      workspaces,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = forgotSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      // Do not leak whether email exists
      return res.json({
        message: 'If an account matches that email, a password reset link has been generated.',
      });
    }

    const resetToken = crypto.randomBytes(24).toString('hex');
    const resetTokenExp = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExp },
    });

    res.json({
      message: 'If an account matches that email, a password reset link has been generated.',
      // Exposed only in non-production environments for local/demo verification
      ...(process.env.NODE_ENV !== 'production' ? { devResetToken: resetToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const { token, password } = resetSchema.parse(req.body);
    const user = await prisma.user.findFirst({
      where: {
        resetToken: token,
        resetTokenExp: { gt: new Date() },
      },
    });

    if (!user) {
      return res.status(400).json({ error: 'Reset token is invalid or has expired' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExp: null,
      },
    });

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: req.user.id },
      include: { workspace: true },
      orderBy: { joinedAt: 'asc' },
    });

    res.json({
      user: req.user,
      workspaces: memberships.map((m) => ({
        ...m.workspace,
        role: m.role,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/profile-setup', authenticate, async (req, res, next) => {
  try {
    const data = profileSetupSchema.parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data,
    });
    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
