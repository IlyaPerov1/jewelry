# Ювелирика — инструкция по запуску (для не-программиста)

Всё уже написано. Вам нужно только создать два бесплатных аккаунта и несколько раз нажать кнопки.

## Часть 1. База данных (Supabase), ~10 минут

1. Зарегистрируйтесь на https://supabase.com и нажмите **New project**. Придумайте название, **пароль базы данных** (сохраните его!), регион — Frankfurt. Подождите 1–2 минуты.
2. Слева откройте **SQL Editor → New query**, вставьте весь текст файла `supabase/migrations/0001_init.sql` и нажмите **Run**. Должно появиться «Success».
3. **Authentication → Sign In / Providers → Email**: выключите **Confirm email**. Там же (или в Authentication → Settings) выключите **Allow new users to sign up**.
4. **Authentication → Users → Add user → Create new user**: email `master@yuvelirika.local`, пароль — это будет общий пароль мастерской (длинный!). Поставьте галочку **Auto Confirm User**.
5. **Project Settings → API**: скопируйте **Project URL** и ключ **anon public**.
6. Для бэкапов понадобятся ещё две вещи:
   - **Access Token**: https://supabase.com/dashboard/account/tokens → Generate new token.
   - **Project ref** — набор букв из адреса проекта (`https://XXXX.supabase.co` → `XXXX`).

### ВАЖНО: сохраните ключ шифрования паспортов
В SQL Editor выполните:
```
select decrypted_secret from vault.decrypted_secrets where name = 'passport_key';
```
Скопируйте результат и сохраните в менеджере паролей. Без него паспорта из бэкапа не расшифровать.

> **Обновление существующей базы:** выполните миграции `0002_receipt_form.sql`–`0007_reliable_multiuser.sql` по порядку. Миграция 0005 создаёт вторую мастерскую по адресу Дуки, 63 (2 этаж); все старые данные остаются в первой. Миграция 0006 добавляет поля регистрации паспорта и ограничивает удаление архивных заказов выбранной мастерской. Перед применением `0007` закройте приложение у всех сотрудников; после неё сразу загрузите новую версию на GitHub и дождитесь окончания публикации. Пока сайт обновляется, заказы не редактируйте.
> **Первая установка:** выполните все миграции `0001_init.sql`–`0007_reliable_multiuser.sql` по порядку.

## Часть 2. Сайт (GitHub Pages), ~15 минут

1. Зарегистрируйтесь на https://github.com, создайте **новый репозиторий** (имя любое, например `yuvelirika`). Репозиторий лучше сделать **Private**.
2. Загрузите в него все файлы этой папки (вместе со скрытой папкой `.github`). Проще всего через программу **GitHub Desktop** (desktop.github.com): File → Add local repository → выберите папку → Publish repository.
3. В репозитории: **Settings → Secrets and variables → Actions → New repository secret**. Создайте 6 секретов:

| Имя | Значение |
|---|---|
| `VITE_SUPABASE_URL` | Project URL из Supabase |
| `VITE_SUPABASE_ANON_KEY` | ключ anon public |
| `VITE_MASTER_EMAIL` | `master@yuvelirika.local` |
| `SUPABASE_ACCESS_TOKEN` | токен из п.6 части 1 |
| `SUPABASE_DB_PASSWORD` | пароль базы из п.1 части 1 |
| `SUPABASE_PROJECT_REF` | project ref |

4. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. Вкладка **Actions** → откройте запуск «Deploy to GitHub Pages» (если не запустился — нажмите **Run workflow**). Через 2–3 минуты сайт будет по адресу `https://ВАШ_ЛОГИН.github.io/ИМЯ_РЕПОЗИТОРИЯ/`.
   > На бесплатном тарифе GitHub Pages для приватных репозиториев может быть недоступен. Тогда сделайте репозиторий Public: в нём нет паролей (секреты хранятся отдельно), а данные защищены паролем Supabase.

## Часть 3. Первый вход

1. Откройте сайт, введите пароль мастерской.
2. **Настройки → Сотрудники**: добавьте сотрудников.
3. На телефоне откройте сайт в браузере → меню → «Добавить на главный экран» (установится как приложение).

## Бэкапы и «пинг»
Workflow `backup.yml` каждый день делает дамп базы (**Actions → Backup and keep-alive → последний запуск → Artifacts**, хранится 30 дней) и раз в 3 дня обращается к базе, чтобы бесплатный проект не засыпал. Проверить можно кнопкой **Run workflow**.

## Локальный запуск (необязательно)
```
cp .env.example .env     # заполните значения
npm install
npm run dev
```
