import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquare,
  Plus,
  Search,
  Send,
  Users,
  CheckCheck,
  ArrowLeft,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../context/WebSocketContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDateTime, formatRelativeTime } from '../utils/format';

export function MessagesPage() {
  const { user, activeWorkspaceId } = useAuth();
  const ws = useWebSocket();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(searchParams.get('conversationId') || null);
  const [messages, setMessages] = useState([]);
  const [members, setMembers] = useState([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');

  const [newConvOpen, setNewConvOpen] = useState(false);
  const [isGroup, setIsGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [creatingConv, setCreatingConv] = useState(false);

  const bottomRef = useRef(null);

  const getConversationTitle = (conv) => {
    if (!conv) return 'Conversation';
    if (conv.isGroup && conv.name) return conv.name;
    const others = (conv.members || []).filter((m) => m.userId !== user?.id);
    if (others.length === 0) return 'Personal Notes';
    return others.map((m) => m.user?.name).join(', ');
  };

  const fetchConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const [convRes, teamRes] = await Promise.all([
        api.get('/messages/conversations'),
        api.get('/team'),
      ]);
      const list = convRes.conversations || [];
      setConversations(list);
      setMembers((teamRes.members || []).filter((m) => m.userId !== user?.id));
      if (!activeConvId && list.length > 0 && window.innerWidth >= 768) {
        setActiveConvId(list[0].id);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingConvs(false);
    }
  }, [activeConvId, user?.id, toast]);

  useEffect(() => {
    fetchConversations();
  }, [activeWorkspaceId]);

  const fetchMessages = useCallback(
    async (convId, q = '') => {
      if (!convId) return;
      setLoadingMsgs(true);
      try {
        const res = await api.get(
          `/messages/conversations/${convId}${q ? `?search=${encodeURIComponent(q)}` : ''}`
        );
        setMessages(res.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
      } catch (err) {
        toast.error(err.message);
      } finally {
        setLoadingMsgs(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (activeConvId) {
      fetchMessages(activeConvId, msgSearch);
    }
  }, [activeConvId, msgSearch, fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Real-time WebSocket message handler
  useEffect(() => {
    if (!ws?.subscribe) return;
    return ws.subscribe((event) => {
      if (event.type === 'MESSAGE_NEW') {
        const { conversationId, message } = event.payload;
        if (conversationId === activeConvId) {
          setMessages((prev) =>
            prev.some((m) => m.id === message.id) ? prev : [...prev, message]
          );
          api.post(`/messages/conversations/${conversationId}/read`, {}).catch(() => {});
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessage: message,
                  unreadCount:
                    conversationId === activeConvId || message.senderId === user?.id
                      ? 0
                      : (c.unreadCount || 0) + 1,
                }
              : c
          )
        );
      } else if (event.type === 'MESSAGE_READ') {
        const { conversationId, userId: readerId, readAt } = event.payload;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  members: c.members?.map((m) =>
                    m.userId === readerId ? { ...m, lastReadAt: readAt } : m
                  ),
                }
              : c
          )
        );
      }
    });
  }, [ws, activeConvId, user?.id]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!msgText.trim() || !activeConvId) return;
    setSending(true);
    try {
      const { message } = await api.post(`/messages/conversations/${activeConvId}`, {
        content: msgText.trim(),
      });
      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message]
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConvId ? { ...c, lastMessage: message } : c))
      );
      setMsgText('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleCreateConversation = async (e) => {
    e.preventDefault();
    if (selectedUserIds.length === 0) {
      toast.error('Select at least one team member');
      return;
    }
    setCreatingConv(true);
    try {
      const { conversation } = await api.post('/messages/conversations', {
        isGroup: isGroup || selectedUserIds.length > 1,
        name: groupName.trim() || undefined,
        memberIds: selectedUserIds,
      });
      setConversations((prev) =>
        prev.some((c) => c.id === conversation.id) ? prev : [conversation, ...prev]
      );
      setActiveConvId(conversation.id);
      setNewConvOpen(false);
      setSelectedUserIds([]);
      setGroupName('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingConv(false);
    }
  };

  const activeConversation = conversations.find((c) => c.id === activeConvId);
  const otherMembers = (activeConversation?.members || []).filter((m) => m.userId !== user?.id);

  const isMessageReadByOthers = (msg) => {
    if (msg.senderId !== user?.id || otherMembers.length === 0) return false;
    return otherMembers.some((m) => new Date(m.lastReadAt) >= new Date(msg.createdAt));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Messages</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Real-time direct messages and team group channels.
          </p>
        </div>
        <Button onClick={() => setNewConvOpen(true)}>
          <Plus className="h-4 w-4" />
          New Conversation
        </Button>
      </div>

      <Card className="grid h-[calc(100vh-13.5rem)] min-h-[500px] overflow-hidden md:grid-cols-[300px_1fr]">
        {/* Left: Conversation List */}
        <div
          className={`flex flex-col border-r border-slate-200 dark:border-slate-800 ${
            activeConvId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Conversations ({conversations.length})
            </p>
          </div>
          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {loadingConvs ? (
              <p className="p-4 text-xs text-slate-400">Loading conversations...</p>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No conversations yet. Start one with a teammate.
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === activeConvId;
                const title = getConversationTitle(conv);
                const other = conv.members?.find((m) => m.userId !== user?.id)?.user;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                      isActive
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {conv.isGroup ? (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        <Users className="h-4 w-4" />
                      </div>
                    ) : (
                      <Avatar name={other?.name || title} src={other?.avatarUrl} size="md" />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {title}
                        </p>
                        {conv.unreadCount > 0 && (
                          <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {conv.lastMessage ? conv.lastMessage.content : 'No messages yet'}
                      </p>
                      {conv.lastMessage && (
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {formatRelativeTime(conv.lastMessage.createdAt)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Chat */}
        <div
          className={`flex min-h-0 flex-col ${
            activeConvId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={MessageSquare}
                title="Select a conversation"
                description="Choose an existing conversation or start a new direct or group chat."
                action={
                  <Button onClick={() => setNewConvOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Start Conversation
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveConvId(null)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {getConversationTitle(activeConversation)}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {activeConversation.members?.length || 0} participants
                    </p>
                  </div>
                </div>

                <div className="relative w-44 sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    placeholder="Search history..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1 pl-8 pr-2.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {loadingMsgs ? (
                  <p className="text-center text-xs text-slate-400">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">
                    No messages found. Say hello below!
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user?.id;
                    const read = isMessageReadByOthers(m);
                    return (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isMine && (
                          <Avatar name={m.sender?.name} src={m.sender?.avatarUrl} size="xs" />
                        )}
                        <div
                          className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm ${
                            isMine
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100'
                          }`}
                        >
                          {!isMine && activeConversation.isGroup && (
                            <p className="mb-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                              {m.sender?.name}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">{m.content}</p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              isMine ? 'text-indigo-100' : 'text-slate-400'
                            }`}
                          >
                            <span>{formatDateTime(m.createdAt)}</span>
                            {isMine && read && (
                              <CheckCheck className="h-3 w-3" title="Read" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
              >
                <input
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:focus:bg-slate-900"
                />
                <Button type="submit" loading={sending} disabled={!msgText.trim()}>
                  <Send className="h-4 w-4" />
                  Send
                </Button>
              </form>
            </>
          )}
        </div>
      </Card>

      {/* New Conversation Modal */}
      <Modal
        open={newConvOpen}
        onClose={() => setNewConvOpen(false)}
        title="New Conversation"
        description="Start a direct message or group channel with workspace teammates."
        size="sm"
      >
        <form onSubmit={handleCreateConversation} className="space-y-4">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isGroup}
              onChange={(e) => setIsGroup(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Group conversation
          </label>

          {(isGroup || selectedUserIds.length > 1) && (
            <Input
              label="Channel / Group name"
              placeholder="e.g. Release War Room"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          )}

          <div>
            <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              Select participants
            </p>
            {members.length === 0 ? (
              <p className="text-xs text-slate-400">
                Invite other members to your workspace on the Team page first.
              </p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {members.map((m) => {
                  const selected = selectedUserIds.includes(m.userId);
                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() =>
                        setSelectedUserIds((prev) =>
                          prev.includes(m.userId)
                            ? prev.filter((id) => id !== m.userId)
                            : [...prev, m.userId]
                        )
                      }
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/50'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m.user?.name} src={m.user?.avatarUrl} size="xs" />
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {m.user?.name}
                          </p>
                          <p className="text-[11px] text-slate-400">{m.user?.jobTitle}</p>
                        </div>
                      </div>
                      {selected && (
                        <span className="text-[11px] font-semibold text-indigo-600">Selected</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setNewConvOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingConv} disabled={selectedUserIds.length === 0}>
              Create
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
