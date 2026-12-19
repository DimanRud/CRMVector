# План построения бэкенда CRM НКО (актуализированный)

> Скорректировано 18.12.2026 по итогам сверки с реальным состоянием проекта.
> Исходный роадмап (другой сессии) нацеливал разработку на Node.js и
> собственную auth-подсистему поверх БД из `E:\Рабочий стол\Проект` — это
> противоречит каркасу репозитория (`backend/pom.xml`: Spring Boot 3.4.1,
> Java 21, Spring Security OAuth2 Resource Server, Flyway, Spring Data JPA,
> MapStruct, SpringDoc, Testcontainers) и заявленному стеку архитектуры
> (Keycloak, модульный монолит Spring Boot). Ниже — план для текущего проекта;
> принципы безопасности исходного роадмапа (RLS как вторая линия, append-only
> журналы, 152-ФЗ, идемпотентность, матрица прав) сохранены.

Ключевой контекст: система хранит данные о тестировании на ВИЧ/гепатит —
**специальная категория персональных данных** (ст. 10 152-ФЗ, врачебная
тайна). Модель угроз строится вокруг утечки этих данных и инсайдеров.

---

## 1. Что уже сделано (фундамент)

- Git-репозиторий `DimanRud/CRMVector`, ветка `feature/warehouse`.
- БД PostgreSQL 17 в Docker: миграции `V1__init.sql`, `V2__domain_schema.sql`,
  `V3__security_hardening.sql` (см. `docs/DATABASE.md`) + демо-сид
  `db/seed/demo_seed.sql` (все варианты статусов/результатов).
- Слой безопасности БД: роли `crm_owner` (владелец) / `crm_app` (подключение
  приложения, без DELETE), RLS на клиентском контуре (11 таблиц, default deny
  через `crm.set_user`), append-only журналы, `sensitive_access_log`,
  частичные уникальные индексы, представления `v_kit_stock`, `v_good_stock`,
  `v_project_summary`.
- `backend/pom.xml` — зависимости собраны; `application.yml` настроен
  (Flyway, datasource через env, issuer Keycloak, actuator).
- Фронтенд: React 19 + TS, работающий на MSW-моках; контракт API —
  `frontend/src/mocks/handlers.ts`, бизнес-правила — `CrmEngine`
  (`frontend/src/mocks/engine.ts`). Это **исполняемая спецификация** бэкенда.

## 2. Целевая архитектура

```
Браузер (React SPA, vite dev-proxy /api → :8080)
   │  HTTPS, JSON, Bearer JWT
   ▼
Spring Boot 3.4 (модульный монолит, домены: client, testing, support,
   task, event, trip, warehouse, worklog, iam, audit, report, fund)
   │  JDBC, одна транзакция на запрос: SELECT crm.set_user(<user id>)
   ▼
PostgreSQL 17 (Docker) — RLS как вторая линия защиты (V3)
```

Принципы: RLS не заменяет проверки в коде — он страхует от ошибок в коде и
прямых подключений к БД. Оба слоя обязательны. Финальные полномочия —
только из БД (`roles.ops`, `field_grants`), JWT Keycloak лишь аутентифицирует.

## 3. Этапы разработки

### Этап 1. Подъём каркаса — ✅ выполнен 18.12.2026

- Разрешение Flyway-истории: чистый старт (`down -v`), роли `crm_owner`/`crm_app`
  созданы заранее вне миграций; Flyway бэкенда применил V1→V2→V3 за 0.3 с
  (`Successfully applied 3 migrations, now at version v3`).
- Бэкенд подключается к БД пользователем `crm_app` (compose env); миграции Flyway —
  отдельной учёткой (`spring.flyway.user`, по умолчанию `crm`).
- `SecurityConfig`: stateless; `app.security.jwt-enabled=false` до подключения
  Keycloak (API открыто, health/swagger — всегда доступны); issuer пустой по умолчанию.
- Сборка без локального JDK: многостадийный `backend/Dockerfile`
  (maven:3.9-eclipse-temurin-21 → eclipse-temurin:21-jre-alpine).
- **Отклонение от плана (зафиксировано):** `ALTER TABLE ... OWNER` внутри миграции
  дедлокнулся с пулом HikariCP («idle in transaction» с ACCESS SHARE) — владение
  таблицами и гранты вынесены в `db/provision/grants_and_ownership.sql`
  (применяется один раз после старта бэкенда).
- Результат: `/actuator/health` → `{"status":"UP"}`, `/api/health` → ok,
  сид переналит, RLS-контроль под `crm_app` подтверждён (default deny, скоупы ролей).

### Этап 2. Keycloak и контекст пользователя — ✅ выполнен 19.12.2026

- **Связка JWT → сотрудник:** `CrmJwtConverter` (модуль `ru.nko.crm.iam`)
  ищет сотрудника по `users.keycloak_sub = jwt.sub`, при первом входе
  связывает по логину (`preferred_username = users.login`, поле
  `keycloak_sub` заполняется автоматически). Отключённый сотрудник → 401.
- **Контекст в транзакциях:** `CrmTemplate.inUserContext(userId, work)` —
  TransactionTemplate + первый шаг `SELECT crm.set_user(?)` (выполняется
  через `PreparedStatement.execute()` — `executeUpdate()` бросает
  PSQLException на VOID-функции). Сервисы обязаны выполнять запросы через
  него.
- **Демо-эндпоинт** `GET /api/me/session` — профиль, проекты, field_grants
  и число видимых клиентов **под RLS**: pm → 20, outreach (весь скоуп) → 23,
  fund → 0. Проверено токенами реального Keycloak.
- Подтверждено: без токена → 401 `{"message":"Требуется авторизация"}`.

Три зафиксированные особенности (учесть при изменениях):
1. `KC_HOSTNAME=http://localhost:8180` — iss в токенах совпадает с адресом
   браузера; бэкенд читает JWKS через `host.docker.internal` и поэтому
   работает в режиме **jwk-set-uri** (issuer-uri не задаётся: пустая строка
   порождает валидатор iss с пустым ожиданием; валидацию iss/aud — этап 7).
2. `spring.flyway.default-schema: public` — иначе Flyway ищет историю
   миграций в схеме `crm` (search_path пользователя crm).
3. `first_login`/смена пароля — required action Keycloak (включить по мере
   появления реальных пользователей); отзыв доступа — `users.active=false`.

- Настроить realm `crm-nko` в сервисе `keycloak` из compose: клиент
  `crm-backend` (confidential), тестовые пользователи, роли realm =
  базовые профили (`outreach`, `coord`, ...) для маршрутизации.
- Связка: `users.keycloak_sub` (V1) → JWT `sub` пользователя Keycloak.
- Конвейер контекста: фильтр аутентификации по `keycloak_sub`; в начале
  каждой транзакции сервисного слоя — `SELECT crm.set_user(:userId)`
  (TransactionTemplate / AOP-обёртка). Без контекста RLS даёт default deny.
- `first_login`: required action `UPDATE_PASSWORD` в Keycloak вместо
  собственного экрана смены пароля.
- Сброс доступа — администратором через отключение `users.active`
  (протокол `manage`-операций в `audit_log`).

### Этап 3. Доменные модули — 12 подэтапов, каждый с критериями готовности

Работаем **строго по одному модулю**: не переходим к следующему, пока текущий
не «зелёный». Для каждого модуля обязательны все пять шагов:

1. **Сервис** — правила 1:1 из `CrmEngine` (engine.ts), все запросы в БД —
   только через `CrmTemplate.inUserContext` (RLS-контекст).
2. **Контроллер** — эндпоинты по `frontend/src/mocks/handlers.ts`; входные DTO
   с whitelist-валидацией; выходные DTO — с фильтрацией полей по
   `field_grants` (аналог `projectClient`/`projectTest`/`projectFollowup`).
3. **Автотесты** — порт соответствующих сценариев из `frontend/src/test/`
   (`engine.test.ts` — 9, `api.test.ts` — 3) на JUnit + Testcontainers
   (PostgreSQL 17, образ уже в кэше Docker; контейнер поднимается один раз
   на модуль 3.1 и переиспользуется).
4. **Ручная проверка токенами** — позитив и негатив (401/403/404/409) минимум
   под двумя ролями (у меня, командой проверок curl; вы — через Swagger UI).
5. **RLS-контроль** — приложение ходит под `crm_app`: попытка достать чужое
   даёт пустоту/404, а не чужие данные.

Порядок модулей (ядро → периферия):

| № | Модуль | Эндпоинты | Правила из движка | Проверка (порт фронтовых тестов / ручное) |
|---|---|---|---|---|
| 3.1 | **Клиенты и анкета** | `/api/clients` (+`/check-uik`, `/:id`, `/bulk-project`) | уникальность УИК (регистронезависимо, уже в БД); обязательность по `field_definitions`; запись по `field_grants`; rehab_squad → учреждение УФИЦ; `support` — только через согласие; фильтры/сортировка/пагинация | «scopes clients…», «enforces global UIK…», API «duplicate UIK → 409»; ручное: психологу вырезаны citizenship/social |
| 3.2 | **Тесты** | `/api/tests` (+`/:id/reveal`) | полномочие `outreach`; клиент в проекте тестирования; комментарий обязателен; маскировка результата без права read; reveal → `sensitive_access_log` + история | «validates tests, requires comment, audits result reveal»; API «psych → 403» |
| 3.3 | **Сопровождение** | `/api/support-cases` (+`/milestones`, `/decision`) | решение accepted/refused/independent; один активный кейс (индекс БД); этапы строго по порядку; риск/завершение — только `pm`; при accepted `planned = +14 дней` | «runs support flow through milestones…» |
| 3.4 | **Задачи** | `/api/tasks` (+comments, assign, complete) | свои/менеджеры; завершение один раз → запись в work_records с идемпотентностью по source | «counts completed tasks once…» (часть задач) |
| 3.5 | **Мероприятия** | `/api/events` | участники без дублей; `count ≥ числа участников`; учреждение обязательно для group/outreach/rehab_group; rehab_group — клиенты отряда + УФИЦ; видимость через `crm.event_visible` | ручное: у Петрова без rehab-скоупа 9 событий вместо 12 |
| 3.6 | **Склад** | `/api/inventory` (supplies, assembly, issues) | полномочие `inventory`; отмена неиспользованной поставки; сборка по рецепту в транзакции с `FOR UPDATE`; выдача не сверх остатка; остатки из `v_kit_stock`/`v_good_stock` | «keeps warehouse stock consistent» (часть склада) |
| 3.7 | **Выезды и расписание** | `/api/trips`, `/api/appointments` | бригада только из аутрич проекта; отчёт → подтверждение → начисление работы; двойное бронирование закрыто индексом `ux_appointments_slot` | «psych notes…» (appointment→consultation); ручное planned→reported→approved |
| 3.8 | **Учёт работ и ставки** | `/api/worklog`, `/api/rates` | полномочия `reports`/`rates`; `source` уникален; сумма фиксируется в момент записи | «counts completed tasks once…» (часть work) |
| 3.9 | **Исправления** | `/api/corrections` | снимок `before_value` в той же транзакции; один pending на поле (индекс); решает только `pm` (и в API, и в RLS); `FOR UPDATE` + сверка before → 409 «создайте новый запрос» | «allows only project manager to approve corrections and rejects stale overwrites» |
| 3.10 | **Отчёты и экспорт** | `/api/reports` (json/csv/xml) | полномочие `reports`; форматы по `serializeReport`; консультации психолога не попадают в выгрузки | «serializes CSV with BOM…», «psych notes не в export» |
| 3.11 | **Администрирование** | `/api/admin` (users, roles, grants, kit-catalog, assets, tokens, audit) | полномочие `admin`; отзыв доступа = `users.active=false`; настройка `field_grants` вступает в силу немедленно | API «switches roles and applies field-level grants»; ручное: `none` → поле исчезает из ответов |
| 3.12 | **Фандрайзинг** | `/api/fund` (leads, donations, campaigns) | полномочие `fund`; изоляция от медицинского контура; получатели рассылки: `consent=true` + email + не `lost` + сегмент | «keeps psychological notes private and gates campaigns by donor consent» (часть fund) |

Веха: после **3.1–3.2** фронтенд может переключиться на живой API для реестра
клиентов (vite-прокси `/api` → 8080, выключение MSW) — решаем по факту
готовности. Дата-зависимые правила («не в будущем», просроченность) пишутся
относительно текущей даты сервера — в движке это `DEMO_TODAY`, на бэкенде —
`LocalDate.now()`.

### Этап 4. Фильтрация полей и валидация

- `FieldGrantService`: проекции DTO по `field_grants` — аналог
  `projectClient/projectTest/projectFollowup` из движка; поле без `read`
  не покидает сервер, без `write` — отклоняется (403).
- Валидация — `jakarta.validation` + whitelist DTO: лишние поля → 400
  (защита от mass assignment).

### Этап 5. Аудит

- Аспект: каждая операция пишет в `audit_log` (actor, role, action, object);
  reveal теста — в `sensitive_access_log`.
- В логи приложения не попадают УИК, результаты, тексты консультаций —
  только идентификаторы записей.
- Envers (уже в pom) — опционально для истории карточки клиента; основной
  пользовательский аудит — явный, как в движке.

### Этап 6. Отчёты, экспорт, интеграции

- Серверные выгрузки форматов фронта; большие — фоново.
- API-токены: scope-ограничения, хэши, отзыв, срок жизни.
- Реальные рассылки — только после отдельного решения (внешний SMTP, очередь).

### Этап 7. Соответствие 152-ФЗ

- Регистрация оператора ПДн, серверы в РФ, TLS/HSTS/CSP.
- Шифрование диска и бэкапов; рассмотреть `pgcrypto` для текстов консультаций.
- Политика обработки ПДн, учёт согласий, сроки хранения.
- Процедура обезличивания/удаления по запросу субъекта — под супервизией
  (DELETE сознательно запрещён прикладной роли).
- Пентест и разбор модели угроз перед запуском.

### Этап 8. Эксплуатация

- `pg_dump` ежедневно + WAL-архив, шифрование, регулярная проверка
  восстановления.
- Мониторинг: actuator health, алерты ошибок БД, метрики pg_stat.
- Staging с обезличенными данными; никогда не копировать прод с реальными УИК.

## 4. Серверный конвейер (требования к каждому запросу)

```
HTTP → JWT (keycloak_sub → users) → открытие транзакции + crm.set_user
     → проверка полномочия (roles.ops через crm.has_op) → валидация whitelist-DTO
     → бизнес-операция (правила CrmEngine) → аудит → фильтрация полей
     по field_grants → ответ
```

- **IDOR**: идентификаторы проверяются выборкой в контексте пользователя;
  RLS вернёт пусто для чужого объекта → **404, а не 403** (не раскрывать
  существование записи).
- **Гонки**: остатки склада, завершение задач, утверждение выездов —
  `SELECT ... FOR UPDATE` в той же транзакции; повторное начисление работы
  блокирует `UNIQUE(source)`.
- **Идемпотентность**: уникальные индексы `uik`, `work_records.source`,
  `ux_corrections_one_pending`, `ux_appointments_slot`, `ux_support_cases_one_active`.
- **Ошибки**: единый формат `{ message }` (как в `ApiExceptionHandler`
  каркаса), без SQL и stack trace наружу; неизвестные → `error_log`.
- **Даты**: `LocalDate`, серверная проверка «не в будущем» в доменном слое;
  на API — строки `yyyy-MM-dd` (jdbc.time_zone уже Europe/Moscow).
- **CSRF**: не применим — авторизация заголовком `Authorization: Bearer`,
  без cookie-сессий (корректировка относительно исходного роадмапа).

## 5. Матрица прав (по CrmEngine, сверено с RLS V3)

| Возможность | outreach | coord | pm | psych | warehouse | director | admin | fund |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| Клиенты (анкета) | RW своих полей* | RW | R | R (4 поля) | — | — | R | — |
| Тесты ВИЧ/гепатит | RW | RW | R | — | — | — | R | — |
| Сопровождение | RW | RW | R + решения | — | — | — | R | — |
| Консультации психолога | — | — | — | RW свои | — | — | — | — |
| Задачи | свои | назначает | назначает | свои | свои | назначает | — | свои |
| Выезды / расписание | отчёт | планирует | — | расписание | — | — | — | — |
| Склад | выдача | — | — | — | RW | — | RW | — |
| Ставки | — | R | — | — | — | RW | R | — |
| Учёт работ / отчёты | свои | проект | проект | — | склад | все | все | — |
| Исправления | создаёт | создаёт | **решает** | — | — | — | R | — |
| Пользователи и роли | — | аутрич-роли | — | — | — | — | RW | — |
| Аудит / просмотры | — | — | просмотры | — | — | — | всё | — |
| Лиды, пожертвования | — | — | — | — | — | — | — | RW |

\* свои поля — по `field_grants` роли (`citizenship`, `district` — read).
Нерушимые границы: решения исправлений — только `pm`; фандрайзер изолирован
от медицинских таблиц (RLS-контур); психолог не видит тесты, чужих
консультаций не видит никто; проектный скоуп — только через `user_projects`
(кроме баз admin/director/warehouse/fund).

## 6. Тестирование

- **Порт фронтовых тестов**: 15 сценариев (`engine.test.ts` — 9,
  `api.test.ts` — 3, `ui.test.tsx` — 3) переводятся на сервисный слой —
  те же правила, те же ожидания.
- **RLS-интеграционные**: Testcontainers PostgreSQL (уже в pom) + подключение
  под `crm_app`: psych не видит `hiv_tests`, fund не видит `clients`,
  default deny без контекста, append-only журналы. Ручной набор проверок —
  в `docs/DATABASE.md` (раздел V3), его оформить как автотест.
- **Сквозные**: поставка → сборка → выдача → остаток; запрос исправления →
  одобрение pm → применение; назначение задачи → выполнение → учёт работы.
- **Контрактные**: springdoc OpenAPI → генерация TS-типов для фронта
  (замена ручных DTO в `types/domain.ts` по мере готовности модулей).

## 7. Открытые решения (зафиксировать до этапа 3)

1. Flyway: чистый том (рекомендуется) vs `baseline-version=3`.
2. Аудит истории карточки: явный `client_history` (как в движке) vs Envers —
   рекомендуется явный, Envers оставить под вопросом.
3. Переключение фронта с MSW: env-флаг в `frontend/src/main.tsx`
   (`import.meta.env.VITE_API`) + proxy `/api` в `vite.config.ts`.

## 8. За рамками первой версии

- WebSocket/реалтайм-обновление списков.
- Мобильное приложение.
- Автоматическая отправка рассылок (этап 6, отдельное решение).
- Самостоятельное восстановление пароля пользователем.
