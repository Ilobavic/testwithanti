import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AuthLayout } from './AuthLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

const schema = z
  .object({
    token: z.string().min(10, 'Reset token is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your password'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { token: params.get('token') || '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      await api.post('/auth/reset-password', {
        token: values.token,
        password: values.password,
      });
      toast.success('Password updated. Please sign in.');
      navigate('/login');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter a strong new password for your NEXUS account."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        <Input
          label="Reset token"
          placeholder="Paste reset token"
          error={errors.token?.message}
          {...register('token')}
        />

        <Input
          label="New password"
          type="password"
          placeholder="At least 8 characters"
          error={errors.password?.message}
          {...register('password')}
        />

        <Input
          label="Confirm password"
          type="password"
          placeholder="Repeat new password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" className="w-full" loading={isSubmitting}>
          Update password
        </Button>

        <p className="pt-2 text-center text-xs text-slate-500">
          <Link to="/login" className="font-medium text-indigo-600 dark:text-indigo-400">
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
