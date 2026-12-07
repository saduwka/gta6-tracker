# Леонида: мой прогресс в GTA 6

Карта GTA 6 с отметками найденного, заметками, своими метками и задачами.

## GitHub Pages

Сайт публикуется из `public/` при каждом пуше в `master` (`.github/workflows/pages.yml`): https://saduwka.github.io/gta6-tracker/

На Pages сервера нет, поэтому прогресс хранится в браузере (localStorage). Перенос между устройствами — «Экспорт» и «Импорт».

## Свой сервер (по желанию)

С сервером прогресс хранится в SQLite и общий для всех устройств.

```sh
git clone https://github.com/saduwka/gta6-tracker.git ~/gta6-tracker
cd ~/gta6-tracker && sudo sh deploy/install.sh 8790
```

Сайт откроется на `http://<ip-pi>:8790`. Сервис `gta6-tracker` стартует сам после перезагрузки.

Обновление: `cd ~/gta6-tracker && git pull && sudo systemctl restart gta6-tracker`.

Доступ из tailnet по HTTPS (без выхода в интернет): `sudo tailscale serve --bg --https=8444 http://127.0.0.1:8790`.

Данные: `server/data.db`. Бэкап — кнопка «Экспорт» в приложении или копия этого файла.

## Источник карты

Тайлы, точки и скриншоты — [Open GTA 6 Map](https://github.com/fbritoferreira/gta6), CC BY 4.0.
