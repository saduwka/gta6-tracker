# Леонида: мой прогресс в GTA 6

Карта GTA 6 с отметками найденного, заметками, своими метками и задачами. Сайт: https://saduwka.github.io/gta6-tracker/

## Как устроено

- `public/` — статический сайт (Leaflet), публикуется на GitHub Pages из `master` через `.github/workflows/pages.yml`.
- Без входа прогресс хранится в браузере (localStorage).
- С входом (имя и пароль, аккаунт создаётся при первом входе) прогресс лежит в Supabase и одинаков на всех устройствах. Вкладка «Друзья» показывает всех пользователей: имя, общий процент и счётчики по категориям. Заметки, метки и задачи видит только владелец.

## Supabase

1. Создать проект, в Authentication → Sign In / Providers → Email выключить «Confirm email».
2. Один раз выполнить `supabase/schema.sql` в SQL Editor.
3. Адрес проекта и publishable key лежат в `public/cloud.js`. Ключ публичный, доступ ограничен правилами RLS из схемы.

## Источник карты

Тайлы, точки и скриншоты — [Open GTA 6 Map](https://github.com/fbritoferreira/gta6), CC BY 4.0.
