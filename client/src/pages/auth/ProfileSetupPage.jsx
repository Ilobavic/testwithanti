import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { AuthLayout } from './AuthLayout';
import { Input, Textarea } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

export function ProfileSetupPage() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { user: updated } = await api.put('/auth/profile-setup', {
        name: name.trim() || user?.name,
        jobTitle: jobTitle.trim(),
        bio: bio.trim(),
      });
      setUser(updated);
      toast.success('Profile saved');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthLayout
      title="Complete your profile"
      subtitle="Help your teammates recognize you across projects and tasks."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Input
          label="Role / Job title"
          placeholder="e.g. Product Designer, Full-Stack Engineer"
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
        />
        <Textarea
          label="Short bio"
          placeholder="What are you focusing on?"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
        <div className="flex items-center justify-between gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => navigate('/dashboard')}>
            Skip for now
          </Button>
          <Button type="submit" loading={saving}>
            Continue to workspace
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
