import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { api } from '@/lib/api';
import { addDaysIso, DEMO_TODAY, fmt, money } from '@/lib/utils';
import { useRolePath } from '@/lib/role-path';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { EVENT_TYPES, FU_RESULTS, FU_TYPES, INSTITUTIONS, INST_REQUIRED, INST_TYPE, STAGES, TEST_KINDS, TEST_RESULTS, TOPICS } from '@/mocks/seed';
import { Modal } from './modal';
import { Button, Field, Input, Pill, Select, Textarea, WrapTable } from './ui';
import type { CorrectionRequest, CrmEvent, FieldDefinition } from '@/types/domain';

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries();
}

function DynamicFieldControl({
  field,
  value,
  onChange,
  error,
}: {
  field: FieldDefinition;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const name = field.extra ? `extra_${field.key}` : field.key;
  return (
    <Field id={name} label={field.label} optional={!field.required} error={error}>
      {field.options ? (
        <Select id={name} name={name} value={value} onChange={(e) => onChange(e.target.value)} required={field.required}>
          <option value="">Не указано</option>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      ) : field.type === 'textarea' ? (
        <Textarea id={name} name={name} rows={2} maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} required={field.required} />
      ) : (
        <Input
          id={name}
          name={name}
          type={field.type}
          min={field.min}
          max={field.max}
          maxLength={2000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
        />
      )}
    </Field>
  );
}

const clientSchema = z.object({
  uik: z
    .string()
    .trim()
    .min(1, 'Введите УИК.')
    .regex(/^[^<>"'&]+$/, 'УИК содержит недопустимые символы.'),
  inst: z.string().optional(),
  enrolled: z.string().min(1, 'Укажите дату включения').refine((v) => v <= DEMO_TODAY, 'Дата не может быть в будущем.'),
});

type ClientFormValues = z.infer<typeof clientSchema> & Record<string, string | undefined>;

function ClientModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const can = useSession((s) => s.can);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const rp = useRolePath();
  const { data: fields = [] } = useQuery({ queryKey: ['fields'], queryFn: api.fields });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [uikStatus, setUikStatus] = useState<'idle' | 'checking' | 'free' | 'duplicate'>('idle');
  const [inst, setInst] = useState('');

  const writableFields = useMemo(() => fields.filter((f) => can('client', f.key, 'write')), [fields, can]);
  const schema = useMemo(() => {
    let s = clientSchema;
    for (const f of writableFields) {
      if (f.required) s = s.extend({ [f.key]: z.string().trim().min(1, 'Обязательное поле') }) as never;
    }
    return s;
  }, [writableFields]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { uik: '', inst: '', enrolled: DEMO_TODAY },
  });

  const uik = watch('uik');
  useEffect(() => {
    const trimmed = (uik ?? '').trim();
    if (!trimmed || /[<>"'&]/.test(trimmed)) {
      setUikStatus('idle');
      return;
    }
    setUikStatus('checking');
    const timer = setTimeout(() => {
      api
        .checkUik(trimmed)
        .then((r) => setUikStatus(r.duplicate ? 'duplicate' : 'free'))
        .catch(() => setUikStatus('idle'));
    }, 250);
    return () => clearTimeout(timer);
  }, [uik]);

  const rehab = selectedProjects.includes('rehab_squad');
  useEffect(() => {
    if (rehab && !inst) {
      const ufic = institutions.find((i) => i.type === 'ufic');
      if (ufic) {
        setInst(ufic.id);
        setValue('inst', ufic.id);
      }
    }
  }, [rehab, inst, institutions, setValue]);

  const onSubmit = async (values: ClientFormValues) => {
    if (selectedProjects.length === 0) {
      toast({ title: 'Выберите хотя бы один проект', tone: 'bad' });
      return;
    }
    if (uikStatus === 'duplicate') {
      toast({ title: 'Такой УИК уже используется. Проверьте данные.', tone: 'bad' });
      return;
    }
    if (rehab && institutions.find((i) => i.id === inst)?.type !== 'ufic') {
      toast({ title: 'Для реабилитационного отряда выберите УФИЦ.', tone: 'bad' });
      return;
    }
    const payload: Record<string, unknown> = {
      uik: values.uik.trim(),
      inst: inst || null,
      created: DEMO_TODAY,
      projects: selectedProjects.map((code) => ({ code, enrolled: values.enrolled, excluded: null })),
      extra: {},
    };
    for (const f of writableFields) {
      const raw = values[f.extra ? `extra_${f.key}` : f.key];
      if (raw === undefined || raw === '') continue;
      if (f.extra) (payload.extra as Record<string, string>)[f.key] = raw;
      else payload[f.key] = f.type === 'number' ? Number(raw) : raw;
    }
    const created = await api.createClient(payload as never);
    invalidateAll(qc);
    closeModal();
    toast({ title: `Клиент ${created.uik} создан`, sub: selectedProjects.join(', ') });
    navigate({ to: rp('/clients') as never });
  };

  return (
    <Modal
      title="Новый клиент"
      subtitle="Обязательны УИК и хотя бы один проект. Остальное заполняйте, если клиент сообщил."
      submitLabel={isSubmitting ? 'Создаём…' : 'Создать клиента'}
      note="Создание записывается в журнал"
      onSubmit={async () => {
        await handleSubmit(onSubmit)();
      }}
    >
      <div className="flex flex-col gap-5">
        <Field id="uik" label="УИК" error={errors.uik?.message} help="Имя клиента не вводится. Проверка УИК выполняется по всей базе.">
          <div className="relative">
            <Input id="uik" className="font-mono pr-24" autoFocus autoComplete="off" spellCheck={false} {...register('uik')} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[0.75rem] font-medium">
              {uikStatus === 'free' && (
                <span className="inline-flex items-center gap-1 text-ok">
                  <Check className="w-3.5 h-3.5" />
                  Свободен
                </span>
              )}
              {uikStatus === 'duplicate' && <span className="text-bad">Занят</span>}
            </span>
          </div>
        </Field>

        <div className="grid sm:grid-cols-2 gap-4">
          {writableFields.map((f) => (
            <DynamicFieldControl
              key={f.key}
              field={f}
              value={(watch(f.extra ? `extra_${f.key}` : f.key) as string) ?? ''}
              onChange={(v) => setValue(f.extra ? `extra_${f.key}` : f.key, v)}
            />
          ))}
        </div>

        <div className="h-px bg-line" />
        <div className="fld">
          <span className="lbl">Проекты</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Проекты">
            {projects.map((p) => (
              <label key={p.id} className="relative">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={selectedProjects.includes(p.id)}
                  onChange={(e) =>
                    setSelectedProjects((prev) => (e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)))
                  }
                />
                <span className="inline-flex items-center gap-2 h-8 px-3 rounded-lg border border-line-strong bg-surface font-medium text-ink-2 cursor-pointer select-none transition peer-checked:border-ink peer-checked:bg-sunken peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                  <i className="w-2 h-2 rounded-[0.1875rem]" style={{ background: p.color }} />
                  {p.name}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field id="inst" label="Учреждение" optional={!rehab} error={errors.inst?.message}>
            <Select
              id="inst"
              value={inst}
              onChange={(e) => {
                setInst(e.target.value);
                setValue('inst', e.target.value);
              }}
            >
              <option value="">Без учреждения</option>
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="enrolled" label="Дата включения в проект" error={errors.enrolled?.message}>
            <Input id="enrolled" type="date" max={DEMO_TODAY} {...register('enrolled')} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function EventModal({ ctx }: { ctx: { cid?: string; id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const session = useSession((s) => s.session);
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const { data: users = [] } = useQuery({ queryKey: ['session-users'], queryFn: () => Promise.resolve(session?.users ?? []) });
  const clients = clientsPage?.items ?? [];
  const preselected = ctx.cid ? clients.find((c) => c.id === ctx.cid) : undefined;
  const [type, setType] = useState<CrmEvent['type']>(preselected?.projects.some((p) => p.code === 'rehab_squad' && !p.excluded) ? 'rehab_group' : 'consultation');
  const [date, setDate] = useState(DEMO_TODAY);
  const [inst, setInst] = useState(preselected?.inst ?? '');
  const [topic, setTopic] = useState(TOPICS[0]!);
  const [staff, setStaff] = useState(session?.user.name ?? '');
  const [count, setCount] = useState('');
  const [comment, setComment] = useState('');
  const [uikInput, setUikInput] = useState('');
  const [parts, setParts] = useState<{ cid: string; transferred: boolean }[]>(
    preselected ? [{ cid: preselected.id, transferred: true }] : [],
  );
  const [error, setError] = useState('');

  const rehab = type === 'rehab_group';
  const showCount = ['lecture', 'group', 'outreach'].includes(type);

  const addParticipant = () => {
    const v = uikInput.trim().toLowerCase();
    if (!v) return;
    const c = clients.find((x) => x.uik.toLowerCase() === v);
    if (!c) return setError('Клиент с таким УИК не найден. Сначала создайте его карточку.');
    if (parts.some((p) => p.cid === c.id)) return setError('Этот клиент уже в списке.');
    if (rehab && !c.projects.some((p) => p.code === 'rehab_squad' && !p.excluded))
      return setError('В реабилитационную группу добавляются клиенты реабилитационного отряда.');
    setError('');
    setParts((prev) => [...prev, { cid: c.id, transferred: true }]);
    setUikInput('');
  };

  return (
    <Modal
      title={ctx.cid ? `Новая запись: ${preselected?.uik ?? ''}` : 'Новое мероприятие'}
      subtitle="Проект, дата, сотрудник, учреждение и тема фиксируются в каждой записи."
      submitLabel="Сохранить запись"
      onSubmit={async () => {
        if (INST_REQUIRED.includes(type) && !inst) throw new Error('Для выездов и групп учреждение обязательно.');
        const total = Math.max(Number(count) || 0, parts.length);
        if (total < 1) throw new Error('Добавьте хотя бы одного участника.');
        if (date > DEMO_TODAY) throw new Error('Дата не может быть в будущем.');
        await api.createEvent({
          type,
          date,
          staff,
          inst: inst || null,
          topic,
          comment,
          count: total,
          pav: rehab ? 'rehab' : 'none',
          participants: parts.map((p) => ({
            cid: p.cid,
            inst: clients.find((c) => c.id === p.cid)?.inst ?? null,
            transferred: rehab ? p.transferred : false,
          })),
        });
        invalidateAll(qc);
        closeModal();
        toast({ title: `${EVENT_TYPES[type]?.label}: запись сохранена`, sub: fmt(date) });
      }}
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field id="etype" label="Тип">
          <Select id="etype" value={type} onChange={(e) => setType(e.target.value as CrmEvent['type'])}>
            {Object.entries(EVENT_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="edate" label="Дата проведения">
          <Input id="edate" type="date" max={DEMO_TODAY} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field id="einst" label="Учреждение" optional={!INST_REQUIRED.includes(type)}>
          <Select id="einst" value={inst} onChange={(e) => setInst(e.target.value)}>
            <option value="">Не указано</option>
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="etopic" label="Тема">
          <Select id="etopic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {TOPICS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field id="estaff" label="Проводил">
          <Select id="estaff" value={staff} onChange={(e) => setStaff(e.target.value)}>
            {users.map((u) => (
              <option key={u.id} value={u.name}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        {showCount && (
          <Field id="ecount" label="Всего участников" optional help="Для лекций: вместе со слушателями без карточки.">
            <Input id="ecount" type="number" min={0} value={count} onChange={(e) => setCount(e.target.value)} />
          </Field>
        )}
      </div>
      <div className="fld">
        <div className="flex items-center justify-between mb-1.5">
          <span className="lbl mb-0">Участники</span>
          <span className="text-[0.75rem] text-ink-3">{parts.length > 0 && `${parts.length} чел.`}</span>
        </div>
        <div className="flex gap-2">
          <Input className="font-mono" list="uiks" placeholder="УИК участника" value={uikInput} onChange={(e) => setUikInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addParticipant())} />
          <datalist id="uiks">
            {clients.map((c) => (
              <option key={c.id} value={c.uik} />
            ))}
          </datalist>
          <Button onClick={addParticipant}>Добавить</Button>
        </div>
        <ul className="mt-2 rounded-lg border border-line divide-y divide-line empty:hidden">
          {parts.map((p, i) => {
            const c = clients.find((x) => x.id === p.cid);
            return (
              <li key={p.cid} className="flex items-center gap-3 px-3 h-10">
                <span className="font-mono font-medium">{c?.uik}</span>
                {rehab && (
                  <label className="ml-auto inline-flex items-center gap-2 text-ink-2 cursor-pointer">
                    Вывезен
                    <input
                      type="checkbox"
                      className="cb"
                      checked={p.transferred}
                      onChange={(e) => setParts((prev) => prev.map((x, j) => (j === i ? { ...x, transferred: e.target.checked } : x)))}
                    />
                  </label>
                )}
                <Button variant="icon-ghost" className={rehab ? 'w-7 h-7' : 'w-7 h-7 ml-auto'} onClick={() => setParts((prev) => prev.filter((_, j) => j !== i))} aria-label="Убрать">
                  <X className="w-3.5 h-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
        {error && <p className="mt-1.5 text-[0.75rem] text-bad">{error}</p>}
      </div>
      <Field id="ecomment" label="Комментарий" optional>
        <Textarea id="ecomment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
    </Modal>
  );
}

function TestModal({ ctx }: { ctx: { cid?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const openModal = useUi((s) => s.openModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const session = useSession((s) => s.session);
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: institutions = [] } = useQuery({ queryKey: ['institutions'], queryFn: api.institutions });
  const { data: cases = [] } = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const clients = clientsPage?.items ?? [];
  const preselected = ctx.cid ? clients.find((c) => c.id === ctx.cid) : undefined;
  const [kind, setKind] = useState<'hiv' | 'hcv'>('hiv');
  const [uik, setUik] = useState(preselected?.uik ?? '');
  const [by, setBy] = useState(session?.user.name ?? '');
  const [date, setDate] = useState(DEMO_TODAY);
  const [result, setResult] = useState('');
  const [comment, setComment] = useState('');
  const [inst, setInst] = useState(preselected?.inst ?? '');
  const [repeat, setRepeat] = useState(false);
  const [windowPeriod, setWindowPeriod] = useState(false);

  return (
    <Modal
      title="Внести тест"
      subtitle="Обязательно: кто провёл, дата, УИК, результат и комментарий."
      width="sm:max-w-[35rem]"
      submitLabel="Сохранить тест"
      note="Результат будет скрыт в карточке"
      onSubmit={async () => {
        const c = clients.find((x) => x.uik.toLowerCase() === uik.trim().toLowerCase());
        if (!c) throw new Error('Клиент не найден. Сначала создайте карточку.');
        if (!c.projects.some((p) => p.code === 'hiv_testing' && !p.excluded)) throw new Error('Клиент не в проекте тестирования.');
        if (!result) throw new Error('Выберите результат.');
        if (!comment.trim()) throw new Error('Добавьте комментарий.');
        const saved = await api.createTest({ cid: c.id, kind, date, by, inst: inst || null, result: result as never, repeat, window: windowPeriod, comment });
        invalidateAll(qc);
        closeModal();
        toast({ title: `Тест на ${kind === 'hiv' ? 'ВИЧ' : 'гепатит С'} сохранён`, sub: `${c.uik} · результат скрыт` });
        if (result === 'positive' && session?.projects.includes('support') && !cases.some((r) => r.cid === c.id && r.status === 'active')) {
          setTimeout(() => openModal('supportDecision', { cid: c.id, testId: saved.id }), 200);
        }
      }}
    >
      <Field id="kind" label="Тест">
        <div className="seg w-full sm:w-auto" role="radiogroup" aria-label="Вид теста">
          {Object.entries(TEST_KINDS).map(([k, l]) => (
            <label key={k} className="relative flex-1 sm:flex-none">
              <input type="radio" name="kind" className="peer sr-only" checked={kind === k} onChange={() => setKind(k as 'hiv' | 'hcv')} />
              <span className="flex h-7 items-center justify-center px-3 rounded-md text-ink-2 font-medium cursor-pointer peer-checked:bg-surface peer-checked:text-ink peer-checked:shadow-xs peer-checked:ring-1 peer-checked:ring-line">{l}</span>
            </label>
          ))}
        </div>
      </Field>
      <Field id="tuik" label="УИК">
        <Input id="tuik" className="font-mono" list="test-uiks" readOnly={!!ctx.cid} value={uik} onChange={(e) => setUik(e.target.value)} required />
        <datalist id="test-uiks">
          {clients.map((c) => (
            <option key={c.id} value={c.uik} />
          ))}
        </datalist>
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field id="tby" label="Кто провёл">
          <Select id="tby" value={by} onChange={(e) => setBy(e.target.value)}>
            {session?.users.map((u) => (
              <option key={u.id} value={u.name}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="tdate" label="Дата">
          <Input id="tdate" type="date" max={DEMO_TODAY} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </div>
      <Field id="result" label="Результат">
        <div className="seg w-full sm:w-auto" role="radiogroup" aria-label="Результат">
          {Object.entries(TEST_RESULTS).map(([k, [l]]) => (
            <label key={k} className="relative flex-1 sm:flex-none">
              <input type="radio" name="result" className="peer sr-only" checked={result === k} onChange={() => setResult(k)} />
              <span className="flex h-7 items-center justify-center px-3 rounded-md text-ink-2 font-medium cursor-pointer peer-checked:bg-surface peer-checked:text-ink peer-checked:shadow-xs peer-checked:ring-1 peer-checked:ring-line">{l}</span>
            </label>
          ))}
        </div>
      </Field>
      <Field id="tcomment" label="Комментарий" help="Добавьте комментарий к тестированию.">
        <Textarea id="tcomment" rows={2} required value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <Field id="tinst" label="Место проведения" optional>
        <Select id="tinst" value={inst} onChange={(e) => setInst(e.target.value)}>
          <option value="">Не указано</option>
          {institutions.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="cb" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
          Повторно в проекте
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="cb" checked={windowPeriod} onChange={(e) => setWindowPeriod(e.target.checked)} />
          Возможен период окна
        </label>
      </div>
    </Modal>
  );
}

function FollowupModal({ ctx }: { ctx: { cid?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['client', ctx.cid], queryFn: () => api.client(ctx.cid!), enabled: !!ctx.cid });
  const [date, setDate] = useState(DEMO_TODAY);
  const [type, setType] = useState(FU_TYPES[1]!);
  const [result, setResult] = useState(FU_RESULTS[0]!);
  const [next, setNext] = useState(addDaysIso(DEMO_TODAY, 14));
  const [consent, setConsent] = useState(true);
  const [comment, setComment] = useState('');

  return (
    <Modal
      title={`Контакт: ${data?.client.uik ?? ''}`}
      subtitle="Запись в листе сопровождения."
      width="sm:max-w-[35rem]"
      submitLabel="Сохранить контакт"
      onSubmit={async () => {
        if (!consent) throw new Error('Отметьте согласие или не сохраняйте контакт.');
        if (date > DEMO_TODAY) throw new Error('Дата не может быть в будущем.');
        if (next && next < date) throw new Error('Следующий контакт не раньше текущего.');
        await api.createFollowup({ cid: ctx.cid!, date, type, result, consent, comment }, next || null);
        invalidateAll(qc);
        closeModal();
        toast({ title: 'Контакт сохранён', sub: next ? `следующий ${fmt(next)}` : data?.client.uik });
      }}
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field id="fdate" label="Дата контакта">
          <Input id="fdate" type="date" max={DEMO_TODAY} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field id="ftype" label="Тип">
          <div className="seg w-full" role="radiogroup" aria-label="Тип контакта">
            {FU_TYPES.map((t) => (
              <label key={t} className="relative flex-1">
                <input type="radio" className="peer sr-only" checked={type === t} onChange={() => setType(t)} />
                <span className="flex h-7 items-center justify-center px-3 rounded-md text-ink-2 font-medium cursor-pointer peer-checked:bg-surface peer-checked:text-ink peer-checked:shadow-xs peer-checked:ring-1 peer-checked:ring-line">{t}</span>
              </label>
            ))}
          </div>
        </Field>
        <Field id="fresult" label="Результат">
          <Select id="fresult" value={result} onChange={(e) => setResult(e.target.value)}>
            {FU_RESULTS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <Field id="fnext" label="Следующий контакт" optional>
          <Input id="fnext" type="date" min={date} value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </div>
      <label className="flex items-start gap-3 rounded-lg border border-line p-3 cursor-pointer has-[:checked]:border-ink has-[:checked]:bg-sunken">
        <input type="checkbox" className="cb mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          <span className="block font-medium">Согласие на сопровождение получено</span>
          <span className="block text-[0.75rem] text-ink-3">Без согласия запись сохранить нельзя.</span>
        </span>
      </label>
      <Field id="fcomment" label="Комментарий" optional>
        <Textarea id="fcomment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
    </Modal>
  );
}

function SupportDecisionModal({ ctx }: { ctx: { cid?: string; testId?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['client', ctx.cid], queryFn: () => api.client(ctx.cid!), enabled: !!ctx.cid });
  const [decision, setDecision] = useState<'accepted' | 'independent' | 'refused'>('accepted');
  const [date, setDate] = useState(DEMO_TODAY);
  const [note, setNote] = useState('');

  return (
    <Modal
      title="Предложить сопровождение"
      subtitle={`${data?.client.uik ?? ''} · решение клиента фиксируется отдельно.`}
      submitLabel="Зафиксировать решение"
      onSubmit={async () => {
        await api.supportDecision({ cid: ctx.cid!, testId: ctx.testId, decision, date, note });
        invalidateAll(qc);
        closeModal();
        toast({ title: decision === 'accepted' ? 'Начато сопровождение' : 'Решение сохранено' });
      }}
    >
      <Field id="supportDecision" label="Решение">
        <Select id="supportDecision" value={decision} onChange={(e) => setDecision(e.target.value as never)}>
          <option value="accepted">Согласен на сопровождение</option>
          <option value="independent">Обратится самостоятельно</option>
          <option value="refused">Отказался от сопровождения</option>
        </Select>
      </Field>
      <Field id="supportDate" label="Дата">
        <Input id="supportDate" type="date" max={DEMO_TODAY} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <Field id="supportNote" label="Комментарий" optional>
        <Textarea id="supportNote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}

function MilestoneModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: cases = [] } = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const current = cases.find((c) => c.id === ctx.id);
  const next = STAGES[current?.stages.length ?? 0];
  const [date, setDate] = useState(DEMO_TODAY);
  if (!current || !next) return null;
  return (
    <Modal
      title="Этап сопровождения"
      subtitle={next[1]}
      onSubmit={async () => {
        await api.addMilestone(current.id, next[0], date);
        invalidateAll(qc);
        closeModal();
        toast({ title: 'Этап сохранён' });
      }}
    >
      <Field id="milestoneDate" label="Дата этапа">
        <Input id="milestoneDate" type="date" min={current.stages.at(-1)?.date} max={DEMO_TODAY} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
    </Modal>
  );
}

function CaseReviewModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: cases = [] } = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const current = cases.find((c) => c.id === ctx.id);
  const [decision, setDecision] = useState<'risk' | 'closed'>('risk');
  if (!current) return null;
  return (
    <Modal
      title="Решение руководителя"
      subtitle={`Пройдено этапов: ${current.stages.length} из ${STAGES.length}`}
      onSubmit={async () => {
        await api.reviewCase(current.id, decision);
        invalidateAll(qc);
        closeModal();
        toast({ title: 'Решение сохранено' });
      }}
    >
      <Field id="caseDecision" label="Решение">
        <Select id="caseDecision" value={decision} onChange={(e) => setDecision(e.target.value as never)}>
          <option value="risk">Отметить риск и продолжить контакт</option>
          {current.stages.length === STAGES.length && <option value="closed">Завершить сопровождение</option>}
        </Select>
      </Field>
    </Modal>
  );
}

const correctionFieldLabel = (key: string) =>
  ({ uik: 'УИК', date: 'Дата', result: 'Результат', comment: 'Комментарий', topic: 'Тема' })[key] ?? key;

function CorrectionModal({ ctx }: { ctx: { cid?: string; entity?: CorrectionRequest['entity']; targetId?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const can = useSession((s) => s.can);
  const { data: fields = [] } = useQuery({ queryKey: ['fields'], queryFn: api.fields });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: api.events });
  const { data: tests = [] } = useQuery({ queryKey: ['tests', 'all'], queryFn: () => api.tests() });
  const { data: followups = [] } = useQuery({ queryKey: ['followups'], queryFn: api.followups });

  const targets = useMemo(() => {
    const list: { key: string; entity: CorrectionRequest['entity']; id: string; label: string; record: Record<string, unknown> }[] = [];
    for (const c of clientsPage?.items ?? []) {
      if (!ctx.cid || c.id === ctx.cid) list.push({ key: `client:${c.id}`, entity: 'client', id: c.id, label: `${c.uik} · анкета`, record: c as unknown as Record<string, unknown> });
    }
    for (const t of tests) {
      if (!ctx.cid || t.cid === ctx.cid) list.push({ key: `test:${t.id}`, entity: 'test', id: t.id, label: `Тест ${fmt(t.date)}`, record: t as unknown as Record<string, unknown> });
    }
    for (const f of followups) {
      if (!ctx.cid || f.cid === ctx.cid) list.push({ key: `followup:${f.id}`, entity: 'followup', id: f.id, label: `Контакт ${fmt(f.date)}`, record: f as unknown as Record<string, unknown> });
    }
    for (const e of events) {
      if (!ctx.cid || e.participants.some((p) => p.cid === ctx.cid)) list.push({ key: `event:${e.id}`, entity: 'event', id: e.id, label: `Мероприятие ${fmt(e.date)}`, record: e as unknown as Record<string, unknown> });
    }
    return list;
  }, [clientsPage, tests, followups, events, ctx.cid]);

  const initialTarget = targets.find((t) => t.entity === ctx.entity && t.id === ctx.targetId) ?? targets[0];
  const [targetKey, setTargetKey] = useState(initialTarget?.key ?? '');
  const target = targets.find((t) => t.key === targetKey) ?? initialTarget;

  const fieldOptions = useMemo(() => {
    if (!target) return [];
    if (target.entity === 'client') return [{ value: 'uik', label: 'УИК' }, ...fields.filter((f) => can('client', f.key)).map((f) => ({ value: f.key, label: f.label }))];
    if (target.entity === 'test') return [{ value: 'date', label: 'Дата' }, ...(can('hiv_test', 'result') ? [{ value: 'result', label: 'Результат' }] : []), ...(can('hiv_test', 'comment') ? [{ value: 'comment', label: 'Комментарий' }] : [])];
    if (target.entity === 'followup') return [{ value: 'date', label: 'Дата' }, ...(can('follow_up', 'result') ? [{ value: 'result', label: 'Результат' }] : []), { value: 'comment', label: 'Комментарий' }];
    return [{ value: 'date', label: 'Дата' }, { value: 'topic', label: 'Тема' }, { value: 'comment', label: 'Комментарий' }];
  }, [target, fields, can]);

  const [fieldKey, setFieldKey] = useState(fieldOptions[0]?.value ?? '');
  const activeField = fieldOptions.some((f) => f.value === fieldKey) ? fieldKey : fieldOptions[0]?.value ?? '';
  const fieldDef = fields.find((f) => f.key === activeField);
  const currentValue = target
    ? target.entity === 'client' && fieldDef?.extra
      ? ((target.record.extra as Record<string, string>)?.[activeField] ?? '')
      : String(target.record[activeField] ?? '')
    : '';
  const [newValue, setNewValue] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const effectiveValue = newValue ?? currentValue;

  const enumOptions =
    activeField === 'result'
      ? target?.entity === 'test'
        ? Object.entries(TEST_RESULTS).map(([value, [label]]) => ({ value, label }))
        : FU_RESULTS.map((r) => ({ value: r, label: r }))
      : fieldDef?.options;

  return (
    <Modal
      title="Запрос исправления"
      subtitle="Изменение применит руководитель проекта после рассмотрения."
      submitLabel="Отправить руководителю"
      onSubmit={async () => {
        if (!target) throw new Error('Нет доступных записей');
        if (!reason.trim()) throw new Error('Укажите причину');
        await api.requestCorrection({ entity: target.entity, targetId: target.id, field: activeField, value: effectiveValue, reason });
        invalidateAll(qc);
        closeModal();
        toast({ title: 'Запрос отправлен руководителю' });
      }}
    >
      <Field id="correctionTarget" label="Запись">
        <Select
          id="correctionTarget"
          value={target?.key ?? ''}
          onChange={(e) => {
            setTargetKey(e.target.value);
            setNewValue(null);
          }}
        >
          {targets.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="correctionField" label="Поле">
        <Select id="correctionField" value={activeField} onChange={(e) => { setFieldKey(e.target.value); setNewValue(null); }}>
          {fieldOptions.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <p className="text-ink-3 mb-3">Сейчас: {currentValue || 'Не указано'}</p>
        <Field id="correctionValue" label="Новое значение">
          {enumOptions ? (
            <Select id="correctionValue" value={effectiveValue} onChange={(e) => setNewValue(e.target.value)}>
              {enumOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          ) : activeField === 'date' ? (
            <Input id="correctionValue" type="date" max={DEMO_TODAY} value={effectiveValue.slice(0, 10)} onChange={(e) => setNewValue(e.target.value)} required />
          ) : activeField === 'age' ? (
            <Input id="correctionValue" type="number" min={0} max={120} value={effectiveValue} onChange={(e) => setNewValue(e.target.value)} />
          ) : (
            <Textarea id="correctionValue" rows={2} required={activeField === 'uik' || (target?.entity === 'test' && activeField === 'comment')} value={effectiveValue} onChange={(e) => setNewValue(e.target.value)} />
          )}
        </Field>
      </div>
      <Field id="correctionReason" label="Причина исправления">
        <Textarea id="correctionReason" rows={2} required value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function ReviewCorrectionModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: corrections = [] } = useQuery({ queryKey: ['corrections'], queryFn: api.corrections });
  const q = corrections.find((c) => c.id === ctx.id);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [note, setNote] = useState('');
  if (!q) return null;
  return (
    <Modal
      title="Решение по исправлению"
      subtitle={`${correctionFieldLabel(q.field)}: ${String(q.before ?? '—')} → ${String(q.value ?? '—')}`}
      submitLabel="Зафиксировать решение"
      onSubmit={async () => {
        await api.decideCorrection(q.id, decision, note);
        invalidateAll(qc);
        closeModal();
        toast({ title: 'Решение сохранено' });
      }}
    >
      <p className="text-ink-3">Причина: {q.reason}</p>
      <Field id="reviewDecision" label="Решение">
        <Select id="reviewDecision" value={decision} onChange={(e) => setDecision(e.target.value as never)}>
          <option value="approved">Одобрить</option>
          <option value="rejected">Отклонить</option>
        </Select>
      </Field>
      <Field id="reviewNote" label="Комментарий решения">
        <Textarea id="reviewNote" rows={2} required value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}

function GrantsModal() {
  const session = useSession((s) => s.session);
  const { data: fields = [] } = useQuery({ queryKey: ['fields'], queryFn: api.fields });
  if (!session) return null;
  const rows = [
    ...fields.map((f) => ({ form: 'Карточка клиента', label: f.label, level: session.grants.client?.[f.key] })),
    { form: 'Тестирование', label: 'Результат теста', level: session.grants.hiv_test?.result },
    { form: 'Тестирование', label: 'Комментарий теста', level: session.grants.hiv_test?.comment },
    { form: 'Сопровождение', label: 'Согласие', level: session.grants.follow_up?.consent },
    { form: 'Сопровождение', label: 'Результат контакта', level: session.grants.follow_up?.result },
  ].filter((r) => r.level === 'read' || r.level === 'write');

  return (
    <Modal title="Мой доступ к полям" subtitle={`${session.role.name} · поля без доступа не перечислены`} width="sm:max-w-[32.5rem]" hideFooter>
      <WrapTable>
        <thead>
          <tr>
            <th className="th">Раздел</th>
            <th className="th">Поле</th>
            <th className="th">Доступ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.form + r.label}>
              <td className="td text-ink-3">{r.form}</td>
              <td className="td">{r.label}</td>
              <td className="td">{r.level === 'write' ? <Pill label="Изменение" tone="ok" dot={false} /> : <Pill label="Просмотр" dot={false} />}</td>
            </tr>
          ))}
        </tbody>
      </WrapTable>
    </Modal>
  );
}

function ProfileModal() {
  const session = useSession((s) => s.session);
  const logout = useSession((s) => s.logout);
  const closeModal = useUi((s) => s.closeModal);
  const navigate = useNavigate();
  const qc = useQueryClient();
  if (!session) return null;
  return (
    <Modal
      title="Профиль сотрудника"
      subtitle="Текущая учётная запись и роль."
      submitLabel="Выйти из аккаунта"
      onSubmit={async () => {
        await logout();
        qc.clear();
        closeModal();
        navigate({ to: '/' as never, replace: true });
      }}
    >
      <div className="flex flex-col gap-3">
        <Field id="profileName" label="Сотрудник">
          <Input id="profileName" value={session.user.name} readOnly />
        </Field>
        <Field id="profileLogin" label="Логин">
          <Input id="profileLogin" value={session.user.login} readOnly />
        </Field>
        <Field id="profileRole" label="Роль">
          <Input id="profileRole" value={session.role.name} readOnly />
        </Field>
      </div>
    </Modal>
  );
}

function ExportModal({ ctx }: { ctx: { format?: 'json' | 'csv' | 'xml' } }) {
  const format = ctx.format ?? 'json';
  const { data, isLoading } = useQuery({ queryKey: ['export', format], queryFn: () => api.exportReport(format) });
  const url = useMemo(() => (data ? URL.createObjectURL(new Blob([data.content], { type: data.mime })) : ''), [data]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return (
    <Modal title="Готовый отчёт" subtitle={`CRM-report.${format}`} hideFooter>
      {isLoading ? (
        <p className="text-ink-3">Формируем отчёт…</p>
      ) : (
        <>
          <Field id="exportPreview" label="Содержимое файла">
            <Textarea id="exportPreview" className="font-mono text-[0.6875rem]" rows={12} readOnly value={data?.content ?? ''} />
          </Field>
          <div className="flex justify-end">
            <a className="btn btn-dark" href={url} download={`CRM-report.${format}`}>
              Скачать файл
            </a>
          </div>
        </>
      )}
    </Modal>
  );
}

export function CoreModals() {
  const modal = useUi((s) => s.modal);
  if (!modal) return null;
  switch (modal.kind) {
    case 'client':
      return <ClientModal />;
    case 'event':
      return <EventModal ctx={modal.ctx} />;
    case 'test':
      return <TestModal ctx={modal.ctx} />;
    case 'followup':
      return <FollowupModal ctx={modal.ctx} />;
    case 'supportDecision':
      return <SupportDecisionModal ctx={modal.ctx} />;
    case 'milestone':
      return <MilestoneModal ctx={modal.ctx} />;
    case 'caseReview':
      return <CaseReviewModal ctx={modal.ctx} />;
    case 'correction':
      return <CorrectionModal ctx={modal.ctx} />;
    case 'reviewCorrection':
      return <ReviewCorrectionModal ctx={modal.ctx} />;
    case 'grants':
      return <GrantsModal />;
    case 'profile':
      return <ProfileModal />;
    case 'export':
      return <ExportModal ctx={modal.ctx} />;
    default:
      return null;
  }
}

export function institutionTypeLabel(id?: string | null) {
  const inst = INSTITUTIONS.find((i) => i.id === id);
  return inst ? INST_TYPE[inst.type] : '';
}

export function moneyLabel(n: number) {
  return money(n);
}

export function BackLink() {
  const rp = useRolePath();
  return (
    <Link to={rp('/clients') as never} className="btn btn-icon btn-ghost -ml-2">
      ←
    </Link>
  );
}
