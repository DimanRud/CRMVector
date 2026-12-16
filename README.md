# CRM для НКО

Проект CRM для НКО (аутрич, тестирование на ВИЧ/гепатит С, сопровождение, реабилитация), реализованный по архитектуре из `TECH_STACK.md` и дизайн-системе прототипа.

## Структура

- `frontend/` — React 19 + TypeScript (strict) + Vite, Tailwind CSS, Radix UI, TanStack Query / Router / Table, Zustand, React Hook Form + Zod, MSW.
- `backend/` — Spring Boot 3 (Java 21), Spring Security, Spring Data JPA, Flyway (`V1__init.sql`, `V2__auth_heshe.sql`), OpenAPI.
- `docker-compose.yml` — PostgreSQL 17 (БД `vecl0026`), backend и frontend (Nginx); Keycloak 26 вынесен в опциональный профиль `keycloak`.
- `TECH_STACK.md` — описание стека, бизнес-правил, REST API и этапов разработки.
- `DEVELOPMENT_LOG.md` — журнал проделанной работы, архитектурные решения, решённые проблемы и результаты проверок.
- `GIT_GUIDE.md` — правила работы с Git, публикация на GitHub и инструкция по веткам и Pull Request для сотрудников.

## Вход и ролевые страницы

- Стартовая страница `/` — экран входа (логин, пароль, кнопка «Войти»).
- Учётные данные хранятся в таблице `heshe` (поля `"usID"` и `"prID"`, миграция `V2__auth_heshe.sql`, демо-справочник `frontend/src/mocks/credentials.ts`):

| Роль | Логин | Пароль | URL-префикс |
|---|---|---|---|
| Суперадминистратор | `admin` | `admin` | `/admin` |
| Директор | `diradmin` | `diradmin` | `/director` |
| Аутрич-сотрудник | `atradmin` | `atradmin` | `/outreach` |
| Координатор | `crdadmin` | `crdadmin` | `/coord` |
| Руководитель проекта | `rukadmin` | `rukadmin` | `/pm` |
| Психолог | `psyadmin` | `psyadmin` | `/psych` |
| Склад | `skladmin` | `skladmin` | `/warehouse` |
| Фандрайзер | `fndadmin` | `fndadmin` | `/fund` |

- Каждая роль вынесена в отдельный модуль страниц `frontend/src/pages/roles/`.
- Доступ по URL строго защищён: без активной сессии любой защищённый адрес перенаправляет на `/`, а при обращении к чужому ролевому префиксу — на домашнюю страницу своей роли. Переключение ролей через интерфейс и API (`/api/me/switch-role`, `/api/me/switch-user`) отключено.

## Быстрый запуск фронтенда

Для работы фронтенда не требуется Java или Docker: в dev-режиме запросы `/api/*` (включая `/api/auth/login`) обслуживает типизированный mock-сервер MSW с теми же учётными данными `admin` / `admin`.

```sh
cd frontend
npm install
npm run dev
```

Открыть: http://localhost:5173 (или http://127.0.0.1:5173) и войти с логином `admin` и паролем `admin`. Если страница была открыта до обновления кода, перезапустите `npm run dev` и обновите вкладку браузера (Ctrl+F5), чтобы перерегистрировался демо-обработчик MSW.

## Проверки фронтенда

```sh
cd frontend
npm run typecheck   # проверка TypeScript (strict)
npm test            # Vitest: модульные, API (MSW) и UI-тесты
npm run build       # production-сборка в frontend/dist
npm run lint        # Biome
```

## Запуск полного окружения (когда установлены Docker и Java)

Все сервисы в контейнерах (PostgreSQL создаст БД `vecl0026`, Flyway применит `V1__init.sql` и `V2__auth_heshe.sql`):

```sh
docker compose up --build
```

Или только база данных + локальный запуск backend:

```sh
docker compose up -d postgres
cd backend && ./mvnw spring-boot:run
```

Бэкенд будет доступен на `:8080`, фронтенд в контейнере — на `:5173`. Проверка учётных данных выполняется через `POST /api/auth/login` по таблице `heshe` в PostgreSQL.

Примечание: на текущей машине разработки отсутствуют Java, Maven, Docker и PostgreSQL, поэтому backend подготовлен в виде исходников, JPA-сущностей и миграций, но локально не компилировался и живая БД здесь не запускалась. Фронтенд проверен автотестами и в браузере через MSW.

## Публикация на GitHub Pages

- Адрес опубликованного приложения и страницы входа: **https://dimanrud.github.io/CRMVector/#/**
- Workflow `.github/workflows/deploy-pages.yml` автоматически собирает фронтенд (`VITE_ENABLE_MSW=true`, `base=/CRMVector/`) и публикует `frontend/dist` при пуше в ветки `main` или `feature/warehouse` (а также вручную через **Actions → Deploy to GitHub Pages → Run workflow**).
- **Первичная настройка на GitHub:** откройте репозиторий **Settings → Pages → Build and deployment → Source** и выберите **GitHub Actions**.
- На GitHub Pages работает только фронтенд с демо-режимом MSW (без живого бэкенда и PostgreSQL). Локальная сборка с теми же параметрами: `VITE_ENABLE_MSW=true npm run build`.
