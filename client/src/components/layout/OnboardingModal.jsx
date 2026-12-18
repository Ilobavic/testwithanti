import { useState } from 'react';
import { CheckCircle2, FolderKanban, MessageSquare, Sparkles, Command } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const STEPS = [
  {
    icon: Sparkles,
    title: 'Welcome to NEXUS',
    description:
      'Your unified workspace for planning projects, tracking tasks, collaborating in real time, and monitoring team velocity.',
  },
  {
    icon: FolderKanban,
    title: 'Organize Projects & Tasks',
    description:
      'Switch effortlessly between Kanban drag-and-drop boards, sortable tables, and deadline calendars. Link task dependencies and automate recurring work.',
  },
  {
    icon: MessageSquare,
    title: 'Real-Time Team Collaboration',
    description:
      'Exchange direct or group messages with live WebSocket delivery, manage workspace permissions, and stay informed via instant notifications.',
  },
  {
    icon: Command,
    title: 'Keyboard-First Speed',
    description:
      'Press Ctrl/Cmd + K anytime to open the global command palette, or press ? to view quick navigation shortcuts.',
  },
];

export function OnboardingModal({ open, onClose }) {
  const { setUser } = useAuth();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    setSaving(true);
    try {
      const data = await api.put('/auth/profile-setup', { onboardingDone: true });
      setUser(data.user);
    } catch {
      // still dismiss locally
    } finally {
      setSaving(false);
      onClose();
    }
  };

  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <Modal open={open} onClose={finish} title="Getting Started with NEXUS" size="sm">
      <div className="space-y-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {current.title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {current.description}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {STEPS.map((s, idx) => (
            <div
              key={s.title}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx <= step ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
          <Button variant="ghost" size="sm" onClick={finish} disabled={saving}>
            Skip tour
          </Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" size="sm" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <Button size="sm" onClick={() => setStep((s) => s + 1)}>
                Next
              </Button>
            ) : (
              <Button size="sm" onClick={finish} loading={saving}>
                <CheckCircle2 className="h-4 w-4" />
                Get started
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
