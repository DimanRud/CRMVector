import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Lock, TriangleAlert } from 'lucide-react';
import { ApiError, isMock } from '@/lib/api';
import { roleHome } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import logoUrl from '@/assets/logo.png';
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
  const [authError, setAuthError] = useState('');
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    // живой демо-режим: подставляем демо-учётку Keycloak (см. keycloak/realm-crm-nko.json)
    defaultValues: isMock
      ? { login: '', password: '' }
      : { login: 'demo.outreach', password: 'demo-password-123' },
  });

  const clearErrors = () => {
    if (authError) setAuthError('');
    if (serverError) setServerError('');
  };

  const onSubmit = handleSubmit(async (values) => {
    clearErrors();
    try {
      const session = await login(values.login, values.password);
      qc.clear();
      navigate({ to: roleHome(session.role.base) as never, replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setAuthError('Неверный пароль');
      } else {
        setServerError((e as Error).message || 'Ошибка сервера. Попробуйте позже.');
      }
    }
  });

  return (
    <div className="min-h-dvh grid place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[24rem]">
        {serverError && (
          <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border-2 border-bad bg-bad-soft p-4 text-bad shadow-pop animate-pop">
            <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[1.0625rem] font-semibold leading-6">Ошибка сервера</div>
              <p className="mt-1 break-words text-[0.9375rem] font-medium leading-6">{serverError}</p>
            </div>
          </div>
        )}
        <div className="flex items-center gap-3 mb-5">
          <img src={logoUrl} alt="Логотип VektorLiveCRM" className="h-10 w-auto object-contain" />
          <div className="font-semibold text-[1.0625rem]">VektorLiveCRM</div>
        </div>
        <form className="section p-6 flex flex-col gap-4 shadow-xs" onSubmit={onSubmit} noValidate>
          <div>
            <h1 className="text-[1.25rem] font-semibold tracking-[-0.01em]">Вход в систему</h1>
            <p className="mt-1 text-ink-3 text-[0.75rem]">Введите учётные данные сотрудника</p>
          </div>
          <Field id="login" label="Логин" error={errors.login?.message}>
            <Input id="login" type="text" autoComplete="username" autoFocus placeholder="Логин" {...register('login', { onChange: clearErrors })} />
          </Field>
          <Field id="password" label="Пароль" error={errors.password?.message ?? (authError || undefined)}>
            <Input id="password" type="password" autoComplete="current-password" placeholder="Пароль" {...register('password', { onChange: clearErrors })} />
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
