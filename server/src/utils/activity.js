import { prisma } from '../config/prisma.js';
import { emitToUser } from './wsHub.js';

export async function logActivity({
  workspaceId,
  userId,
  projectId = null,
  action,
  entityType,
  entityId = null,
  details = null,
}) {
  try {
    return await prisma.activityLog.create({
      data: {
        workspaceId,
        userId,
        projectId,
        action,
        entityType,
        entityId,
        details: details ? (typeof details === 'string' ? details : JSON.stringify(details)) : null,
      },
    });
  } catch (err) {
    console.error('Failed to write activity log:', err.message);
    return null;
  }
}

const PREF_KEY_MAP = {
  TASK_ASSIGNED: 'taskAssigned',
  DEADLINE_APPROACHING: 'deadline',
  PROJECT_UPDATED: 'projectUpdate',
  MESSAGE_RECEIVED: 'messages',
  TASK_COMPLETED: 'taskCompleted',
  TEAM_INVITATION: 'invitations',
};

export async function createNotification({
  workspaceId,
  userId,
  type,
  title,
  message,
  link = null,
}) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPrefs: true },
    });
    if (!user) return null;

    try {
      const prefs = JSON.parse(user.notificationPrefs || '{}');
      const prefKey = PREF_KEY_MAP[type];
      if (prefKey && prefs[prefKey] === false) {
        return null;
      }
    } catch {
      // default to sending if JSON invalid
    }

    const notification = await prisma.notification.create({
      data: {
        workspaceId,
        userId,
        type,
        title,
        message,
        link,
      },
    });

    emitToUser(userId, {
      type: 'NOTIFICATION_NEW',
      payload: notification,
    });

    return notification;
  } catch (err) {
    console.error('Failed to create notification:', err.message);
    return null;
  }
}
