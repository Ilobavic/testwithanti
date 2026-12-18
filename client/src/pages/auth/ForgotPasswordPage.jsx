import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../services/api';
import { AuthLayout } from './AuthLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

const schema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export function ForgotPasswordPage() {
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (values) => {
    setError('');
    setMessage('');
    setDevToken('');
    try {
      const res = await api.post('/auth/forgot-password', values);
      setMessage(res.message);
      if (res.devResetToken) setDevToken(res.devResetToken);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your account email and we will generate a reset link."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}
        {message && (
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            <p>{message}</p>
            {devToken && (
              <p>
                Local dev reset link:{' '}
                <Link
                  to={`/reset-password?token=${encodeURIComponent(devToken)}`}
                  className="font-semibold underline"
                >
                  Open password reset page
                </Link>
              </p>
            )}
          </div>
        )}

        <Input
          label="Email address"
          type="email"
          placeholder="you@company.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <Button type="submit" className="w-full" loading={isSubmitting}>
          Send reset link
        </Button>

        <p className="pt-2 text-center text-xs text-slate-500">
          Remembered your password?{' '}
          <Link to="/login" className="font-medium text-indigo-600 dark:text-indigo-400">
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
