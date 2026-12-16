# NEXUSPLAY — запуск и обновление

## 1. Запустить сайт у себя на компьютере

Нужны **Python 3.11+** и **Node.js 18+**.

| Система | Как запустить |
|---|---|
| Windows | двойной клик по `run-local.bat` (с демо-товарами: `run-local.bat demo`) |
| macOS / Linux | `bash run-local.sh demo` |

Скрипт сам создаёт окружение, ставит зависимости, генерирует `backend/.env` с секретным ключом и запускает:

- сайт — http://localhost:5173
- API и документация — http://localhost:8000/docs

Слово `demo` один раз добавляет 8 тестовых товаров в локальную базу. Без него каталог будет пустым, пока продавцы не добавят товары. Остановить сервер: `Ctrl+C` (на Windows закрыть два чёрных окна).

## 2. Залить обновление в GitHub

В папке есть файл `NEXUSPLAY-update.patch`. Он содержит все изменения как готовые коммиты поверх версии `6a9f676`.

```bash
cd путь/к/вашему/репозиторию/NEXUSPLAY
git checkout main && git pull
git checkout -b ui-update
git am --3way ../NEXUSPLAY-update.patch
cd frontend && npm ci && npm run build && cd ..     # проверка, что сборка проходит
git push -u origin ui-update
```

Затем на GitHub откройте Pull Request `ui-update` → `main` и нажмите Merge (после этого сработает ваш деплой). Если хотите без Pull Request: `git checkout main && git merge ui-update && git push`.

Если `git am` сообщит о конфликте, выполните `git am --abort` и напишите мне, что именно вы меняли в проекте после версии `6a9f676`.

## 3. Что настроить на боевом сервере

В `backend/.env`: `AUTH_SECRET_KEY` (не короче 32 символов), `GOOGLE_CLIENT_ID`, `TELEGRAM_LOGIN_*`, `FRONTEND_URL` и `CORS_ORIGINS_RAW` (адрес вашего сайта), `NEXUS_OWNER_ACCOUNT_IDS`. Файл `.env` в Git не попадает. При сборке фронтенда укажите `VITE_API_URL` — адрес вашего API.
