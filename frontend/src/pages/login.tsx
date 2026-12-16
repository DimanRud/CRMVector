import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Lock } from 'lucide-react';
import { roleHome } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { Button, Field, Input } from '@/components/ui';

const loginSchema = z.object({
  login: z.string().trim().min(1, 'Введите логин'),
  password: z.string().min(1, 'Введите пароль'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const login = useSession((s) => s.login);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { login: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError('');
    try {
      const session = await login(values.login, values.password);
      qc.clear();
      navigate({ to: roleHome(session.role.base) as never, replace: true });
    } catch (e) {
      setError((e as Error).message || 'Не удалось войти');
    }
  });

  return (
    <div className="min-h-dvh grid place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[24rem]">
        <div className="flex items-center gap-3 mb-5">
          <div className="grid place-items-center w-10 h-10 rounded-lg bg-ink text-surface text-[0.9375rem] font-semibold">Н</div>
          <div className="leading-tight">
            <div className="font-semibold text-[1rem]">Фонд «Пример»</div>
            <div className="text-ink-3 text-[0.75rem]">CRM для НКО</div>
          </div>
        </div>
        <form className="section p-6 flex flex-col gap-4 shadow-xs" onSubmit={onSubmit} noValidate>
          <div>
            <h1 className="text-[1.25rem] font-semibold tracking-[-0.01em]">Вход в систему</h1>
            <p className="mt-1 text-ink-3 text-[0.75rem]">Введите учётные данные сотрудника</p>
          </div>
          <Field id="login" label="Логин" error={errors.login?.message}>
            <Input id="login" type="text" autoComplete="username" autoFocus placeholder="Логин" {...register('login', { onChange: () => error && setError('') })} />
          </Field>
          <Field id="password" label="Пароль" error={errors.password?.message ?? (error || undefined)}>
            <Input id="password" type="password" autoComplete="current-password" placeholder="Пароль" {...register('password', { onChange: () => error && setError('') })} />
          </Field>
          <Button type="submit" variant="dark" className="w-full h-9" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Войти
          </Button>
          <p className="flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
            <Lock className="w-3.5 h-3.5" />
            Доступ к разделам строго ограничен ролью сотрудника
          </p>
        </form>
      </div>
    </div>
  );
}
