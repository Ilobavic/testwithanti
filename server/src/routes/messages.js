import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';
import { emitToUsers } from '../utils/wsHub.js';
import { createNotification } from '../utils/activity.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

const createConversationSchema = z.object({
  name: z.string().trim().max(80).optional().nullable(),
  isGroup: z.boolean().default(false),
  memberIds: z.array(z.string()).min(1, 'Select at least one member'),
});

const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(4000),
});

router.get('/conversations', async (req, res, next) => {
  try {
    const conversations = await prisma.conversation.findMany({
      where: {
        workspaceId: req.workspaceId,
        members: { some: { userId: req.user.id } },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
          },
        },
        messages: {
          include: { sender: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const enriched = await Promise.all(
      conversations.map(async (conv) => {
        const myMembership = conv.members.find((m) => m.userId === req.user.id);
        const unreadCount = await prisma.message.count({
          where: {
            conversationId: conv.id,
            senderId: { not: req.user.id },
            createdAt: { gt: myMembership?.lastReadAt || new Date(0) },
          },
        });
        return {
          ...conv,
          lastMessage: conv.messages[0] || null,
          unreadCount,
        };
      })
    );

    res.json({ conversations: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/conversations', async (req, res, next) => {
  try {
    const data = createConversationSchema.parse(req.body);
    const allMemberIds = Array.from(new Set([req.user.id, ...data.memberIds]));

    const validMembers = await prisma.workspaceMember.findMany({
      where: { workspaceId: req.workspaceId, userId: { in: allMemberIds } },
      select: { userId: true },
    });
    if (validMembers.length < 2) {
      return res.status(400).json({ error: 'Conversation requires at least 2 workspace members' });
    }

    const isGroup = data.isGroup || validMembers.length > 2;

    // Reuse existing 1-on-1 DM if one exists
    if (!isGroup && validMembers.length === 2) {
      const otherUserId = validMembers.find((m) => m.userId !== req.user.id)?.userId;
      const existing = await prisma.conversation.findFirst({
        where: {
          workspaceId: req.workspaceId,
          isGroup: false,
          AND: [
            { members: { some: { userId: req.user.id } } },
            { members: { some: { userId: otherUserId } } },
          ],
        },
        include: {
          members: {
            include: {
              user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
            },
          },
          messages: {
            include: { sender: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      if (existing) {
        return res.json({
          conversation: { ...existing, lastMessage: existing.messages[0] || null, unreadCount: 0 },
        });
      }
    }

    const conversation = await prisma.conversation.create({
      data: {
        workspaceId: req.workspaceId,
        name: isGroup ? data.name || 'Team Channel' : null,
        isGroup,
        createdById: req.user.id,
        members: {
          create: validMembers.map((m) => ({ userId: m.userId })),
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
          },
        },
      },
    });

    res.status(201).json({
      conversation: { ...conversation, lastMessage: null, unreadCount: 0 },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/conversations/:id', async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    const membership = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId: req.params.id, userId: req.user.id },
      },
      include: {
        conversation: {
          include: {
            members: {
              include: {
                user: { select: { id: true, name: true, email: true, avatarUrl: true, jobTitle: true } },
              },
            },
          },
        },
      },
    });

    if (!membership || membership.conversation.workspaceId !== req.workspaceId) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const messages = await prisma.message.findMany({
      where: {
        conversationId: req.params.id,
        ...(search.trim() ? { content: { contains: search.trim() } } : {}),
      },
      include: {
        sender: { select: { id: true, name: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    await prisma.conversationMember.update({
      where: { id: membership.id },
      data: { lastReadAt: new Date() },
    });

    res.json({ conversation: membership.conversation, messages });
  } catch (err) {
    next(err);
  }
});

router.post('/conversations/:id', async (req, res, next) => {
  try {
    const { content } = sendMessageSchema.parse(req.body);
    const membership = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId: req.params.id, userId: req.user.id },
      },
      include: {
        conversation: {
          include: { members: true },
        },
      },
    });

    if (!membership || membership.conversation.workspaceId !== req.workspaceId) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const message = await prisma.message.create({
      data: {
        conversationId: req.params.id,
        senderId: req.user.id,
        content,
      },
      include: {
        sender: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    await Promise.all([
      prisma.conversation.update({
        where: { id: req.params.id },
        data: { updatedAt: new Date() },
      }),
      prisma.conversationMember.update({
        where: { id: membership.id },
        data: { lastReadAt: new Date() },
      }),
    ]);

    const recipientIds = membership.conversation.members.map((m) => m.userId);
    emitToUsers(recipientIds, {
      type: 'MESSAGE_NEW',
      payload: {
        conversationId: req.params.id,
        workspaceId: req.workspaceId,
        message,
      },
    });

    for (const member of membership.conversation.members) {
      if (member.userId !== req.user.id) {
        await createNotification({
          workspaceId: req.workspaceId,
          userId: member.userId,
          type: 'MESSAGE_RECEIVED',
          title: `New message from ${req.user.name}`,
          message: content.length > 90 ? `${content.slice(0, 87)}...` : content,
          link: `/messages?conversationId=${req.params.id}`,
        });
      }
    }

    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});

router.post('/conversations/:id/read', async (req, res, next) => {
  try {
    const membership = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId: req.params.id, userId: req.user.id },
      },
      include: { conversation: { include: { members: true } } },
    });
    if (!membership || membership.conversation.workspaceId !== req.workspaceId) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const readAt = new Date();
    await prisma.conversationMember.update({
      where: { id: membership.id },
      data: { lastReadAt: readAt },
    });

    emitToUsers(
      membership.conversation.members.map((m) => m.userId),
      {
        type: 'MESSAGE_READ',
        payload: { conversationId: req.params.id, userId: req.user.id, readAt },
      }
    );

    res.json({ readAt });
  } catch (err) {
    next(err);
  }
});

export default router;
