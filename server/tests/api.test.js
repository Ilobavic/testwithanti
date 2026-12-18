import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const app = createApp();

describe('NEXUS Backend API & Persistence Suite', () => {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const ownerEmail = `owner-${unique}@nexus.test`;
  const memberEmail = `member-${unique}@nexus.test`;
  const outsiderEmail = `outsider-${unique}@nexus.test`;

  let ownerToken = '';
  let ownerWorkspaceId = '';
  let memberToken = '';
  let memberUserId = '';
  let outsiderToken = '';
  let outsiderWorkspaceId = '';
  let projectId = '';
  let taskId = '';
  let conversationId = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
  });

  afterAll(async () => {
    if (ownerWorkspaceId) {
      await prisma.workspace.deleteMany({ where: { id: ownerWorkspaceId } });
    }
    if (outsiderWorkspaceId) {
      await prisma.workspace.deleteMany({ where: { id: outsiderWorkspaceId } });
    }
    await prisma.user.deleteMany({
      where: { email: { in: [ownerEmail, memberEmail, outsiderEmail] } },
    });
    await prisma.$disconnect();
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(401);
  });

  it('registers a new user and creates an isolated workspace', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test Owner',
      email: ownerEmail,
      password: 'Password123!',
      workspaceName: `Test Workspace ${unique}`,
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.workspaces).toHaveLength(1);
    expect(res.body.workspaces[0].role).toBe('OWNER');

    ownerToken = res.body.token;
    ownerWorkspaceId = res.body.workspaces[0].id;
  });

  it('validates registration inputs and returns 400 on bad payload', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('logs in an existing user with valid credentials and rejects wrong password', async () => {
    const badRes = await request(app).post('/api/auth/login').send({
      email: ownerEmail,
      password: 'WrongPassword!',
    });
    expect(badRes.status).toBe(401);

    const okRes = await request(app).post('/api/auth/login').send({
      email: ownerEmail,
      password: 'Password123!',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.token).toBeTruthy();
  });

  it('invites a team member and enforces RBAC + workspace isolation', async () => {
    // Register outsider in their own workspace
    const outRes = await request(app).post('/api/auth/register').send({
      name: 'Outsider User',
      email: outsiderEmail,
      password: 'Password123!',
      workspaceName: `Outsider WS ${unique}`,
    });
    outsiderToken = outRes.body.token;
    outsiderWorkspaceId = outRes.body.workspaces[0].id;

    // Invite member as MEMBER into ownerWorkspaceId
    const inviteRes = await request(app)
      .post('/api/team/invite')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({
        email: memberEmail,
        name: 'Test Member',
        role: 'MEMBER',
      });
    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.devTempPassword).toBeTruthy();
    memberUserId = inviteRes.body.member.userId;

    // Login as invited member
    const memberLogin = await request(app).post('/api/auth/login').send({
      email: memberEmail,
      password: inviteRes.body.devTempPassword,
    });
    expect(memberLogin.status).toBe(200);
    memberToken = memberLogin.body.token;

    // MEMBER cannot invite others (requires ADMIN+)
    const forbiddenInvite = await request(app)
      .post('/api/team/invite')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({ email: 'another@nexus.test', role: 'MEMBER' });
    expect(forbiddenInvite.status).toBe(403);

    // Outsider cannot read owner's workspace
    const isolatedRes = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId);
    expect(isolatedRes.status).toBe(403);
  });

  it('creates, edits, and persists projects', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({
        name: 'Alpha Release',
        description: 'Core SaaS rollout',
        status: 'ACTIVE',
        priority: 'HIGH',
      });
    expect(createRes.status).toBe(201);
    projectId = createRes.body.project.id;

    const editRes = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({ name: 'Alpha Release v2', status: 'ACTIVE' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.project.name).toBe('Alpha Release v2');

    // Verify persistence via GET
    const getRes = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId);
    expect(getRes.status).toBe(200);
    expect(getRes.body.project.name).toBe('Alpha Release v2');
  });

  it('creates, assigns, updates tasks, generates notification, and handles recurring tasks', async () => {
    const createTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({
        projectId,
        title: 'Build notification pipeline',
        status: 'TODO',
        priority: 'URGENT',
        assigneeId: memberUserId,
        isRecurring: true,
        recurrenceRule: 'WEEKLY',
      });
    expect(createTask.status).toBe(201);
    taskId = createTask.body.task.id;

    // Member should receive TASK_ASSIGNED notification
    const notifRes = await request(app)
      .get('/api/notifications?filter=unread')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.notifications.some((n) => n.type === 'TASK_ASSIGNED')).toBe(true);

    // Mark task DONE -> triggers next recurring task
    const doneRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({ status: 'DONE' });
    expect(doneRes.status).toBe(200);
    expect(doneRes.body.task.status).toBe('DONE');
    expect(doneRes.body.nextRecurringTask).toBeTruthy();
    expect(doneRes.body.nextRecurringTask.status).toBe('TODO');

    // Mark all notifications read
    const readAllRes = await request(app)
      .post('/api/notifications/mark-all-read')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({});
    expect(readAllRes.status).toBe(200);
  });

  it('creates conversation, exchanges messages, and updates unread count', async () => {
    const convRes = await request(app)
      .post('/api/messages/conversations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({ memberIds: [memberUserId] });
    expect(convRes.status).toBe(201);
    conversationId = convRes.body.conversation.id;

    const msgRes = await request(app)
      .post(`/api/messages/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId)
      .send({ content: 'Hello from owner!' });
    expect(msgRes.status).toBe(201);

    // Member lists conversations -> unreadCount >= 1
    const memberConvs = await request(app)
      .get('/api/messages/conversations')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId);
    expect(memberConvs.status).toBe(200);
    const conv = memberConvs.body.conversations.find((c) => c.id === conversationId);
    expect(conv.unreadCount).toBe(1);

    // Member opens conversation -> marks read
    const historyRes = await request(app)
      .get(`/api/messages/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.messages).toHaveLength(1);
  });

  it('returns 404 for nonexistent project', async () => {
    const res = await request(app)
      .get('/api/projects/nonexistent-id-123')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Workspace-Id', ownerWorkspaceId);
    expect(res.status).toBe(404);
  });
});
