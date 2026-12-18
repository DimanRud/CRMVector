# База данных CRM для НКО

PostgreSQL 17 (Docker, `docker-compose.yml`, сервис `postgres`).
База `crm_nko`, пользователь `crm`. Миграции — Flyway (`backend/src/main/resources/db/migration`),
демо-данные — `backend/src/main/resources/db/seed/demo_seed.sql` (не миграция, наполняется вручную).

Точка отсчёта дат в демо-данных — `DEMO_TODAY` фронтенда = 2026-10-13.
Все календарные даты хранятся как `DATE` (на API передаются строками `yyyy-MM-dd`, без часовых поясов).

> **Порты:** compose-файл публикует PostgreSQL на `127.0.0.1:5433` (5432 занят локальным
> Postgres Windows). Если порт занят другим контейнером, запустите одноразовый:
> `docker run -d --name crmvector-pg -p 127.0.0.1:5434:5432 -v crmvector_postgres_data:/var/lib/postgresql/data postgres:17-alpine`

## Слои схемы

### 1. Справочники и доступ (ядро безопасности)

| Таблица | Назначение |
|---|---|
| `institutions` | Учреждения (УФИЦ / ИК / ЛИУ / другое) |
| `projects` | Проекты фонда (`active` / `completed` / `archived`) |
| `roles` | Роли: базовый профиль + массивы `pages` (разделы) и `ops` (операции) |
| `users` | Сотрудники (привязка к Keycloak — `keycloak_sub`) |
| `user_projects` | Назначение сотрудников на проекты = проектный скоуп |
| `field_definitions` | Реестр полей анкеты клиента (тип, обязательность, опции, порядок) |
| `field_grants` | Попольные права: `(роль, форма, поле) → read/write`; уровень `none` — отсутствие строки |

### 2. Клиентская база

| Таблица | Назначение |
|---|---|
| `clients` | Карточка клиента: типизированные колонки + `extra` (jsonb) для дополнительных полей |
| `client_projects` | Участие в проектах: `enrolled` / `excluded` |
| `client_history` | Лента событий по клиенту |
| `hiv_tests` | Тесты ВИЧ/гепатит С: вид, результат (`negative`/`positive`/`invalid`), повторность, оконный период |
| `events` + `event_participants` | Мероприятия 6 типов + состав участников |
| `follow_ups` | Контакты сопровождения |
| `support_cases` + `support_case_stages` | Случаи сопровождения: решение, статус, этапы (5 шагов в фиксированном порядке) |
| `correction_requests` | Запросы на исправление данных (согласование руководителем проекта) |

### 3. Операционная деятельность

| Таблица | Назначение |
|---|---|
| `tasks` + `task_comments` | Задачи сотрудников |
| `trips` + `trip_staff` | Выезды: план → отчёт → утверждение |
| `appointments` | Расписание (защита от двойной записи — частичный уникальный индекс) |
| `consultations` | Консультации психолога (оценка 0–10 или `NULL`) |

### 4. Склад

| Таблица | Назначение |
|---|---|
| `goods` | Товары (комплектующие) с начальным остатком |
| `kit_definitions` | Наборы с базовым остатком |
| `kit_recipe_items` | Рецепт: товары и количество на один набор |
| `goods_moves` | Движения товаров: `+` поставка, `−` списание на сборку; `cancelled` — отмена |
| `kit_receipts` | Поступления наборов (поставка или сборка) |
| `assemblies` | Факты сборки наборов |
| `kit_issues` | Выдача наборов клиентам |

Остатки считаются формулами (как в `CrmEngine` фронтенда):
`good_stock = initial_stock + Σ goods_moves.quantity (не cancelled)`;
`kit_stock = base_stock + Σ kit_receipts.quantity (не cancelled) − Σ kit_issues.quantity`.

### 5. Учёт работ и ставки

| Таблица | Назначение |
|---|---|
| `work_records` | Выполненная работа (не наполняется демо-данными) |
| `rate_plans` | Ставки оплаты по проектам и видам работ |

### 6. Администрирование и фандрайзинг

`institution_contacts`, `assets`, `api_tokens`, `error_log`, `leads`, `donations`, `campaigns`, `audit_log`.

## Модель доступа (три уровня)

1. **RBAC** — `roles.pages` / `roles.ops`: какие разделы видит роль и какие операции может выполнять.
2. **Проектный скоуп** — `user_projects`: клиенты, тесты, контакты видны только в назначенных
   проектах; архивные проекты исключаются из скоупа всех ролей.
3. **Попольные права** — `field_grants`: поле без права `read` вырезается из ответа API на сервере,
   а не скрывается в интерфейсе.

Подробная матрица области видимости роли `outreach` — в разделе «Область видимости аутрич-сотрудника» ниже.
Контроль доступа на уровне строк (RLS) — в разделе «Слой безопасности (V3)».

## Слой безопасности (V3, миграция `V3__security_hardening.sql`)

### Роли PostgreSQL

| Роль | Назначение |
|---|---|
| `crm` | суперпользователь контейнера: миграции, обслуживание, загрузка сида |
| `crm_owner` | NOLOGIN, владелец таблиц и функций — обходит RLS (обслуживание, definer-представления) |
| `crm_app` | LOGIN — подключение бэкенда; RLS применяется, DELETE не выдан |

Роли создаются один раз **вне миграций** (`CREATE ROLE` нельзя в транзакции):

```sql
CREATE ROLE crm_owner NOLOGIN;
CREATE ROLE crm_app LOGIN PASSWORD 'crm_app_password';
```

### Контекст запроса

Каждый запрос API выполняется в транзакции с контекстом пользователя:

```sql
BEGIN;
SELECT crm.set_user('<uuid пользователя>');   -- SET LOCAL crm.user_id
-- запросы: политики RLS сами ограничат строки
COMMIT;
```

Без контекста действует **default deny** (проверено: `SELECT count(*) FROM clients` под `crm_app`
без `set_user` возвращает 0). Функции схемы `crm` (`current_user_id`, `current_base`, `has_op`,
`is_clinical`, `is_manager`, `in_scope`, `client_visible`, `event_visible`) — `SECURITY DEFINER`
владельца `crm_owner`: читают служебные таблицы в обход RLS (иначе рекурсия политик),
а права на строки по-прежнему определяются контекстом `crm.user_id`.

### RLS: клиентский контур (11 таблиц, 23 политики)

`clients`, `client_projects`, `hiv_tests`, `follow_ups`, `support_cases`, `support_case_stages`,
`events`, `event_participants`, `consultations`, `correction_requests`, `client_history`,
`sensitive_access_log`. Правила повторяют `CrmEngine`:

- клиент виден клинической роли при наличии неисключённого проекта в области (`client_visible`);
- психолог не видит тесты; консультации видит только автор-психолог;
- решения по исправлениям — только базовая роль `pm`;
- мероприятия — свои либо без участников вне области (`event_visible`).

Проверено под `crm_app`: Тестова 23/23/12 (клиенты/тесты/мероприятия), Петров 20/20/9
(нет rehab-скоупа; своё мероприятие видит), психолог 0 тестов и 3 свои консультации,
`v_project_summary` пуст для аутрич и содержит 2 проекта для pm.

### Целостность

- **Append-only журналы** (`audit_log`, `client_history`, `sensitive_access_log`, `error_log`):
  триггер запрещает UPDATE/DELETE прикладной роли + у `crm_app` нет гранта DELETE.
  `sensitive_access_log` — журнал просмотров результатов тестов (152-ФЗ);
  чтение — `pm`/`admin`, запись — клинические роли о себе.
- **Частичные уникальные индексы**: один активный случай сопровождения на клиента,
  один ожидающий запрос исправления на поле записи.
- **Служебные колонки**: `clients.created_by`, `updated_at` (+триггер) у `users`, `clients`,
  `tasks`, `consultations`; `appointments.appt_time` — тип `TIME`.
- **Представления**: `v_kit_stock`, `v_good_stock` (остатки), `v_project_summary`
  (агрегаты для `coord`/`pm`/`director`/`admin`/`fund`).

## Область видимости аутрич-сотрудника (outreach)

Разрешённые разделы (`roles.pages`): моя работа, клиенты, мероприятия, тесты, сопровождение,
учреждения, задачи, наборы, выполненная работа, навыки, исправления, мои выезды, расписание.
Операции (`roles.ops`): `outreach` (клиенты/тесты/контакты/наборы/случаи), `tasks`, `skills`.

### Что видно

| Данные | Правило видимости |
|---|---|
| Клиенты | Только состоящие в его проектах (`user_projects`) и не исключённые из них. Полностью исключённые клиенты скрыты |
| Тесты | Только клиентов из его скоупа, только если проект `hiv_testing` доступен |
| Мероприятия | С участниками только из его клиентов; `rehab_group` — только при доступе к `rehab_squad`; свои мероприятия без участников |
| Сопровождение | Контакты и случаи только своих клиентов, только при доступе к `support` |
| Задачи | Свои задачи (созданные или назначенные) в его проектах |
| Наборы | Каталог полностью; выдачи — только свои (либо все, если роль из `MANAGER_BASES`) |
| Навыки | Только свои |
| Выезды | Только где он в составе (`trip_staff`) |
| Расписание | События, где он исполнитель |

### Что НЕ видно и НЕ доступно

| Данные/действие | Причина |
|---|---|
| Консультации психолога | Раздел `consultations` только для роли `psych` |
| Склад, поставки, сборка | Операция `inventory` только для `warehouse`/`admin` |
| Команда и сотрудники | `getTeam` только для `coord/pm/director/admin` |
| Аналитика по проектам | `projectSummary` без `outreach` |
| Ставки и учёт чужой работы | `reports`/`rates`/`labor` — управленческие операции |
| Лиды, пожертвования, рассылки | Только для `fund` |
| Журнал аудита, имущество, токены, ошибки | Только для `admin` |
| Решения по исправлениям и сопровождению | Операция `review` закреплена за `pm` |
| Контакты учреждений | Операция `contacts` — `coord/pm/admin` |
| Имена сотрудников в подстановках | Формы выездов требуют аутрич-профиль исполнителя |

### Попольные права аутрич-сотрудника

Форма `client`: запись — `gender`, `age`, `social`, `region`, `pav`, `phone`, `locality`, `channel`, `note`;
только чтение — `citizenship`, `district`. Форма `hiv_test`: запись `result` и `comment`.
Форма `follow_up`: запись `consent` и `result`.

## Пересоздание демо-базы

```bash
docker compose down -v          # удалить данные
docker compose up -d postgres   # создать заново
# роли создаются один раз вне миграций (см. «Слой безопасности (V3)»)
docker exec -i $(docker ps -qf name=postgres) psql -U crm -d crm_nko -c "CREATE ROLE crm_owner NOLOGIN" -c "CREATE ROLE crm_app LOGIN PASSWORD 'crm_app_password'"
# миграции + сид
cat backend/src/main/resources/db/migration/V1__init.sql \
    backend/src/main/resources/db/migration/V2__domain_schema.sql \
    backend/src/main/resources/db/migration/V3__security_hardening.sql \
    backend/src/main/resources/db/seed/demo_seed.sql \
  | docker exec -i $(docker ps -qf name=postgres) psql -U crm -d crm_nko
```

> Нюанс Flyway: миграции здесь применены вручную, поэтому при первом запуске бэкенда
> с Flyway нужно либо очистить том и дать Flyway применить V1–V3 самостоятельно
> (роли `crm_owner`/`crm_app` должны существовать заранее), либо использовать
> `baseline-on-migrate` с `baseline-version = 3`. Подключение бэкенда — пользователем
> `crm_app` (RLS); `DB_USER`/`DB_PASSWORD` в compose позже меняются на него.
