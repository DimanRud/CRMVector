import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { DEMO_TODAY, fmt } from '@/lib/utils';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';
import { LEAD_STAGES, LEAD_TYPES, ROLE_DEFINITIONS, SKILLS, TASK_TYPES } from '@/mocks/seed';
import { Modal } from './modal';
import { Field, Input, Select, Textarea } from './ui';
import type { Campaign, Consultation, Lead, Project, RoleBase, Trip, UserProfile, WorkKind } from '@/types/domain';

const val = (form: HTMLFormElement, name: string) =>
  (form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null)?.value ?? '';

const checkedValues = (form: HTMLFormElement, name: string) =>
  Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)).map((x) => x.value);

function TaskModal({ ctx }: { ctx: { cid?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const preselected = ctx.cid ? clientsPage?.items.find((c) => c.id === ctx.cid) : undefined;
  return (
    <Modal
      title="Новая задача"
      subtitle="Задача текущего сотрудника."
      submitLabel="Создать задачу"
      onSubmit={async (f) => {
        await api.createTask({
          title: val(f, 'taskTitle'),
          project: val(f, 'taskProject'),
          cid: val(f, 'taskClient') || null,
          type: val(f, 'taskType'),
          due: val(f, 'taskDue'),
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Задача создана' });
      }}
    >
      <Field id="taskTitle" label="Название">
        <Input id="taskTitle" name="taskTitle" required maxLength={200} autoFocus />
      </Field>
      <Field id="taskProject" label="Проект">
        <Select id="taskProject" name="taskProject" defaultValue={preselected?.projects[0]?.code}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="taskClient" label="Клиент" optional>
        <Select id="taskClient" name="taskClient" defaultValue={ctx.cid ?? ''}>
          <option value="">Без клиента</option>
          {clientsPage?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.uik}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="taskType" label="Тип">
        <Select id="taskType" name="taskType">
          {TASK_TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="taskDue" label="Срок">
        <Input id="taskDue" name="taskDue" type="date" defaultValue={DEMO_TODAY} required />
      </Field>
    </Modal>
  );
}

function TaskCommentModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks });
  const task = tasks.find((t) => t.id === ctx.id);
  if (!task) return null;
  return (
    <Modal
      title="Комментарии к задаче"
      subtitle={task.title}
      submitLabel="Добавить комментарий"
      onSubmit={async (f) => {
        await api.commentTask(task.id, val(f, 'taskComment'));
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Комментарий добавлен' });
      }}
    >
      <div className="rounded-lg border border-line p-3">
        {task.comments.length ? (
          task.comments.map((c, i) => (
            <p key={i} className="mb-2 whitespace-pre-wrap last:mb-0">
              {c.text}
              <span className="block text-ink-3 text-[0.75rem]">
                {c.by} · {fmt(c.at)}
              </span>
            </p>
          ))
        ) : (
          <p className="text-ink-3">Комментариев пока нет</p>
        )}
      </div>
      <Field id="taskComment" label="Комментарий для координатора">
        <Textarea id="taskComment" name="taskComment" rows={2} required />
      </Field>
    </Modal>
  );
}

function KitModal({ ctx }: { ctx: { cid?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: kits } = useQuery({ queryKey: ['kits'], queryFn: api.kits });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const preselected = ctx.cid ? clientsPage?.items.find((c) => c.id === ctx.cid) : undefined;
  return (
    <Modal
      title="Выдать набор"
      subtitle="Сохранится получатель и уменьшится доступный остаток."
      submitLabel="Выдать набор"
      onSubmit={async (f) => {
        await api.issueKit({
          cid: val(f, 'kitClient'),
          project: val(f, 'kitProject'),
          kit: val(f, 'kitKind'),
          quantity: Number(val(f, 'kitQuantity')),
          date: val(f, 'kitDate'),
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Набор выдан' });
      }}
    >
      <Field id="kitClient" label="Клиент">
        <Select id="kitClient" name="kitClient" defaultValue={ctx.cid ?? ''}>
          {clientsPage?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.uik}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="kitProject" label="Проект">
        <Select id="kitProject" name="kitProject" defaultValue={preselected?.projects[0]?.code}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="kitKind" label="Набор">
        <Select id="kitKind" name="kitKind">
          {kits?.catalog.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name} · осталось {k.available}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="kitQuantity" label="Количество">
        <Input id="kitQuantity" name="kitQuantity" type="number" min={1} step={1} defaultValue={1} required />
      </Field>
      <Field id="kitDate" label="Дата">
        <Input id="kitDate" name="kitDate" type="date" max={DEMO_TODAY} defaultValue={DEMO_TODAY} required />
      </Field>
    </Modal>
  );
}

function SkillModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: skills = [] } = useQuery({ queryKey: ['skills'], queryFn: api.skills });
  const current = skills.find((s) => s.skill === ctx.id);
  const def = SKILLS.find((s) => s.id === ctx.id);
  if (!def) return null;
  return (
    <Modal
      title="Обновить навык"
      subtitle={def.name}
      onSubmit={async (f) => {
        await api.setSkill(def.id, val(f, 'skillStatus') as never, val(f, 'skillNote'));
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Навык обновлён' });
      }}
    >
      <Field id="skillStatus" label="Самооценка">
        <Select id="skillStatus" name="skillStatus" defaultValue={current?.status ?? 'planned'}>
          <option value="planned">Планирую</option>
          <option value="learning">Изучаю</option>
          <option value="ready">Применяю</option>
        </Select>
      </Field>
      <Field id="skillNote" label="Комментарий" optional>
        <Textarea id="skillNote" name="skillNote" rows={2} defaultValue={current?.note ?? ''} />
      </Field>
    </Modal>
  );
}

function AssignTaskModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  return (
    <Modal
      title="Назначить задачу"
      subtitle="Задача появится у выбранного сотрудника."
      submitLabel="Назначить"
      onSubmit={async (f) => {
        await api.assignTask({
          title: val(f, 'rTitle'),
          project: val(f, 'rProject'),
          assignee: val(f, 'rAssignee'),
          cid: val(f, 'rClient') || null,
          type: val(f, 'rType'),
          due: val(f, 'rDue'),
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Задача назначена' });
      }}
    >
      <Field id="rTitle" label="Название">
        <Input id="rTitle" name="rTitle" required />
      </Field>
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rAssignee" label="Исполнитель">
        <Select id="rAssignee" name="rAssignee">
          {team.map((u) => (
            <option key={u.id} value={u.name}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rClient" label="Клиент" optional>
        <Select id="rClient" name="rClient">
          <option value="">Без клиента</option>
          {clientsPage?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.uik}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rType" label="Тип">
        <Select id="rType" name="rType">
          {TASK_TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rDue" label="Срок">
        <Input id="rDue" name="rDue" type="date" defaultValue={DEMO_TODAY} required />
      </Field>
    </Modal>
  );
}

function EditTaskModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: api.tasks });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team });
  const task = tasks.find((t) => t.id === ctx.id);
  if (!task) return null;
  return (
    <Modal
      title="Изменить задачу"
      subtitle="Можно переназначить или отменить открытую задачу."
      onSubmit={async (f) => {
        await api.updateTask(task.id, {
          title: val(f, 'rTitle'),
          assignee: val(f, 'rAssignee'),
          due: val(f, 'rDue'),
          cancel: val(f, 'rTaskAction') === 'cancel',
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Задача обновлена' });
      }}
    >
      <Field id="rTitle" label="Название">
        <Input id="rTitle" name="rTitle" defaultValue={task.title} required />
      </Field>
      <Field id="rAssignee" label="Исполнитель">
        <Select id="rAssignee" name="rAssignee" defaultValue={task.by}>
          {team.map((u) => (
            <option key={u.id} value={u.name}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rDue" label="Срок">
        <Input id="rDue" name="rDue" type="date" defaultValue={task.due} required />
      </Field>
      <Field id="rTaskAction" label="Действие">
        <Select id="rTaskAction" name="rTaskAction">
          <option value="save">Сохранить изменения</option>
          <option value="cancel">Отменить задачу</option>
        </Select>
      </Field>
    </Modal>
  );
}

function TripModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team });
  const { data: trips = [] } = useQuery({ queryKey: ['role-records', 'trips'], queryFn: () => api.roleRecords<Trip>('trips') });
  const existing = ctx.id ? trips.find((t) => t.id === ctx.id) : undefined;
  const outreach = team.filter((u) => u.role === 'outreach');
  return (
    <Modal
      title="Карточка выезда"
      subtitle="Проект, локация и бригада задаются координатором."
      onSubmit={async (f) => {
        const staff = checkedValues(f, 'rStaff');
        if (!staff.length) throw new Error('Выберите аутрич-сотрудников проекта');
        await api.saveTrip(
          {
            project: val(f, 'rProject'),
            date: val(f, 'rDate'),
            location: val(f, 'rLocation'),
            driver: val(f, 'rDriver'),
            area: val(f, 'rArea'),
            contact: val(f, 'rContact'),
            staff,
          },
          ctx.id,
        );
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Выезд сохранён' });
      }}
    >
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject" defaultValue={existing?.project}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rDate" label="Дата">
        <Input id="rDate" name="rDate" type="date" defaultValue={existing?.date ?? DEMO_TODAY} required />
      </Field>
      <Field id="rLocation" label="Локация">
        <Input id="rLocation" name="rLocation" defaultValue={existing?.location} required />
      </Field>
      <Field id="rDriver" label="Водитель">
        <Input id="rDriver" name="rDriver" defaultValue={existing?.driver} required />
      </Field>
      <Field id="rArea" label="Город или область">
        <Input id="rArea" name="rArea" defaultValue={existing?.area} required />
      </Field>
      <Field id="rContact" label="Контактное лицо" optional>
        <Input id="rContact" name="rContact" defaultValue={existing?.contact} />
      </Field>
      <fieldset>
        <legend className="lbl">Аутрич-сотрудники</legend>
        <div className="flex flex-wrap gap-3">
          {outreach.map((u) => (
            <label key={u.id} className="inline-flex gap-2 items-center">
              <input type="checkbox" className="cb" name="rStaff" value={u.name} defaultChecked={existing?.staff.includes(u.name)} />
              {u.name}
            </label>
          ))}
        </div>
      </fieldset>
    </Modal>
  );
}

function TripReportModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  return (
    <Modal
      title="Отчёт по выезду"
      subtitle="Координатор проверит отчёт перед учётом стоимости."
      submitLabel="Передать на проверку"
      onSubmit={async (f) => {
        await api.reportTrip(ctx.id!, { tests: Number(val(f, 'rTests')), hours: Number(val(f, 'rHours')), note: val(f, 'rNote') });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Отчёт передан координатору' });
      }}
    >
      <Field id="rTests" label="Количество тестов">
        <Input id="rTests" name="rTests" type="number" min={0} step={1} defaultValue={0} required />
      </Field>
      <Field id="rHours" label="Отработано часов">
        <Input id="rHours" name="rHours" type="number" min={0.5} step={0.5} defaultValue={1} required />
      </Field>
      <Field id="rNote" label="Комментарий" optional>
        <Textarea id="rNote" name="rNote" rows={2} />
      </Field>
    </Modal>
  );
}

function TripReviewModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  return (
    <Modal
      title="Проверить выезд"
      subtitle="Стоимость фиксируется после подтверждения отчёта."
      onSubmit={async (f) => {
        await api.reviewTrip(ctx.id!, val(f, 'rDecision') === 'approve', val(f, 'rNote'));
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Выезд проверен' });
      }}
    >
      <Field id="rDecision" label="Решение">
        <Select id="rDecision" name="rDecision">
          <option value="approve">Подтвердить</option>
          <option value="return">Вернуть на доработку</option>
        </Select>
      </Field>
      <Field id="rNote" label="Комментарий">
        <Textarea id="rNote" name="rNote" rows={2} required />
      </Field>
    </Modal>
  );
}

function AppointmentModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  return (
    <Modal
      title="Запланировать событие"
      subtitle="Ответственный увидит событие в своём расписании."
      onSubmit={async (f) => {
        await api.createAppointment({
          title: val(f, 'rTitle'),
          project: val(f, 'rProject'),
          type: val(f, 'rType'),
          assignee: val(f, 'rAssignee'),
          cid: val(f, 'rClient') || null,
          date: val(f, 'rDate'),
          time: val(f, 'rTime'),
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Событие запланировано' });
      }}
    >
      <Field id="rTitle" label="Название">
        <Input id="rTitle" name="rTitle" required />
      </Field>
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rType" label="Тип события">
        <Select id="rType" name="rType">
          <option value="consultation">Консультация</option>
          <option value="group">Группа</option>
          <option value="training">Обучение</option>
          <option value="forum">Форум</option>
          <option value="meeting">Встреча</option>
        </Select>
      </Field>
      <Field id="rAssignee" label="Ответственный">
        <Select id="rAssignee" name="rAssignee">
          {team.map((u) => (
            <option key={u.id} value={u.name}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rClient" label="Клиент" optional>
        <Select id="rClient" name="rClient">
          <option value="">Без клиента</option>
          {clientsPage?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.uik}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rDate" label="Дата">
        <Input id="rDate" name="rDate" type="date" defaultValue={DEMO_TODAY} required />
      </Field>
      <Field id="rTime" label="Время">
        <Input id="rTime" name="rTime" type="time" defaultValue="10:00" required />
      </Field>
    </Modal>
  );
}

function ConsultationModal({ ctx }: { ctx: { id?: string; appointment?: string; cid?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: clientsPage } = useQuery({ queryKey: ['clients', 'all'], queryFn: () => api.clients({ per: 100 }) });
  const { data: consultations = [] } = useQuery({ queryKey: ['role-records', 'consultations'], queryFn: () => api.roleRecords<Consultation>('consultations') });
  const { data: appointments = [] } = useQuery({ queryKey: ['role-records', 'appointments'], queryFn: () => api.roleRecords<import('@/types/domain').Appointment>('appointments') });
  const existing = ctx.id ? consultations.find((c) => c.id === ctx.id) : undefined;
  const appt = ctx.appointment ? appointments.find((a) => a.id === ctx.appointment) : undefined;
  return (
    <Modal
      title="Карточка консультации"
      subtitle="Запись и заметки доступны только этому психологу."
      onSubmit={async (f) => {
        await api.saveConsultation(
          {
            cid: val(f, 'rClient'),
            project: val(f, 'rProject'),
            date: val(f, 'rDate'),
            request: val(f, 'rRequest'),
            diagnostics: val(f, 'rDiagnostics'),
            questionnaires: val(f, 'rQuestionnaires'),
            comment: val(f, 'rComment'),
            score: val(f, 'rScore') === '' ? null : Number(val(f, 'rScore')),
            status: 'completed',
            appointment: ctx.appointment ?? existing?.appointment ?? null,
          },
          ctx.id,
        );
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Консультация сохранена' });
      }}
    >
      <Field id="rClient" label="Клиент (УИК)">
        <Select id="rClient" name="rClient" defaultValue={existing?.cid ?? appt?.cid ?? ctx.cid ?? ''}>
          {clientsPage?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.uik}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject" defaultValue={existing?.project ?? appt?.project}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rDate" label="Дата">
        <Input id="rDate" name="rDate" type="date" max={DEMO_TODAY} defaultValue={existing?.date ?? DEMO_TODAY} required />
      </Field>
      <Field id="rRequest" label="Запрос клиента">
        <Textarea id="rRequest" name="rRequest" rows={2} defaultValue={existing?.request} required />
      </Field>
      <Field id="rDiagnostics" label="Входная диагностика" optional>
        <Textarea id="rDiagnostics" name="rDiagnostics" rows={2} defaultValue={existing?.diagnostics} />
      </Field>
      <Field id="rQuestionnaires" label="Опросники" optional>
        <Textarea id="rQuestionnaires" name="rQuestionnaires" rows={2} defaultValue={existing?.questionnaires} />
      </Field>
      <Field id="rComment" label="Комментарий" optional>
        <Textarea id="rComment" name="rComment" rows={2} defaultValue={existing?.comment} />
      </Field>
      <Field id="rScore" label="Самооценка 0–10 (демо, необязательно)">
        <Input id="rScore" name="rScore" type="number" min={0} max={10} step={1} defaultValue={existing?.score ?? ''} />
      </Field>
    </Modal>
  );
}

function SupplyModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: inv } = useQuery({ queryKey: ['inventory'], queryFn: api.inventory });
  return (
    <Modal
      title="Приём поставки"
      subtitle="Поставка увеличивает доступный остаток."
      submitLabel="Принять"
      onSubmit={async (f) => {
        const [kind, ...rest] = val(f, 'rItem').split(':');
        await api.addSupply({
          kind: kind as 'kit' | 'good',
          item: rest.join(':'),
          quantity: Number(val(f, 'rQuantity')),
          supplier: val(f, 'rSupplier'),
          date: val(f, 'rDate'),
          note: val(f, 'rNote'),
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Поставка принята' });
      }}
    >
      <Field id="rItem" label="Позиция">
        <Select id="rItem" name="rItem">
          {inv?.kits.map((k) => (
            <option key={k.id} value={`kit:${k.id}`}>
              Набор: {k.name}
            </option>
          ))}
          {inv?.goods.map((g) => (
            <option key={g.id} value={`good:${g.id}`}>
              Товар: {g.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rQuantity" label="Количество">
        <Input id="rQuantity" name="rQuantity" type="number" min={1} step={1} defaultValue={1} required />
      </Field>
      <Field id="rSupplier" label="Поставщик">
        <Input id="rSupplier" name="rSupplier" required />
      </Field>
      <Field id="rDate" label="Дата">
        <Input id="rDate" name="rDate" type="date" max={DEMO_TODAY} defaultValue={DEMO_TODAY} required />
      </Field>
      <Field id="rNote" label="Примечание" optional>
        <Textarea id="rNote" name="rNote" rows={2} />
      </Field>
    </Modal>
  );
}

function AssembleModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: inv } = useQuery({ queryKey: ['inventory'], queryFn: api.inventory });
  return (
    <Modal
      title="Собрать наборы"
      subtitle="Проверим наличие всех комплектующих."
      submitLabel="Собрать"
      onSubmit={async (f) => {
        await api.assembleKit(val(f, 'rKit'), Number(val(f, 'rQuantity')));
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Наборы собраны' });
      }}
    >
      <Field id="rKit" label="Набор">
        <Select id="rKit" name="rKit">
          {inv?.recipes.map((r) => (
            <option key={r.kit} value={r.kit}>
              {inv.kits.find((k) => k.id === r.kit)?.name ?? r.kit}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rQuantity" label="Количество наборов">
        <Input id="rQuantity" name="rQuantity" type="number" min={1} step={1} defaultValue={1} required />
      </Field>
    </Modal>
  );
}

function GoodModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  return (
    <Modal
      title="Новый товар"
      subtitle="Нулевой остаток до приёма поставки."
      onSubmit={async (f) => {
        await api.saveGood(val(f, 'rName'), val(f, 'rUnit'));
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Товар добавлен' });
      }}
    >
      <Field id="rName" label="Название">
        <Input id="rName" name="rName" required />
      </Field>
      <Field id="rUnit" label="Единица измерения">
        <Input id="rUnit" name="rUnit" defaultValue="шт." required />
      </Field>
    </Modal>
  );
}

function RateModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  return (
    <Modal
      title="Настроить ставку"
      subtitle="Исторические зафиксированные записи не пересчитываются."
      onSubmit={async (f) => {
        await api.setRate({ project: val(f, 'rProject'), kind: val(f, 'rKind') as WorkKind, rate: Number(val(f, 'rRate')), unit: val(f, 'rUnit') });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Ставка сохранена' });
      }}
    >
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rKind" label="Тип работы">
        <Input id="rKind" name="rKind" defaultValue="trip" placeholder="test, event, followup, task, trip" required />
      </Field>
      <Field id="rRate" label="Ставка, ₽">
        <Input id="rRate" name="rRate" type="number" min={0} step={0.01} defaultValue={500} required />
      </Field>
      <Field id="rUnit" label="Единица">
        <Input id="rUnit" name="rUnit" defaultValue="за час" required />
      </Field>
    </Modal>
  );
}

function LaborModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team });
  const { data: rates = [] } = useQuery({ queryKey: ['rates'], queryFn: api.rates });
  return (
    <Modal
      title="Учесть работу"
      subtitle="Количество умножается на текущую ставку проекта."
      onSubmit={async (f) => {
        await api.addLabor({
          project: val(f, 'rProject'),
          assignee: val(f, 'rAssignee'),
          title: val(f, 'rTitle'),
          kind: val(f, 'rKind') as WorkKind,
          quantity: Number(val(f, 'rQuantity')),
          date: val(f, 'rDate'),
        });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Работа учтена' });
      }}
    >
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rAssignee" label="Исполнитель">
        <Select id="rAssignee" name="rAssignee">
          {team.map((u) => (
            <option key={u.id} value={u.name}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rTitle" label="Наименование работы">
        <Input id="rTitle" name="rTitle" required />
      </Field>
      <Field id="rKind" label="Тип работы">
        <Select id="rKind" name="rKind">
          {[...new Set(rates.map((r) => r.kind))].map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rQuantity" label="Количество">
        <Input id="rQuantity" name="rQuantity" type="number" min={0.01} step={0.01} defaultValue={1} required />
      </Field>
      <Field id="rDate" label="Дата">
        <Input id="rDate" name="rDate" type="date" max={DEMO_TODAY} defaultValue={DEMO_TODAY} required />
      </Field>
    </Modal>
  );
}

function ContactModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  return (
    <Modal
      title="Контакт учреждения"
      subtitle="Рабочие контакты проекта, без клиентских медицинских сведений."
      onSubmit={async (f) => {
        await api.saveContact({ project: val(f, 'rProject'), name: val(f, 'rName'), institution: val(f, 'rInstitution'), phone: val(f, 'rPhone'), note: val(f, 'rNote') });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Контакт добавлен' });
      }}
    >
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rName" label="Контактное лицо">
        <Input id="rName" name="rName" required />
      </Field>
      <Field id="rInstitution" label="Учреждение">
        <Input id="rInstitution" name="rInstitution" required />
      </Field>
      <Field id="rPhone" label="Телефон" optional>
        <Input id="rPhone" name="rPhone" type="tel" />
      </Field>
      <Field id="rNote" label="Примечание" optional>
        <Textarea id="rNote" name="rNote" rows={2} />
      </Field>
    </Modal>
  );
}

function ProjectModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const existing = ctx.id ? projects.find((p) => p.id === ctx.id) : undefined;
  return (
    <Modal
      title="Карточка проекта"
      subtitle="Назначения сотрудников определяют доступ к проекту."
      onSubmit={async (f) => {
        await api.saveProject({ name: val(f, 'rName'), short: val(f, 'rShort'), budget: Number(val(f, 'rBudget')), status: val(f, 'rStatus') as Project['status'] }, ctx.id);
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Проект сохранён' });
      }}
    >
      <Field id="rName" label="Название">
        <Input id="rName" name="rName" defaultValue={existing?.name} required />
      </Field>
      <Field id="rShort" label="Краткое название">
        <Input id="rShort" name="rShort" defaultValue={existing?.short} required />
      </Field>
      <Field id="rBudget" label="Бюджет, ₽">
        <Input id="rBudget" name="rBudget" type="number" min={0} step={0.01} defaultValue={existing?.budget ?? 0} required />
      </Field>
      <Field id="rStatus" label="Статус">
        <Select id="rStatus" name="rStatus" defaultValue={existing?.status ?? 'active'}>
          <option value="active">Активен</option>
          <option value="completed">Завершён</option>
        </Select>
      </Field>
    </Modal>
  );
}

function UserModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const session = useSession((s) => s.session);
  const { data: team = [] } = useQuery({ queryKey: ['team'], queryFn: api.team });
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: roles = [] } = useQuery({ queryKey: ['admin-roles'], queryFn: api.adminRoles, enabled: session?.role.base === 'admin' });
  const existing = ctx.id ? team.find((u) => u.id === ctx.id) : undefined;
  const isAdmin = session?.role.base === 'admin';
  const roleOptions = isAdmin && roles.length ? roles : ROLE_DEFINITIONS.filter((r) => r.id === 'outreach');
  return (
    <Modal
      title="Карточка сотрудника"
      subtitle="Профиль и назначения. В прототипе пароли не создаются."
      onSubmit={async (f) => {
        const projects = checkedValues(f, 'rProjects');
        await api.saveUser({
          id: ctx.id,
          name: val(f, 'rName'),
          login: val(f, 'rLogin'),
          role: val(f, 'rRole'),
          projects,
          phone: val(f, 'rPhone'),
          duties: val(f, 'rDuties'),
          skills: val(f, 'rSkills'),
          active: val(f, 'rActive') === 'yes',
        } as Omit<UserProfile, 'id' | 'firstLogin'> & { id?: string });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Сотрудник сохранён' });
      }}
    >
      <Field id="rName" label="Имя / отображаемое имя">
        <Input id="rName" name="rName" defaultValue={existing?.name} required />
      </Field>
      <Field id="rLogin" label="Логин">
        <Input id="rLogin" name="rLogin" defaultValue={existing?.login} required />
      </Field>
      <Field id="rRole" label="Роль">
        <Select id="rRole" name="rRole" defaultValue={existing?.role ?? 'outreach'}>
          {roleOptions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset>
        <legend className="lbl">Проекты</legend>
        <div className="flex flex-wrap gap-3">
          {projects.map((p) => (
            <label key={p.id} className="flex items-center gap-2">
              <input type="checkbox" className="cb" name="rProjects" value={p.id} defaultChecked={existing?.projects.includes(p.id) ?? true} />
              {p.short}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="rPhone" label="Рабочий телефон" optional>
        <Input id="rPhone" name="rPhone" type="tel" defaultValue={existing?.phone} />
      </Field>
      <Field id="rDuties" label="Обязанности" optional>
        <Textarea id="rDuties" name="rDuties" rows={2} defaultValue={existing?.duties} />
      </Field>
      <Field id="rSkills" label="Навыки" optional>
        <Textarea id="rSkills" name="rSkills" rows={2} defaultValue={existing?.skills} />
      </Field>
      <Field id="rActive" label="Доступ">
        <Select id="rActive" name="rActive" defaultValue={existing?.active === false ? 'no' : 'yes'}>
          <option value="yes">Активен</option>
          <option value="no">Отключён</option>
        </Select>
      </Field>
    </Modal>
  );
}

function RoleModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: roles = [] } = useQuery({ queryKey: ['admin-roles'], queryFn: api.adminRoles });
  const existing = ctx.id ? roles.find((r) => r.id === ctx.id) : undefined;
  return (
    <Modal
      title="Профиль роли"
      subtitle="Базовый профиль задаёт набор экранов; полномочия и поля настраиваются отдельно."
      onSubmit={async (f) => {
        await api.saveRole({ name: val(f, 'rName'), base: val(f, 'rBase') as RoleBase, active: val(f, 'rActive') === 'yes' }, ctx.id);
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Роль сохранена' });
      }}
    >
      <Field id="rName" label="Название роли">
        <Input id="rName" name="rName" defaultValue={existing?.name} required />
      </Field>
      <Field id="rBase" label="Базовый профиль">
        <Select id="rBase" name="rBase" defaultValue={existing?.base ?? 'outreach'}>
          {ROLE_DEFINITIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rActive" label="Статус">
        <Select id="rActive" name="rActive" defaultValue={existing?.active === false ? 'no' : 'yes'}>
          <option value="yes">Активна</option>
          <option value="no">Отключена</option>
        </Select>
      </Field>
    </Modal>
  );
}

function AssetModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const session = useSession((s) => s.session);
  return (
    <Modal
      title="Выдача имущества"
      subtitle="Инвентарный номер должен быть уникальным."
      onSubmit={async (f) => {
        await api.saveAsset({ name: val(f, 'rName'), inventory: val(f, 'rInventory'), user: val(f, 'rUser'), note: val(f, 'rNote') });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Имущество выдано' });
      }}
    >
      <Field id="rName" label="Название">
        <Input id="rName" name="rName" required />
      </Field>
      <Field id="rInventory" label="Инвентарный номер">
        <Input id="rInventory" name="rInventory" required />
      </Field>
      <Field id="rUser" label="Сотрудник">
        <Select id="rUser" name="rUser">
          {session?.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rNote" label="Примечание" optional>
        <Textarea id="rNote" name="rNote" rows={2} />
      </Field>
    </Modal>
  );
}

function TokenModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  return (
    <Modal
      title="Демонстрационный токен"
      subtitle="Локальный идентификатор, не является настоящим API-ключом."
      onSubmit={async (f) => {
        await api.createToken(val(f, 'rName'));
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Токен создан' });
      }}
    >
      <Field id="rName" label="Название">
        <Input id="rName" name="rName" required />
      </Field>
    </Modal>
  );
}

function LeadModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: leads = [] } = useQuery({ queryKey: ['role-records', 'leads'], queryFn: () => api.roleRecords<Lead>('leads') });
  const existing = ctx.id ? leads.find((l) => l.id === ctx.id) : undefined;
  return (
    <Modal
      title="Карточка лида"
      subtitle="Данные фандрайзинга отделены от клиентских и медицинских записей."
      onSubmit={async (f) => {
        const consent = (f.elements.namedItem('rConsent') as HTMLInputElement)?.checked ?? false;
        await api.saveLead(
          {
            name: val(f, 'rName'),
            type: val(f, 'rType') as Lead['type'],
            stage: val(f, 'rStage') as Lead['stage'],
            email: val(f, 'rEmail'),
            phone: val(f, 'rPhone'),
            consent,
            note: val(f, 'rNote'),
          },
          ctx.id,
        );
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Лид сохранён' });
      }}
    >
      <Field id="rName" label="Название / имя">
        <Input id="rName" name="rName" defaultValue={existing?.name} required />
      </Field>
      <Field id="rType" label="Тип лида">
        <Select id="rType" name="rType" defaultValue={existing?.type ?? 'individual'}>
          {LEAD_TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rStage" label="Этап">
        <Select id="rStage" name="rStage" defaultValue={existing?.stage ?? 'new'}>
          {LEAD_STAGES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rEmail" label="Email" optional>
        <Input id="rEmail" name="rEmail" type="email" defaultValue={existing?.email} />
      </Field>
      <Field id="rPhone" label="Телефон" optional>
        <Input id="rPhone" name="rPhone" type="tel" defaultValue={existing?.phone} />
      </Field>
      <label className="inline-flex gap-2 items-center">
        <input type="checkbox" name="rConsent" className="cb" defaultChecked={existing?.consent} />
        Есть согласие на рассылку
      </label>
      <Field id="rNote" label="Примечание" optional>
        <Textarea id="rNote" name="rNote" rows={2} defaultValue={existing?.note} />
      </Field>
    </Modal>
  );
}

function DonationModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: projects = [] } = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const { data: leads = [] } = useQuery({ queryKey: ['role-records', 'leads'], queryFn: () => api.roleRecords<Lead>('leads') });
  return (
    <Modal
      title="Учесть пожертвование"
      subtitle="Запись поступления в разрезе проекта."
      onSubmit={async (f) => {
        await api.addDonation({ lead: val(f, 'rLead'), project: val(f, 'rProject'), amount: Number(val(f, 'rAmount')), date: val(f, 'rDate'), note: val(f, 'rNote') });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Пожертвование учтено' });
      }}
    >
      <Field id="rLead" label="Донор">
        <Select id="rLead" name="rLead">
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rProject" label="Проект">
        <Select id="rProject" name="rProject">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rAmount" label="Сумма, ₽">
        <Input id="rAmount" name="rAmount" type="number" min={0.01} step={0.01} defaultValue={1000} required />
      </Field>
      <Field id="rDate" label="Дата">
        <Input id="rDate" name="rDate" type="date" max={DEMO_TODAY} defaultValue={DEMO_TODAY} required />
      </Field>
      <Field id="rNote" label="Примечание" optional>
        <Textarea id="rNote" name="rNote" rows={2} />
      </Field>
    </Modal>
  );
}

function CampaignModal() {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  return (
    <Modal
      title="Черновик рассылки"
      subtitle="Сохраняется черновик и проверяется аудитория с согласием."
      submitLabel="Сохранить черновик"
      onSubmit={async (f) => {
        await api.saveCampaign({ title: val(f, 'rTitle'), body: val(f, 'rBody'), segment: val(f, 'rSegment') as Campaign['segment'] });
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Черновик сохранён' });
      }}
    >
      <Field id="rTitle" label="Тема">
        <Input id="rTitle" name="rTitle" required />
      </Field>
      <Field id="rSegment" label="Сегмент">
        <Select id="rSegment" name="rSegment">
          <option value="all">Все с согласием</option>
          {LEAD_TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="rBody" label="Текст письма">
        <Textarea id="rBody" name="rBody" rows={3} required />
      </Field>
    </Modal>
  );
}

function CampaignPreviewModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: campaigns = [] } = useQuery({ queryKey: ['role-records', 'campaigns'], queryFn: () => api.roleRecords<Campaign>('campaigns') });
  const { data: recipients = [] } = useQuery({ queryKey: ['campaign-recipients', ctx.id], queryFn: () => api.campaignRecipients(ctx.id!) });
  const campaign = campaigns.find((c) => c.id === ctx.id);
  if (!campaign) return null;
  return (
    <Modal
      title="Предпросмотр рассылки"
      subtitle="Демо-отправка не отправляет писем."
      submitLabel={campaign.status === 'draft' ? 'Зафиксировать демо-отправку' : 'Закрыть'}
      onSubmit={async () => {
        if (campaign.status === 'draft') {
          await api.simulateCampaign(campaign.id);
          qc.invalidateQueries();
          toast({ title: 'Демо-отправка зафиксирована' });
        }
        closeModal();
      }}
    >
      <b>{campaign.title}</b>
      <p className="whitespace-pre-wrap">{campaign.body}</p>
      <p className="text-ink-3">Получателей с согласием: {recipients.length}</p>
      <ul>
        {recipients.map((p) => (
          <li key={p.email}>
            {p.name} · {p.email}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function KitTemplateModal({ ctx }: { ctx: { id?: string } }) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const { data: inv } = useQuery({ queryKey: ['inventory'], queryFn: api.inventory });
  const { data: kitsData } = useQuery({ queryKey: ['kits'], queryFn: api.kits });
  const existing = ctx.id ? kitsData?.catalog.find((k) => k.id === ctx.id) : undefined;
  const recipe = inv?.recipes.find((r) => r.kit === ctx.id);
  return (
    <Modal
      title="Состав набора"
      subtitle="Состав используется при комплектации. Прошлые сборки не пересчитываются."
      onSubmit={async (f) => {
        const parts = (inv?.goods ?? [])
          .map((g) => ({ good: g.id, qty: Number(val(f, `qty_${g.id}`)) || 0 }))
          .filter((p) => p.qty > 0);
        await api.saveKit({ name: val(f, 'rName'), parts }, ctx.id);
        qc.invalidateQueries();
        closeModal();
        toast({ title: 'Состав набора сохранён' });
      }}
    >
      <Field id="rName" label="Название набора">
        <Input id="rName" name="rName" defaultValue={existing?.name} required />
      </Field>
      <fieldset>
        <legend className="lbl">Комплектующие на один набор</legend>
        <div className="flex flex-col gap-3">
          {inv?.goods.map((g) => (
            <label key={g.id} className="flex items-center gap-3">
              <span className="flex-1">
                {g.name} · {g.unit}
              </span>
              <Input className="w-24" type="number" name={`qty_${g.id}`} min={0} step={1} defaultValue={recipe?.parts.find((p) => p.good === g.id)?.qty ?? 0} />
            </label>
          ))}
        </div>
      </fieldset>
    </Modal>
  );
}

export function WorkModals() {
  const modal = useUi((s) => s.modal);
  if (!modal) return null;
  const ctx = modal.ctx;
  switch (modal.kind) {
    case 'task':
      return <TaskModal ctx={ctx} />;
    case 'taskComment':
      return <TaskCommentModal ctx={ctx} />;
    case 'kit':
      return <KitModal ctx={ctx} />;
    case 'skill':
      return <SkillModal ctx={ctx} />;
    case 'assign-task':
      return <AssignTaskModal />;
    case 'edit-task':
      return <EditTaskModal ctx={ctx} />;
    case 'trip':
      return <TripModal ctx={ctx} />;
    case 'trip-report':
      return <TripReportModal ctx={ctx} />;
    case 'trip-review':
      return <TripReviewModal ctx={ctx} />;
    case 'appointment':
      return <AppointmentModal />;
    case 'consultation':
      return <ConsultationModal ctx={ctx} />;
    case 'supply':
      return <SupplyModal />;
    case 'assemble':
      return <AssembleModal />;
    case 'good':
      return <GoodModal />;
    case 'rate':
      return <RateModal />;
    case 'labor':
      return <LaborModal />;
    case 'contact':
      return <ContactModal />;
    case 'project':
      return <ProjectModal ctx={ctx} />;
    case 'user':
      return <UserModal ctx={ctx} />;
    case 'role':
      return <RoleModal ctx={ctx} />;
    case 'asset':
      return <AssetModal />;
    case 'token':
      return <TokenModal />;
    case 'lead':
      return <LeadModal ctx={ctx} />;
    case 'donation':
      return <DonationModal />;
    case 'campaign':
      return <CampaignModal />;
    case 'campaign-preview':
      return <CampaignPreviewModal ctx={ctx} />;
    case 'kit-template':
      return <KitTemplateModal ctx={ctx} />;
    default:
      return null;
  }
}
