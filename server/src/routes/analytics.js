import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

async function computeAnalytics(workspaceId, { startDate, endDate, projectId, period = 'weekly' }) {
  const now = new Date();
  const start = startDate ? new Date(startDate) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(endDate) : now;
  end.setHours(23, 59, 59, 999);

  const projectWhere = {
    workspaceId,
    archived: false,
    ...(projectId && projectId !== 'ALL' ? { id: projectId } : {}),
  };

  const taskWhere = {
    workspaceId,
    ...(projectId && projectId !== 'ALL' ? { projectId } : {}),
  };

  const [projects, allTasks, members, activityLogs] = await Promise.all([
    prisma.project.findMany({
      where: projectWhere,
      include: { tasks: true },
    }),
    prisma.task.findMany({
      where: taskWhere,
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, avatarUrl: true } },
      },
    }),
    prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: { select: { id: true, name: true, email: true, jobTitle: true, avatarUrl: true } },
      },
    }),
    prisma.activityLog.findMany({
      where: {
        workspaceId,
        createdAt: { gte: start, lte: end },
        ...(projectId && projectId !== 'ALL' ? { projectId } : {}),
      },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const tasksInRange = allTasks.filter((t) => {
    const created = new Date(t.createdAt);
    return created >= start && created <= end;
  });

  const completedProjects = projects.filter((p) => p.status === 'COMPLETED').length;
  const overallProjectCompletionRate =
    projects.length > 0 ? Math.round((completedProjects / projects.length) * 100) : 0;

  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === 'DONE').length;
  const taskCompletionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const overdueTasksList = allTasks.filter(
    (t) => t.status !== 'DONE' && t.dueDate && new Date(t.dueDate) < now
  );
  const overdueCount = overdueTasksList.length;
  const overdueRate = totalTasks > 0 ? Math.round((overdueCount / totalTasks) * 100) : 0;

  const projectPerformance = projects.map((p) => {
    const total = p.tasks.length;
    const done = p.tasks.filter((t) => t.status === 'DONE').length;
    const overdue = p.tasks.filter(
      (t) => t.status !== 'DONE' && t.dueDate && new Date(t.dueDate) < now
    ).length;
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      color: p.color,
      totalTasks: total,
      completedTasks: done,
      overdueTasks: overdue,
      completionRate: total > 0 ? Math.round((done / total) * 100) : p.status === 'COMPLETED' ? 100 : 0,
    };
  });

  const memberPerformance = members.map((m) => {
    const assigned = allTasks.filter((t) => t.assigneeId === m.userId);
    const done = assigned.filter((t) => t.status === 'DONE').length;
    const inProgress = assigned.filter((t) => t.status === 'IN_PROGRESS').length;
    const overdue = assigned.filter(
      (t) => t.status !== 'DONE' && t.dueDate && new Date(t.dueDate) < now
    ).length;
    return {
      userId: m.userId,
      name: m.user.name,
      jobTitle: m.user.jobTitle,
      role: m.role,
      assignedTasks: assigned.length,
      completedTasks: done,
      inProgressTasks: inProgress,
      overdueTasks: overdue,
      completionRate: assigned.length > 0 ? Math.round((done / assigned.length) * 100) : 0,
    };
  });

  // Build weekly or monthly buckets
  const buckets = [];
  if (period === 'monthly') {
    for (let i = 5; i >= 0; i--) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mNext = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = mDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const created = allTasks.filter((t) => {
        const d = new Date(t.createdAt);
        return d >= mDate && d < mNext;
      }).length;
      const completed = allTasks.filter((t) => {
        if (!t.completedAt) return false;
        const d = new Date(t.completedAt);
        return d >= mDate && d < mNext;
      }).length;
      const activities = activityLogs.filter((a) => {
        const d = new Date(a.createdAt);
        return d >= mDate && d < mNext;
      }).length;
      buckets.push({ label, created, completed, activities });
    }
  } else {
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(now);
      dayStart.setHours(0, 0, 0, 0);
      dayStart.setDate(dayStart.getDate() - i);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const label = dayStart.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });
      const created = allTasks.filter((t) => {
        const d = new Date(t.createdAt);
        return d >= dayStart && d < dayEnd;
      }).length;
      const completed = allTasks.filter((t) => {
        if (!t.completedAt) return false;
        const d = new Date(t.completedAt);
        return d >= dayStart && d < dayEnd;
      }).length;
      const activities = activityLogs.filter((a) => {
        const d = new Date(a.createdAt);
        return d >= dayStart && d < dayEnd;
      }).length;
      buckets.push({ label, created, completed, activities });
    }
  }

  return {
    summary: {
      totalProjects: projects.length,
      completedProjects,
      overallProjectCompletionRate,
      totalTasks,
      tasksCreatedInRange: tasksInRange.length,
      completedTasks,
      taskCompletionRate,
      overdueCount,
      overdueRate,
      teamProductivityAvg:
        memberPerformance.length > 0
          ? Math.round(
              memberPerformance.reduce((sum, m) => sum + m.completionRate, 0) /
                memberPerformance.length
            )
          : 0,
    },
    projectPerformance,
    memberPerformance,
    overdueTasks: overdueTasksList.slice(0, 15),
    activitySeries: buckets,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const analytics = await computeAnalytics(req.workspaceId, req.query);
    res.json(analytics);
  } catch (err) {
    next(err);
  }
});

router.get('/export', async (req, res, next) => {
  try {
    const analytics = await computeAnalytics(req.workspaceId, req.query);
    const lines = [
      'Section,Name,Metric1,Metric2,Metric3,CompletionRate',
      `Summary,Projects,Total:${analytics.summary.totalProjects},Completed:${analytics.summary.completedProjects},,${analytics.summary.overallProjectCompletionRate}%`,
      `Summary,Tasks,Total:${analytics.summary.totalTasks},Completed:${analytics.summary.completedTasks},Overdue:${analytics.summary.overdueCount},${analytics.summary.taskCompletionRate}%`,
      '',
      'Project,Status,TotalTasks,CompletedTasks,OverdueTasks,CompletionRate',
      ...analytics.projectPerformance.map(
        (p) =>
          `"${p.name.replace(/"/g, '""')}",${p.status},${p.totalTasks},${p.completedTasks},${p.overdueTasks},${p.completionRate}%`
      ),
      '',
      'TeamMember,Role,AssignedTasks,CompletedTasks,OverdueTasks,CompletionRate',
      ...analytics.memberPerformance.map(
        (m) =>
          `"${m.name.replace(/"/g, '""')}",${m.role},${m.assignedTasks},${m.completedTasks},${m.overdueTasks},${m.completionRate}%`
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nexus-analytics-report.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

export default router;
