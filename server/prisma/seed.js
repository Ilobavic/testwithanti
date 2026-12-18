import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function daysFromNow(offsetDays, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function main() {
  const existingUser = await prisma.user.findUnique({ where: { email: 'alex@nexus.app' } });
  if (existingUser) {
    console.log('Seed data already exists. Skipping.');
    return;
  }

  const passwordHash = await bcrypt.hash('NexusDemo123!', 12);

  const [alex, maya, jordan, sam] = await Promise.all([
    prisma.user.create({
      data: {
        name: 'Alex Rivera',
        email: 'alex@nexus.app',
        passwordHash,
        jobTitle: 'Head of Product',
        bio: 'Leading product strategy, roadmaps, and cross-functional execution at Nexus.',
        onboardingDone: true,
      },
    }),
    prisma.user.create({
      data: {
        name: 'Maya Lin',
        email: 'maya@nexus.app',
        passwordHash,
        jobTitle: 'Engineering Lead',
        bio: 'Architecting scalable APIs, real-time systems, and developer tooling.',
        onboardingDone: true,
      },
    }),
    prisma.user.create({
      data: {
        name: 'Jordan Vance',
        email: 'jordan@nexus.app',
        passwordHash,
        jobTitle: 'Design Manager',
        bio: 'Crafting minimal, accessible, high-craft SaaS interfaces.',
        onboardingDone: true,
      },
    }),
    prisma.user.create({
      data: {
        name: 'Sam Patel',
        email: 'sam@nexus.app',
        passwordHash,
        jobTitle: 'Full-Stack Engineer',
        bio: 'Building fast React interfaces and reliable database workflows.',
        onboardingDone: true,
      },
    }),
  ]);

  const coreWorkspace = await prisma.workspace.create({
    data: {
      name: 'Nexus Core Product',
      slug: 'nexus-core-product',
      description: 'Core engineering, product, and design delivery workspace.',
      members: {
        create: [
          { userId: alex.id, role: 'OWNER' },
          { userId: maya.id, role: 'ADMIN' },
          { userId: jordan.id, role: 'MANAGER' },
          { userId: sam.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const growthWorkspace = await prisma.workspace.create({
    data: {
      name: 'Growth & Marketing',
      slug: 'growth-marketing',
      description: 'Customer acquisition, launches, and content campaigns.',
      members: {
        create: [
          { userId: alex.id, role: 'OWNER' },
          { userId: jordan.id, role: 'ADMIN' },
        ],
      },
    },
  });

  // Labels
  const [lblFeature, lblBug, lblDesign, lblPerf, lblDocs] = await Promise.all([
    prisma.taskLabel.create({ data: { workspaceId: coreWorkspace.id, name: 'Feature', color: '#6366f1' } }),
    prisma.taskLabel.create({ data: { workspaceId: coreWorkspace.id, name: 'Bug', color: '#ef4444' } }),
    prisma.taskLabel.create({ data: { workspaceId: coreWorkspace.id, name: 'Design', color: '#ec4899' } }),
    prisma.taskLabel.create({ data: { workspaceId: coreWorkspace.id, name: 'Performance', color: '#f59e0b' } }),
    prisma.taskLabel.create({ data: { workspaceId: coreWorkspace.id, name: 'Docs', color: '#10b981' } }),
  ]);

  await prisma.taskLabel.createMany({
    data: [
      { workspaceId: growthWorkspace.id, name: 'Campaign', color: '#6366f1' },
      { workspaceId: growthWorkspace.id, name: 'Content', color: '#10b981' },
    ],
  });

  // Projects in Core Workspace
  const pPlatform = await prisma.project.create({
    data: {
      workspaceId: coreWorkspace.id,
      ownerId: maya.id,
      name: 'Nexus v2.4 Platform Release',
      description: 'Next-generation workspace isolation, command palette, and real-time sync engine.',
      status: 'ACTIVE',
      priority: 'URGENT',
      color: '#6366f1',
      startDate: daysFromNow(-21),
      endDate: daysFromNow(12),
      members: {
        create: [
          { userId: alex.id, role: 'MEMBER' },
          { userId: maya.id, role: 'OWNER' },
          { userId: jordan.id, role: 'MEMBER' },
          { userId: sam.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const pDesignSystem = await prisma.project.create({
    data: {
      workspaceId: coreWorkspace.id,
      ownerId: jordan.id,
      name: 'Prism Design System',
      description: 'Unified light/dark theme tokens, keyboard accessibility, and UI primitives.',
      status: 'ACTIVE',
      priority: 'HIGH',
      color: '#3b82f6',
      startDate: daysFromNow(-14),
      endDate: daysFromNow(20),
      members: {
        create: [
          { userId: jordan.id, role: 'OWNER' },
          { userId: sam.id, role: 'MEMBER' },
          { userId: alex.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const pMobile = await prisma.project.create({
    data: {
      workspaceId: coreWorkspace.id,
      ownerId: alex.id,
      name: 'Mobile Responsive Audit',
      description: 'Ensure zero horizontal overflow and smooth touch navigation across all viewports.',
      status: 'PLANNING',
      priority: 'MEDIUM',
      color: '#10b981',
      startDate: daysFromNow(2),
      endDate: daysFromNow(30),
      members: {
        create: [
          { userId: alex.id, role: 'OWNER' },
          { userId: jordan.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const pBilling = await prisma.project.create({
    data: {
      workspaceId: coreWorkspace.id,
      ownerId: maya.id,
      name: 'Enterprise Billing Portal',
      description: 'Usage metering, invoice PDF exports, and annual seat management.',
      status: 'ON_HOLD',
      priority: 'LOW',
      color: '#f59e0b',
      startDate: daysFromNow(-30),
      endDate: daysFromNow(45),
      members: {
        create: [
          { userId: maya.id, role: 'OWNER' },
          { userId: alex.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const pSecurity = await prisma.project.create({
    data: {
      workspaceId: coreWorkspace.id,
      ownerId: sam.id,
      name: 'SOC2 Security Hardening',
      description: 'Rate limiting, strict JWT rotation, Helmet headers, and audit logging.',
      status: 'COMPLETED',
      priority: 'HIGH',
      color: '#8b5cf6',
      startDate: daysFromNow(-45),
      endDate: daysFromNow(-3),
      members: {
        create: [
          { userId: sam.id, role: 'OWNER' },
          { userId: maya.id, role: 'MEMBER' },
          { userId: alex.id, role: 'MEMBER' },
        ],
      },
    },
  });

  // Growth Workspace project (verifies workspace isolation)
  const pLaunch = await prisma.project.create({
    data: {
      workspaceId: growthWorkspace.id,
      ownerId: alex.id,
      name: 'Q4 Product Launch Campaign',
      description: 'Coordinate press kit, changelog blog post, and customer webinar.',
      status: 'ACTIVE',
      priority: 'HIGH',
      color: '#ec4899',
      startDate: daysFromNow(-7),
      endDate: daysFromNow(14),
      members: {
        create: [
          { userId: alex.id, role: 'OWNER' },
          { userId: jordan.id, role: 'MEMBER' },
        ],
      },
    },
  });

  // Tasks in Core Workspace
  const tSchema = await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pPlatform.id,
      creatorId: maya.id,
      assigneeId: maya.id,
      title: 'Finalize multi-workspace SQLite schema & indexes',
      description: 'Verify cascading deletes and workspace isolation queries.',
      status: 'DONE',
      priority: 'HIGH',
      progress: 100,
      completedAt: daysFromNow(-4, 15),
      dueDate: daysFromNow(-4),
      labels: { create: [{ labelId: lblFeature.id }] },
    },
  });

  const tWsEngine = await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pPlatform.id,
      creatorId: alex.id,
      assigneeId: sam.id,
      title: 'Implement WebSocket real-time notification hub',
      description: 'Push instant notifications and chat messages to active workspace clients.',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      progress: 65,
      dueDate: daysFromNow(2),
      dependsOnTaskId: tSchema.id,
      labels: { create: [{ labelId: lblFeature.id }, { labelId: lblPerf.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pPlatform.id,
      creatorId: alex.id,
      assigneeId: jordan.id,
      title: 'Design Cmd+K global command palette',
      description: 'Keyboard-first navigation for switching projects, tasks, and workspaces.',
      status: 'IN_REVIEW',
      priority: 'HIGH',
      progress: 85,
      dueDate: daysFromNow(1),
      labels: { create: [{ labelId: lblDesign.id }, { labelId: lblFeature.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pPlatform.id,
      creatorId: maya.id,
      assigneeId: sam.id,
      title: 'Fix Safari drag-and-drop ghost offset on Kanban',
      description: 'Ensure smooth card drag state across Safari and Chromium.',
      status: 'TODO',
      priority: 'MEDIUM',
      progress: 10,
      dueDate: daysFromNow(-2), // Overdue
      labels: { create: [{ labelId: lblBug.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pPlatform.id,
      creatorId: alex.id,
      assigneeId: alex.id,
      title: 'Weekly sprint triage & release checklist',
      description: 'Recurring review of open blockers and upcoming milestone dates.',
      status: 'TODO',
      priority: 'MEDIUM',
      progress: 0,
      dueDate: daysFromNow(3),
      isRecurring: true,
      recurrenceRule: 'WEEKLY',
      labels: { create: [{ labelId: lblDocs.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pDesignSystem.id,
      creatorId: jordan.id,
      assigneeId: jordan.id,
      title: 'Refine dark mode contrast ratios (WCAG AA)',
      description: 'Audit slate surface borders, badge pills, and secondary text readability.',
      status: 'DONE',
      priority: 'HIGH',
      progress: 100,
      completedAt: daysFromNow(-2, 11),
      dueDate: daysFromNow(-2),
      labels: { create: [{ labelId: lblDesign.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pDesignSystem.id,
      creatorId: jordan.id,
      assigneeId: sam.id,
      title: 'Build accessible Modal & ConfirmDialog focus trap',
      description: 'Support Escape close, backdrop click, and keyboard focus restoration.',
      status: 'DONE',
      priority: 'MEDIUM',
      progress: 100,
      completedAt: daysFromNow(-1, 16),
      dueDate: daysFromNow(-1),
      labels: { create: [{ labelId: lblFeature.id }, { labelId: lblDesign.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pDesignSystem.id,
      creatorId: alex.id,
      assigneeId: jordan.id,
      title: 'Create empty-state illustrations & copy guidelines',
      description: 'Ensure zero-data screens provide clear CTAs and calm visual polish.',
      status: 'IN_PROGRESS',
      priority: 'LOW',
      progress: 45,
      dueDate: daysFromNow(5),
      labels: { create: [{ labelId: lblDesign.id }, { labelId: lblDocs.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pMobile.id,
      creatorId: alex.id,
      assigneeId: alex.id,
      title: 'Benchmark mobile drawer navigation breakpoints',
      description: 'Verify sidebar drawer and table horizontal scrolling on 375px viewports.',
      status: 'BACKLOG',
      priority: 'MEDIUM',
      progress: 0,
      dueDate: daysFromNow(9),
      labels: { create: [{ labelId: lblDesign.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pSecurity.id,
      creatorId: sam.id,
      assigneeId: sam.id,
      title: 'Configure Helmet security headers & API rate limits',
      description: 'Protect auth routes against brute-force attempts.',
      status: 'DONE',
      priority: 'URGENT',
      progress: 100,
      completedAt: daysFromNow(-3, 14),
      dueDate: daysFromNow(-4),
      labels: { create: [{ labelId: lblPerf.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: coreWorkspace.id,
      projectId: pSecurity.id,
      creatorId: maya.id,
      assigneeId: maya.id,
      title: 'Audit workspace-level RBAC middleware',
      description: 'Verify members cannot access resources from unauthorized workspaces.',
      status: 'DONE',
      priority: 'HIGH',
      progress: 100,
      completedAt: daysFromNow(-5, 17),
      dueDate: daysFromNow(-5),
      labels: { create: [{ labelId: lblDocs.id }] },
    },
  });

  await prisma.task.create({
    data: {
      workspaceId: growthWorkspace.id,
      projectId: pLaunch.id,
      creatorId: alex.id,
      assigneeId: jordan.id,
      title: 'Prepare launch changelog graphics',
      description: 'Export crisp product shots for announcement email.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      progress: 50,
      dueDate: daysFromNow(4),
    },
  });

  // Task Comments
  await prisma.taskComment.createMany({
    data: [
      {
        taskId: tWsEngine.id,
        authorId: maya.id,
        content: 'Make sure the WebSocket auth validates the JWT on upgrade before joining the user socket map.',
      },
      {
        taskId: tWsEngine.id,
        authorId: sam.id,
        content: 'Done! Heartbeat ping/pong is also wired up every 30s to clean up stale connections.',
      },
    ],
  });

  // Conversations & Messages
  const groupConv = await prisma.conversation.create({
    data: {
      workspaceId: coreWorkspace.id,
      name: 'Product & Engineering',
      isGroup: true,
      createdById: alex.id,
      members: {
        create: [
          { userId: alex.id, lastReadAt: daysFromNow(0, 9) },
          { userId: maya.id, lastReadAt: daysFromNow(0, 9) },
          { userId: jordan.id, lastReadAt: daysFromNow(-1, 18) },
          { userId: sam.id, lastReadAt: daysFromNow(0, 9) },
        ],
      },
      messages: {
        create: [
          {
            senderId: alex.id,
            content: 'Morning team! How are we looking for the v2.4 milestone this week?',
            createdAt: daysFromNow(0, 9),
          },
          {
            senderId: maya.id,
            content: 'Schema migrations and RBAC guards are all green. Sam is wrapping up the WebSocket hub.',
            createdAt: daysFromNow(0, 9),
          },
          {
            senderId: sam.id,
            content: 'Just pushed the real-time notification emitter — ready for review!',
            createdAt: daysFromNow(0, 10),
          },
        ],
      },
    },
  });

  await prisma.conversation.create({
    data: {
      workspaceId: coreWorkspace.id,
      isGroup: false,
      createdById: alex.id,
      members: {
        create: [
          { userId: alex.id, lastReadAt: daysFromNow(0, 8) },
          { userId: jordan.id, lastReadAt: daysFromNow(0, 8) },
        ],
      },
      messages: {
        create: [
          {
            senderId: jordan.id,
            content: 'Alex, I uploaded the updated dark mode color tokens for Prism. Let me know what you think!',
            createdAt: daysFromNow(0, 11),
          },
        ],
      },
    },
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        workspaceId: coreWorkspace.id,
        userId: alex.id,
        type: 'TASK_COMPLETED',
        title: 'Task completed',
        message: 'Sam Patel marked "Build accessible Modal & ConfirmDialog focus trap" as Done',
        link: '/tasks',
        isRead: false,
      },
      {
        workspaceId: coreWorkspace.id,
        userId: alex.id,
        type: 'MESSAGE_RECEIVED',
        title: 'New message from Jordan Vance',
        message: 'Alex, I uploaded the updated dark mode color tokens for Prism...',
        link: `/messages?conversationId=${groupConv.id}`,
        isRead: false,
      },
      {
        workspaceId: coreWorkspace.id,
        userId: alex.id,
        type: 'PROJECT_UPDATED',
        title: 'Project updated',
        message: 'Maya Lin updated status on "Nexus v2.4 Platform Release"',
        link: `/projects/${pPlatform.id}`,
        isRead: true,
      },
    ],
  });

  // Calendar Events
  await prisma.calendarEvent.createMany({
    data: [
      {
        workspaceId: coreWorkspace.id,
        creatorId: alex.id,
        projectId: pPlatform.id,
        title: 'v2.4 Architecture Sync',
        description: 'Review WebSocket scaling and client state caching.',
        startTime: daysFromNow(1, 10),
        endTime: daysFromNow(1, 11),
        color: '#6366f1',
        type: 'MEETING',
      },
      {
        workspaceId: coreWorkspace.id,
        creatorId: jordan.id,
        projectId: pDesignSystem.id,
        title: 'Prism Design Critique',
        description: 'Walk through dark theme contrast and responsive breakpoints.',
        startTime: daysFromNow(3, 14),
        endTime: daysFromNow(3, 15),
        color: '#3b82f6',
        type: 'MEETING',
      },
      {
        workspaceId: coreWorkspace.id,
        creatorId: maya.id,
        projectId: pPlatform.id,
        title: 'v2.4 Release Freeze',
        description: 'Final QA sign-off before production deployment.',
        startTime: daysFromNow(10, 17),
        endTime: daysFromNow(10, 18),
        color: '#10b981',
        type: 'MILESTONE',
      },
    ],
  });

  // Activity Logs
  await prisma.activityLog.createMany({
    data: [
      {
        workspaceId: coreWorkspace.id,
        userId: maya.id,
        projectId: pPlatform.id,
        action: 'COMPLETED_TASK',
        entityType: 'TASK',
        entityId: tSchema.id,
        details: 'Completed task "Finalize multi-workspace SQLite schema & indexes"',
        createdAt: daysFromNow(-4, 15),
      },
      {
        workspaceId: coreWorkspace.id,
        userId: jordan.id,
        projectId: pDesignSystem.id,
        action: 'UPDATED_PROJECT',
        entityType: 'PROJECT',
        entityId: pDesignSystem.id,
        details: 'Updated project "Prism Design System"',
        createdAt: daysFromNow(-2, 12),
      },
      {
        workspaceId: coreWorkspace.id,
        userId: sam.id,
        projectId: pDesignSystem.id,
        action: 'COMPLETED_TASK',
        entityType: 'TASK',
        details: 'Completed task "Build accessible Modal & ConfirmDialog focus trap"',
        createdAt: daysFromNow(-1, 16),
      },
      {
        workspaceId: coreWorkspace.id,
        userId: alex.id,
        projectId: pPlatform.id,
        action: 'CREATED_EVENT',
        entityType: 'CALENDAR_EVENT',
        details: 'Scheduled "v2.4 Architecture Sync"',
        createdAt: daysFromNow(0, 9),
      },
    ],
  });

  console.log('Seeded NEXUS demo data successfully.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
