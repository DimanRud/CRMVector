# CRM для НКО

Проект CRM для НКО (аутрич, тестирование на ВИЧ/гепатит С, сопровождение, реабилитация), реализованный по архитектуре из `TECH_STACK.md` и дизайн-системе прототипа.

## Структура

- `frontend/` — React 19 + TypeScript (strict) + Vite, Tailwind CSS, Radix UI, TanStack Query / Router / Table, Zustand, React Hook Form + Zod, MSW.
- `backend/` — каркас Spring Boot 3 (Java 21), Spring Security (JWT/Keycloak), Spring Data JPA, Flyway (`V1__init.sql`), OpenAPI.
- `docker-compose.yml` — PostgreSQL 17, Keycloak 26, backend и frontend (Nginx).
- `TECH_STACK.md` — описание стека, бизнес-правил, REST API и этапов разработки.
- `DEVELOPMENT_LOG.md` — журнал проделанной работы, архитектурные решения, решённые проблемы и результаты проверок.
- `GIT_GUIDE.md` — правила работы с Git, публикация на GitHub и инструкция по веткам и Pull Request для сотрудников.

## Быстрый запуск фронтенда

Для работы фронтенда не требуется Java или Docker: в dev-режиме запросы `/api/*` обслуживает типизированный mock-сервер MSW, реализующий бизнес-правила всех 8 ролей (проектный скоуп, попольные права, аудит раскрытия тестов, согласование исправлений, складские остатки, ставки).

```sh
cd frontend
npm install
npm run dev
```

Открыть: http://127.0.0.1:5173 (или http://localhost:5173).

Переключение между 8 ролями (аутрич, координатор, руководитель проекта, психолог, склад, директор, суперадминистратор, фандрайзер) — через выпадающий список «Демо-роль» в правом верхнем углу. Нажатие на профиль внизу боковой панели переключает сотрудника внутри роли. Выбранный профиль сохраняется в `localStorage`.

## Проверки фронтенда

```sh
cd frontend
npm run typecheck   # проверка TypeScript (strict)
npm test            # Vitest: модульные, API (MSW) и UI-тесты
npm run build       # production-сборка в frontend/dist
npm run lint        # Biome
```

## Запуск полного окружения (когда установлены Docker и Java)

```sh
docker compose up -d postgres keycloak
cd backend && ./mvnw spring-boot:run
```

Либо собрать и поднять все сервисы в контейнерах:

```sh
docker compose up --build
```

Примечание: на текущей машине разработки отсутствуют Java, Maven и Docker, поэтому backend-каркас подготовлен в виде исходников и миграций, но локально не компилировался. Вся бизнес-логика фронтенда проверена автотестами и в браузере.
