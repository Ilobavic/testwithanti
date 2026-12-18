import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { ROLE_HIERARCHY } from '../../../shared/constants.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const tokenFromQuery = req.query.token;
    let token = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (typeof tokenFromQuery === 'string' && tokenFromQuery.length > 0) {
      token = tokenFromQuery;
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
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

    if (!user) {
      return res.status(401).json({ error: 'User account not found' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export async function requireWorkspaceMember(req, res, next) {
  try {
    const workspaceId =
      req.headers['x-workspace-id'] ||
      req.params.workspaceId ||
      req.query.workspaceId ||
      req.body?.workspaceId;

    if (!workspaceId || typeof workspaceId !== 'string') {
      return res.status(400).json({ error: 'Workspace ID is required' });
    }

    const membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: req.user.id,
        },
      },
      include: {
        workspace: true,
      },
    });

    if (!membership) {
      return res.status(403).json({ error: 'You do not have access to this workspace' });
    }

    req.workspaceId = workspaceId;
    req.workspace = membership.workspace;
    req.workspaceRole = membership.role;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(minimumRole) {
  return (req, res, next) => {
    const currentLevel = ROLE_HIERARCHY[req.workspaceRole] || 0;
    const requiredLevel = ROLE_HIERARCHY[minimumRole] || 0;

    if (currentLevel < requiredLevel) {
      return res.status(403).json({
        error: `Insufficient permissions. Requires ${minimumRole} role or higher.`,
      });
    }
    next();
  };
}
