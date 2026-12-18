import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

router.get('/', async (req, res, next) => {
  try {
    const workspaceId = req.workspaceId;
    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const [projects, tasks, members, activities] = await Promise.all([
      prisma.project.findMany({
        where: { workspaceId, archived: false },
        include: {
          owner: { select: { id: true, name: true, avatarUrl: true } },
          tasks: { select: { id: true, status: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.task.findMany({
        where: { workspaceId },
        include: {
          project: { select: { id: true, name: true, color: true } },
          assignee: { select: { id: true, name: true, avatarUrl: true } },
        },
      }),
      prisma.workspaceMember.findMany({
        where: { workspaceId },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
        },
      }),
      prisma.activityLog.findMany({
        where: { workspaceId },
        include: {
          user: { select: { id: true, name: true, avatarUrl: true } },
          project: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);

    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => p.status === 'ACTIVE').length;
    const completedProjects = projects.filter((p) => p.status === 'COMPLETED').length;

    const pendingTasks = tasks.filter((t) => t.status !== 'DONE').length;
    const completedTasks = tasks.filter((t) => t.status === 'DONE').length;
    const overdueTasks = tasks.filter(
      (t) => t.status !== 'DONE' && t.dueDate && new Date(t.dueDate) < now
    ).length;

    const upcomingDeadlines = tasks
      .filter(
        (t) =>
          t.status !== 'DONE' &&
          t.dueDate &&
          new Date(t.dueDate) <= in14Days
      )
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 8);

    const statusCounts = {
      BACKLOG: 0,
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      DONE: 0,
    };
    for (const t of tasks) {
      if (statusCounts[t.status] !== undefined) {
        statusCounts[t.status] += 1;
      }
    }

    const taskCompletionChart = [
      { status: 'Backlog', key: 'BACKLOG', count: statusCounts.BACKLOG },
      { status: 'To do', key: 'TODO', count: statusCounts.TODO },
      { status: 'In progress', key: 'IN_PROGRESS', count: statusCounts.IN_PROGRESS },
      { status: 'In review', key: 'IN_REVIEW', count: statusCounts.IN_REVIEW },
      { status: 'Done', key: 'DONE', count: statusCounts.DONE },
    ];

    // Weekly productivity (last 7 days)
    const weeklyProductivity = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(now);
      dayStart.setHours(0, 0, 0, 0);
      dayStart.setDate(dayStart.getDate() - i);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const created = tasks.filter((t) => {
        const d = new Date(t.createdAt);
        return d >= dayStart && d < dayEnd;
      }).length;

      const completed = tasks.filter((t) => {
        if (!t.completedAt) return false;
        const d = new Date(t.completedAt);
        return d >= dayStart && d < dayEnd;
      }).length;

      weeklyProductivity.push({
        day: dayStart.toLocaleDateString('en-US', { weekday: 'short' }),
        date: dayStart.toISOString().slice(0, 10),
        created,
        completed,
      });
    }

    const teamPerformance = members.map((m) => {
      const assigned = tasks.filter((t) => t.assigneeId === m.userId);
      const done = assigned.filter((t) => t.status === 'DONE').length;
      const inProgress = assigned.filter((t) => t.status === 'IN_PROGRESS').length;
      const rate = assigned.length > 0 ? Math.round((done / assigned.length) * 100) : 0;
      return {
        userId: m.userId,
        name: m.user.name,
        avatarUrl: m.user.avatarUrl,
        jobTitle: m.user.jobTitle,
        role: m.role,
        assignedCount: assigned.length,
        completedCount: done,
        inProgressCount: inProgress,
        completionRate: rate,
      };
    });

    const projectProgress = projects.slice(0, 6).map((p) => {
      const total = p.tasks.length;
      const done = p.tasks.filter((t) => t.status === 'DONE').length;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        priority: p.priority,
        color: p.color,
        endDate: p.endDate,
        owner: p.owner,
        totalTasks: total,
        completedTasks: done,
        progress: total > 0 ? Math.round((done / total) * 100) : p.status === 'COMPLETED' ? 100 : 0,
      };
    });

    res.json({
      stats: {
        totalProjects,
        activeProjects,
        completedProjects,
        totalTasks: tasks.length,
        pendingTasks,
        completedTasks,
        overdueTasks,
      },
      upcomingDeadlines,
      recentActivities: activities,
      teamPerformance,
      weeklyProductivity,
      taskCompletionChart,
      projectProgress,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
