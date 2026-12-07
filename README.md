# ecom_orders

Next.js application for ecommerce order management.

## Architecture

The project uses Next.js filesystem routing together with a feature-driven source layout.

```text
app/                  Next.js service layer: routes, layouts, metadata, global CSS import
src/views/            Page-level composition imported by app routes
src/widgets/          Large composed UI blocks
src/features/         User-facing actions and flows
src/entities/         Domain models and entity-specific logic
src/shared/           Reusable UI, utilities, config, and infrastructure
src/shared/components Shared UI-kit components: buttons, modals, form controls
```

Keep route files in `app/` thin. Put business logic, UI composition, and reusable modules in `src/`.

## Getting Started

### Local development

Install dependencies:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Instruction screenshots

The user guide at `/instructions` is split by service and subservice. Book buttons
with a lowercase «i» in service headers open the corresponding guide. They are
shown only for services with a published guide. General instructions live at
`/instructions/general` and open from the book button left of Settings. The guide
uses screenshots of the current UI with explicitly labelled demonstration data
for store 1116.

The printed A5 guides of the store open as pages of their own, laid out as their
originals (`src/features/store-guides`, light only, with a «Печать» button):
`/instructions/stoppers` (the task «Стопперы»), `/instructions/price-tags` (the
task «Ценники») and `/instructions/markdown` (the memo «Уценка», one A5 sheet).
They are not in the common list at `/instructions`; the book buttons of the
tasks and of «Уценка» lead to them.

To regenerate the screenshots, start the development server and run:

```bash
npm run screenshots:instructions
```

The script uses Playwright Core and installed Chrome (`/usr/bin/google-chrome` by
default). Set `CHROME_PATH` for another Chrome/Chromium executable and
`SCREENSHOT_BASE_URL` for another local preview URL. It replaces the current
screenshots in `public/instructions/orders` and `public/instructions/goods`.
All API calls are intercepted in an isolated browser context, including order
confirmation, cancellation and issue; RMS and 1C receive no actions.
The script also checks shared receipt counts, resetting on store changes,
instruction links, product alignment, light/dark skeletons, carousel sizes,
mobile layout and saved order control.

### Service desk contacts

The Contacts tile opens the contact memo based on the supplied mobile and tablet
mockups. It uses one column below 768px and two columns on tablet/desktop, with
phone links in both layouts. The tablet/desktop Print memo button opens the
original two-page PDF memo in the document viewer, where Print sends the PDF to
the printer without recreating its layout in HTML. The source PDF is stored at
`public/documents/contacts-memo.pdf`; replace this file to update the printed memo.
Contact details are maintained in `src/widgets/service-desk/ui/contacts-dialog.tsx`.

The Bitrix24 consultant button is shown on the home page only: `src/shared/ui/bitrix-assistant.tsx` loads its
script on the first visit of `/` and hides the widget on the other pages (`data-b24` of the html element, see
`globals.css`).

### Production deployment

Production runs as Docker containers (app + nginx + Let's Encrypt) behind a `Makefile` that handles setup, TLS, builds, and auto-deploy from GitHub. Run this on the server, not locally.

See every available command, the repo URL, and which branch the server currently deploys from:

```bash
make help
```

First-time setup on a fresh server:

```bash
make install    # install Docker, ask for domain/email, start the app over HTTP
make ssl-test   # dry-run certificate request (doesn't use up Let's Encrypt's rate limit)
make ssl        # request the real Let's Encrypt certificate
make https      # switch nginx to HTTPS + http->https redirect
```

After that, rebuild whenever code or config changes:

```bash
make build
```

#### Deploy branch (`dev` vs `master`)

The server always deploys whatever branch is checked out locally on it. Switch it with:

```bash
make branch         # show the current deploy branch and its sync status
make branch-dev     # point this server at the dev branch
make branch-master  # point this server at the master branch
```

Enable hourly auto-deploy so the server keeps itself up to date with whichever branch it's on:

```bash
make autodeploy      # check GitHub every hour, pull, and rebuild on changes
make autodeploy-off  # disable it
```

To pull and rebuild immediately instead of waiting for cron:

```bash
make update
make build
```

#### Everyday maintenance

```bash
make status  # container status
make logs    # tail logs for all containers
make restart # restart containers without rebuilding
make down    # stop and remove containers
```

### Local development with dev CRM

Set these values in `.env.local` (preserve any existing secrets):

```dotenv
RMS_API_URL=http://51.250.48.55:8082
APP_ORIGIN=http://localhost:3000
ONE_C_API_URL=http://dev.1c.ikorniysrv.ru:85/eshop/hs/PAPI/v1
```

Set `RMS_SIGNING_KEY` to the same secret used by dev CRM (at least 32 bytes);
an independently generated key will not work. On dev CRM, include
`http://localhost:3000` in `app_origins` / `RMS_APP_ORIGINS`, preserving other origins.
Keep `.env.local` out of Git.

Run `npm install` if dependencies are missing, then `npm run dev -- --hostname localhost --port 3000`.
Restart the development server after changing environment variables. Open
`http://localhost:3000/?user_token=<dev-user-token>`, choose a store, and enter
that user's five-digit PIN. Obtain the invitation and PIN from the dev CRM administrator.
Orders and reference data still use the separate dev 1C backend above.

To check the CRM connection through Next.js, run
`curl -i http://localhost:3000/api/auth/session`. Without session cookies,
HTTP 401 is expected; HTTP 502 indicates a proxy/upstream failure.

## RMS authentication

Copy `.env.example` to `.env.local` for local development (or `.env` for Docker Compose):

- `RMS_API_URL`: RMS base URL reachable **from Next.js**, e.g. `http://127.0.0.1:8082` outside Docker. Inside Docker use the actual RMS service/host address.
- `APP_ORIGIN`: exact public origin without trailing slash. Use `http://localhost:3000` with `npm run dev`; production requires `https://your-domain`.
- `RMS_SIGNING_KEY`: the same persistent secret configured in RMS, at least 32 bytes. It is server-only; do not prefix it with `NEXT_PUBLIC_`.
- `ONE_C_API_URL`: retained for orders and reference data.

Include this client’s `APP_ORIGIN` in RMS `app_origins` (YAML list) or `RMS_APP_ORIGINS` (comma-separated origins without spaces). RMS supports multiple clients; each Next.js client keeps its own single `APP_ORIGIN`. Legacy RMS `app_origin` / `RMS_APP_ORIGIN` remains a fallback when no list is configured. Both servers reject missing/foreign Origin on login and refresh. RMS does not need browser CORS: the browser calls same-origin Next.js routes, which forward credentials and both Set-Cookie headers. Production must terminate HTTPS in front of Next.js; the bundled plain HTTP nginx template needs TLS configuration or an external HTTPS proxy. Cookies deliberately remain Secure, including in development (use localhost or local HTTPS).

Open `/?access_token=<user_token>` (or `/?user_token=<user_token>`). The invitation is checked by RMS `/usertokenvalid`. Only the store list is available before PIN login, and that route independently validates the invitation. Choose a store and enter the user's five-digit PIN: Next.js posts `{user_token,password}` to RMS `/auth/login`. RMS users must have their own PIN stored as a bcrypt password; the old shared 1C PIN is no longer used. A new PIN («ПИН-код» in the user card of the administration) is exactly five digits for every user, administrators included; RMS rejects anything else.

After success the invitation is removed from the URL and is not written to localStorage. Old `access_stores` and `ecom-orders-access-token` entries are deleted. Only CSRF and the selected store persist locally. Access and refresh JWTs are held in HttpOnly/Secure cookies with SameSite Lax/Strict respectively. Reloading restores and validates the session before authorizing the UI; a stored store selection alone never grants access.

`authenticatedFetch` sends cookies and X-CSRF-Token on POST/PUT/PATCH/DELETE. On 401 it performs one shared refresh and retries the original request once with the new CSRF token. Web Locks coordinate refresh across tabs where available; all tabs in supported production browsers share the rotated CSRF through localStorage. A temporary RMS failure preserves the session. An expired/revoked refresh ends UI authorization and requires opening the invitation again. Every protected Next.js Route Handler verifies the signed access JWT and CSRF, then checks persisted session validity in RMS before requesting 1C. Do not add public/CDN caching to these responses.

Routes: `/api/auth/login`, `/api/auth/refresh`, `/api/auth/session`, `/api/auth/logout`; `/api/rms/products`, `/api/rms/stores`, `/api/rms/users` proxy supported RMS methods. Existing `/api/orders/*` and entity routes continue using 1C for business data. `/api/pin-is-valid` is removed. New Route Handlers must call `requireSession` before accessing business data or performing changes.

The fifth wrong PIN returns HTTP 401, `result_code: 1001` (also `resultCode` for RMS compatibility), `messages` and ISO `blockedUntil`. The UI displays the server message with the unblock time formatted in the browser's timezone. RMS controls the attempt limit and duration; client-side delays are not the security boundary.

Verification: `npm run lint`, `npx tsc --noEmit --incremental false`, `npm test`, `npm run build`. Security behavior follows the [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and uses [Next.js Route Handler responses](https://nextjs.org/docs/app/api-reference/functions/next-response) to forward cookies.

### Администрирование файлов

Администрирование — сервис общей офисной оболочки (в панели «Приложения» слева внизу, только для администратора):
`/admin` — пользователи и роли, `?section=files` — файлы, `?section=tasks` — задания, `?section=shops` — магазины.
Кнопка «Приложения» (четыре квадрата) в шапке главной открывает последний открытый сервис пользователя (запоминается в браузере),
а если его нет или он больше недоступен — первый доступный; отдельной страницы со всеми сервисами нет (`/services` сразу
переходит в сервис). Кнопка видна тем, кто работает с магазином на главной и при этом открывает хотя бы один офисный
сервис (администратор; менеджер, у которого есть и роль магазина). В панели «Приложения» слева внизу для них первая иконка —
«В магазин» (на главную).
Пользователь только с ролью `manager` по-прежнему попадает сразу на «Стопперы».

Страница `/admin` доступна пользователю с ролью `admin`. Роль пользователя
сохраняется при входе и обновлении сессии из `data.user.role` (также поддерживается
`data.role`). Серверные `/api/admin/files` проверяют действующую сессию RMS,
CSRF для изменений и подписанный признак администратора `is_admin`.

Вкладка «Файлы» использует сервис `src/entities/file/api/files.ts` и API `/files/`
RMS: создание каталогов и загрузка файлов, редактирование названия, приоритета,
иконки и содержимого, навигация по каталогам, поиск в текущем каталоге,
мягкое и окончательное удаление. Иконки: PNG/JPEG/WebP/GIF до 1 Мб;
файлы только PDF (.pdf) и HTML (.html), до 35 Мб. Для записи должен быть настроен S3 в RMS.
Удаление непустого каталога и восстановление записей API RMS не поддерживает.


### Стопперы

У стоппера в справочнике можно задать срок в днях (поле «Срок, дней» в карточке стоппера; пусто —
открытый период, у «Новинки» — 28): при установке стоппера дата «по» становится датой «с» + срок, если
позиция не заканчивается раньше. Период потом можно изменить вручную.

Управление стопперами — отдельная страница `/stoppers` (`src/screens/admin/stoppers-page.tsx`) для роли
`manager`; администратор тоже может её открыть, в администрировании вкладки больше нет. Пользователь
только с ролью `manager` входит по ссылке с токеном без выбора магазина (вводит лишь PIN) и попадает
сразу на эту страницу — главная перенаправляет его туда. Страница (`stopper-manager.tsx`)
показывает акционные позиции из 1С, у которых есть акционная цена хотя бы в одном из магазинов
в колонках цен, и позиции, добавленные вручную, за окно дат
(магазины в списках колонок — по первым символам «код — название»: 10001, 10002, …, 1101…; по умолчанию первый)
1С делает одну акцию отдельным документом на каждый регион (акционный тип цен) с одной датой начала: позиции того же
товара в документах других регионов с той же датой начала — та же акция в других магазинах. Если стоппер у них
другой, строка помечена «≠ в других магазинах»; при установке или снятии стоппера — выбор «везде» или «только здесь».
(по умолчанию ± неделя от сегодня). Плашки сверху — фильтры «Без стоппера»,
«Со стоппером», «Всего», «Добавлено вручную». В строке выбирается или снимается
стоппер, меняется период действия («с»/«по», закрытие сегодняшним днём);
в том же окне создаются, переименовываются, перекрашиваются и удаляются стопперы.
Галочки позволяют поменять стоппер или период сразу у нескольких
позиций. Цены показываются по выбранным магазинам (до 4 колонок): сверху обычная,
снизу акционная. Сортировка — по стопперам или по хранению.

Хранение — признак терморежима товара из 1С (`isThermalMode`): «Терморежим» (холодильник или
морозильный ларь) или «Без терморежима» (стеллаж); в приложении он не меняется.
Позиции со стоппером уходят магазинам в задание «Стопперы». Данные и API — RMS `/stoppers/…`,
подробности в `docs/stoppers.md` репозитория RMS.

Оборудование торговых точек — страница `/equipment` (`src/screens/equipment`, раздел — `?section=stores|types|models|groups`, по умолчанию `stores`)
только для администраторов (роль `manager` управляет стопперами, но не оборудованием: у неё в блоке «Приложения»
нет «Оборудования», а открытая по ссылке страница отвечает «Доступ ограничен»; RMS проверяет то же самое). Обе страницы сделаны по макету
«Оборудование — прототип» в общей оболочке `src/screens/admin/manager-shell.tsx` (левая панель — по макету «Оболочка офисных
сервисов»): панель в цветах выбранной темы (светлая или тёмная); сверху текущий сервис («Стопперы» или «Оборудование») и круглая кнопка
сворачивания на краю, ниже меню сервиса со счётчиками, внизу блок «Приложения» (иконки для перехода между сервисами) и
профиль — инициалы, имя и роль; по нажатию на профиль — окно с темой (светлая/тёмная), «Настройки» (как на главной,
для тех, кто работает с магазином) и «Выйти». Свёрнутая панель — только иконки с подсказками при наведении, состояние запоминается; на телефоне панель
выезжает по кнопке ☰ в тёмной верхней строке. Рабочая область с плотными таблицами и карточки, выезжающие
справа (`drawer.tsx`). Пояснения к разделам — только под знаком «?» у заголовка. Справочники групп хранения,
типов и моделей оборудования загружаются один раз для всей страницы (они ссылаются друг на друга).

«Оборудование» (`store-equipment.tsx`): все точки (из 1С: название, затем неярко код, адрес) с числом единиц
оборудования по типам, поиск по коду, названию и адресу, фильтр «С оборудованием»; закрытые точки (название в 1С
начинается с «ЯЯЯ») не показываются. Точка открывается по `?store=` (ссылку можно
сохранить): таблица её оборудования — код (код типа и номер внутри типа в точке, например «ХШ-2»), наименование (своё или
название модели), тип и модель,
ярусы (своё число или как у модели), место в зале, инвентарный номер, температурный режим. Карточки добавления и
правки выезжают справа: тип (после добавления не меняется), модель этого типа (стандартная — первой), наименование
(пусто — как у модели), ярусы,
инв. №, место; внизу — что будет добавлено, габариты и режим. API — RMS `/store_equipment/…`
(`docs/store_equipment.md`). Ярлык единицы (`src/entities/store-equipment/label.ts`, 58 × 40 мм): QR-код с номером
оборудования `EQ-<id>`, точка и место, код в цвете типа с иконкой группы хранения, тип и группа, допустимый диапазон,
уставка, задержка и пороги аварии (или «Без охлаждения»). Кнопка ярлыка в строке открывает карточку с просмотром,
печатью на принтере этикеток и скачиванием SVG; «Ярлыки (N)» печатает ярлыки всей точки на листах A4 (3 × 6).
План зала, журнал температур и размещение товаров — следующие этапы;
группировка точек по регионам и форматам — когда эти данные придут из 1С.

Справочники идут в одном порядке: типы — по группам хранения в порядке групп (типы без группы — в конце, по классам),
модели — по типам; так же упорядочены столбцы таблицы совместимости и точек.
«Типы оборудования» (`equipment-types.tsx`): класс (торговое — для хранения товара, ИТ-оборудование, мебель,
инженерное, прочее; режим и группы хранения только у торгового), охлаждение, температурный режим по умолчанию (уставка, допустимый
диапазон, аварийные пороги, задержка; шкала показывает их цветом), код и цвет значка типа (значок — цвет типа,
иконка его группы хранения и код; пустой код — номер типа внутри группы), кадры и подсказка для съёмки ботом.
Группы хранения типа отмечаются вручную — галочками в карточке типа или в таблице совместимости у групп хранения;
не подходящий по температуре тип помечен «не по температуре» (жёлтым). В строке типа — его группы (★ — тип по
умолчанию). У групп хранения — тип по умолчанию (всегда среди допустимых, ☆ в таблице делает тип основным),
допустимые типы и таблица совместимости с галочками. API — RMS `/equipment_types/…`, `docs/equipment_types.md`.

«Модели оборудования» (`equipment-models.tsx`): дерево «тип → модели», стандартная модель типа первой (её ставят,
когда точная модель неизвестна; создаётся и удаляется вместе с типом, в другой тип не переносится). В карточке
модели — тип (на две колонки, для длинных названий), «Производитель-Модель» под названием, двери, полки, габариты Ш×Г×В и
внутренний объём в литрах (RMS `volume_l`, миграция 030), паспортный диапазон и свой температурный режим (иначе —
режим типа); если допустимый диапазон выходит за паспорт, карточка предупреждает. У типов — число моделей и их
список; тип с моделями (кроме стандартной) не удаляется. API — RMS `/equipment_models/…`. В меню — ссылки на «Стопперы»
и главную (для администратора) и выход. Пока работают группы хранения (`storage-groups.tsx`): справочник групп
(иконка, название, описание, температура «от…до» или «без охлаждения»; карточка группы выезжает справа) и
вкладка «Товары», где группа
назначается товару в строке или сразу нескольким отмеченным. Плашки сверху считают активный ассортимент
(остаток больше нуля хотя бы в одном магазине), товары с группой и без; «Без группы хранения» открывает
такие товары. Товары берутся из 1С, группы и назначения хранятся в RMS (`/storage_groups/…`, подробности
в `docs/storage_groups.md` репозитория RMS). Иерархии товаров 1С пока не передаёт, поэтому группа по
категории или подгруппе не задаётся; типы оборудования появятся позже.

### Планы продаж

По макету «Планы продаж магазинов» — сервис в общей офисной оболочке рядом со «Стопперами» и «Оборудованием», только
для администратора (`/sales-plans`, `src/screens/sales-plans`; журнал — `?section=log`). Таблица «магазины × месяцы» года
в тыс. ₽: щелчок по заголовку месяца выбирает его для плиток (план сети с изменением к прошлому месяцу и году, магазины
с планом, средний план) и фильтра «Без плана»; щелчок по сумме — ручная правка (Enter — сохранить, Esc — отменить,
пусто — убрать план; исправленная ячейка подсвечена, в подсказке — сумма из файла). План месяца загружается из Excel:
файл читается в браузере (`src/entities/sales-plan/xlsx.ts` — свой разбор .xlsx и .csv без библиотек, старый .xls не
читается), строки сопоставляются с магазинами по коду RMS, номеру из названия или названию, показывается проверка
(не найден, код и название — разные магазины, нет суммы, повтор, итог), затем план месяца заменяется целиком.
Столбец плана берётся по заголовку: последний столбец «план…» с названием выбранного месяца (прогнозы, факты и планы
других месяцев пропускаются), его можно сменить в окне загрузки. Если в шапке есть столбцы периодов месяца («*1-17»,
«*18-31»), покрывающие все дни, их суммы загружаются вместе с планом: план дня — доля периода в плане месяца поровну
на дни периода (видно в подсказке ячейки). Строки без магазина (суммы разделов, повтор шапки) пропускаются.
Щелчок по выбранному месяцу разворачивает его по дням (RMS `/sales_plans/days`), как в прототипе «Планы продаж
магазинов»: в шапке месяца — сколько планов разложено по дням, «Разложить по дням» и выгрузка плана по дням в Excel;
дальше «Факт» с 1-го числа и столбец на каждый день — продажи магазина и e-com за день в тыс. ₽ (выходные на сером
фоне), цвет — к плану дня (от 100% — зелёный, от 90% — жёлтый, меньше — красный), сегодня в рамке и не окрашивается, у
будущих дней — план дня; строка «Итого по сети» — то же по всей сети.
«Разложить по дням» (`split-dialog.tsx`, `src/entities/sales-plan/split.ts`) раскладывает планы выбранных магазинов,
всех или ещё не разложенных: равномерно, по дням недели (по продажам сети за 8 недель — RMS `/sales_plans/weekdays` —
или типовая неделя), своими коэффициентами на каждый день (заполняются по дням недели и праздникам) или коэффициентами
из Excel (магазины × дни, «день — коэффициент» или «Пн…Вс — коэффициент»; есть шаблон). RMS хранит коэффициенты, план
дня следует за планом месяца. «Сформировать» (`generate-dialog.tsx`) — план текущего или будущего месяца от другого
месяца с коэффициентом (у магазина — свой), для всех или выбранных магазинов, с переносом разбивки по дням.
Галочки у магазинов открывают панель действий с выбранными. Прошедшие месяцы закрыты (замок): суммы не правятся,
формировать и раскладывать нельзя; загрузка из Excel — с отдельным подтверждением и причиной, в журнале она отмечена
«задним числом».
«Шаблон» — xlsx со всеми магазинами. API — RMS `/sales_plans/…` (`docs/sales_plans.md` репозитория RMS).

Виджет «Продажи и план» в панели «Дашборд» на главной (`src/widgets/key-indicators/ui/sales-widget.tsx`, RMS
`/sales/store`): сегодня и вчера выбранного магазина — сумма по чекам кассы и e-com заказам с доставкой в этот день
(отменённые не считаются), полоса выполнения плана дня (по периодам файла плана или план месяца ÷ дней) с долями каналов и меткой «обычно к этому
часу», разбивка по каналам (сумма, чеки, строки, глубина), за вчера — есть ли отчёт о розничных продажах (ОРП).
Обновляется раз в минуту и при возврате в окно; данные из 1С приходят задачей RMS `sales_sync` каждые 30 минут.
Ниже — блок «С начала месяца» (`month-block.tsx`, поле `month` ответа `/sales/store`): продажи с 1-го числа (магазин и
e-com), переключатель «1–N» (с сегодняшним днём, план сегодня по обычному темпу) / «1–(N−1)» (только прошедшие дни),
% плана на дату и % плана месяца, полоса месяца с меткой «план на дату», «Осталось продать … за … дней» и место магазина
в сети по % плана с изменением за день (в тройке — пьедестал, ниже — лесенка). Нажатие на место открывает «Рейтинг
магазинов» (`rating-dialog.tsx`, RMS `/sales/rating`): пьедестал тройки лидеров, место своего магазина, поиск и список.

### Уценка

По макету «Прототип — уценка для разработчика». Магазин отправляет партии (товар + дата производства); RMS согласует
партию автоматически через 20 минут после отправки со скидкой 30 %, вручную никто не отвечает. Магазину об этом не
сообщается: на экранах партия только «На согласовании», затем «Согласована», без времени и автора согласования. Данные и API — RMS
`/markdowns/…` (`docs/markdowns.md` репозитория RMS).

- Плитка «Уценка» в блоке «Товары» (`src/widgets/markdown`) для всех сотрудников выбранного магазина — подпись
  «товаров · партий · ждут согласования», красный счётчик — согласованные партии (нужно промаркировать).
- Окно: счётчики статусов-фильтры (завершённые — только сегодняшние), «По статусам / По товарам», сортировка по
  «Произведён» / «Годен до» (запоминается в браузере). Пока есть партии «На согласовании», список обновляется раз в
  минуту.
- «Добавить товар на уценку»: скан штрихкода (весовой штрихкод 2…PLU…вес прибавляет вес), три связанных поля — дата
  производства, срок годности (сут/мес), годен до (по двум считается третье, «авто»); с телефона обязательно фото
  (камера), с компьютера — комментарий. Фото перед загрузкой уменьшаются до 1600 px (JPEG).
- Карточка партии: цены (со скидкой — вниз до рубля), согласование, фото с просмотром, «Фото» пока партия на
  согласовании, «Завершено» для «На согласовании» и «Согласована».

### Задания магазина

Плитки заданий оформлены как кнопки «Товаров»: без цвета типа задания, с иконкой сервиса в фиолетовом
квадрате (`src/widgets/tasks/ui/task-icon.tsx`). В блоке «Задания» на главной кнопка «+» создаёт задание любого активного типа для выбранного
магазина (RMS `POST /tasks/manual`); задание с экраном открывается сразу. Задание «Стопперы»
(`src/widgets/stopper-task`) открывается окном на весь экран: стопперы на остатках по группам «Терморежим» / «Без терморежима», отметки «Соответствует» / «Не соответствует» (ценник в печать) и «Стоппер снят» для
истёкших стопперов, фильтры, прогресс и печать листов A4 (товар на листе — название и последние 5 цифр кода). Отметки сохраняются в RMS,
первая переводит задание в работу. Кнопка «Завершить» есть всегда, пока задание открыто, и просит подтвердить
(«Да» / «Нет»); если сделано не всё, в подтверждении указано, сколько позиций осталось, — они попадут в следующее
задание. Задание, которое ещё не начинали, при этом сначала переводится в работу.
Поиск находит товар по названию, коду и штрих-коду; «Распечатать» берёт позиции с текущими фильтрами.
На плашке задания — статус («Новое» / «Выполняется») и значок книги с «?», который открывает
инструкцию «Стопперы» — отдельную страницу `/instructions/stoppers`. Открытое задание «Стопперы» у магазина
может быть только одно (незавершённое остаётся на главной и в следующие дни с пометкой «с дд.мм»,
пока его не завершат или не отменят), и его нельзя создать, если на сегодня в магазине нет стопперов,
которые нужно проверить или снять: в окне «+» такой тип неактивен с пояснением.

Задание «Печать ценников» (`src/widgets/price-tag-task`) — одно постоянное на магазин: RMS сам создаёт его и
кладёт туда товары, которым нужен новый ценник (переоценка обычной цены, начало и конец акции стоппера,
«Не соответствует» в задании «Стопперы», товар добавлен поиском, сканером или из карточки товара); в окне «+»
этого типа нет. Поиск — по названию, коду, штрих-коду или ПЛУ: отсканированная весовая этикетка находит товар по
ПЛУ из её штрих-кода, число до 5 цифр ищется и как ПЛУ; найденные по штрих-коду или ПЛУ идут первыми, и Enter
добавляет первый из них. На главной плитка видна, пока есть ненапечатанные ценники или напечатанные сегодня: вместо
статуса — число ценников к печати, яркая при активном задании и бледная, когда всё напечатано. В окне —
ненапечатанные и напечатанные сегодня позиции, фильтр «Не напечатаны» / «Напечатаны» / «Все»; у позиции —
статус («Напечатан» с временем), причина и дата цены, «Задание для печати» (когда товар попал в задание),
последняя печать до этого; в колонке «Ценник» — тип ценника, единица (шт; у весового 1 кг или 100 г —
цена делится на 10) и цена под ними. Если у напечатанного товара снова меняется цена, позиция опять
становится «Не напечатан».
У позиции выбираются тип ценника и количество: «Стандартный», «Скидка» (акционная цена, над ней
перечёркнутая обычная) или «По карте» (над ценой «цена БЕЗ КАРТЫ», внизу «цена С КАРТОЙ «Икорный»»);
два последних — только пока идёт акция. Ценник 60×47 мм по утверждённой спецификации (Impact 18 мм со
сжатием 0.85, название Arial Narrow 3.7 мм, штрих-код 20×3.2 мм — у весового товара вместо него код товара для поиска, пунктир — линия реза),
`src/widgets/price-tag-task/ui/price-tag-sheet.tsx`. «Печать выбранных» и «Печать всех» сначала
открывают предпросмотр листов A4 (по 18 ценников: 3 × 6 вплотную, общая линия реза), из него — печать в масштабе 100%;
после печати магазин подтверждает «Ценники напечатались?», и позиции отмечаются напечатанными.
Ценник, напечатанный в другой системе, отмечается напечатанным кнопкой «Отметить напечатанным» в его строке,
а выбранные галочками ненапечатанные позиции — кнопкой «Отметить напечатанными» рядом с «Снять все» (с подтверждением). «Выбрать все / Снять все» у фильтров отмечает или снимает позиции текущего фильтра.
В названии на ценнике не печатается отметка `$$$`, с которой начинаются названия 1С (в списках она остаётся).
Значок книги с «?» на плашке «Ценники» открывает инструкцию «Печать ценников» — отдельную страницу
`/instructions/price-tags` (картинки в `public/instructions/price-tags`).
Шрифты ценника встроены в приложение (`public/fonts/price-tag`), поэтому ценник печатается одинаково на любом компьютере:
цифры цены — Anton (вместо Impact: 0.92 размера, без сжатия), название — Roboto Condensed Bold (вместо Arial Narrow),
остальное — Arimo (метрики Arial). Печать ждёт загрузки шрифтов.
В «Информации о товаре» под ценником (тот же 60×47, что печатается в задании), пока ценник ждёт печати, только кнопка «Показать задание на печать
ценника» (открывает задание); иначе — последняя печать и «Сформировать задание на печать ценника» (ставит товар
в задание вместо отдельной печати). Если у товара сегодня есть стоппер, место вокруг ценника залито цветом стоппера
с его названием.
Подробности — `docs/price_tags.md` в RMS.

В администрировании у пользователя есть кнопка «Получить ссылку»: ссылка `/?user_token=…` открывает
вход под токеном этого пользователя, PIN всё равно нужно ввести.

В «Настройках» есть «Вход с телефона по QR-коду» (`src/features/phone-login`): RMS выдаёт одноразовый
код (2 минуты, один вход), QR-код со ссылкой `/?login_code=…` рисуется в браузере библиотекой `qrcode`.
Телефон тратит код через `/api/auth/login-code/redeem`, получает свою сессию под тем же пользователем
и открывается в том же магазине; код сразу убирается из адреса. Токен и PIN в ссылку не попадают.
Ярлык на главном экране, сделанный сразу после входа, может хранить уже потраченный код: если у телефона
есть своя сессия, ошибка QR-кода не показывается.

### АРМ ТУ: мониторинг магазинов

По прототипу «АРМ территориального управляющего» — приложение «АРМ ТУ» в офисной оболочке (`/territory`, пока
только администраторам), пока один раздел «Мониторинг магазинов» (`src/screens/territory/monitor-page.tsx`,
модель `src/entities/store-monitor`). Данные — RMS `GET /sales/stores`: все открытые магазины (без «ЯЯЯ») с
продажами за сегодня (чеки и e-com с доставкой сегодня), планом дня, чеками, временем последнего чека, долей плана,
которую магазин обычно набирает к этому часу, и заданиями дня. Сверху плитки: выручка сети к плану (риска — обычно к
этому часу, цвет — по темпу), чеки и средний чек, «Ниже плана» (темп < 85% от обычного) и «Задания дня не
выполнены» — две последние включают фильтр. Фильтры «Все / Ниже плана / Задания не выполнены / В норме», вид
«Карточки / Таблица» (запоминается), сортировка по % плана, выручке, названию; обновление раз в минуту и при
возврате в окно. «Сегодня / Вчера» — вчерашний день целиком (продажи к плану дня, задания, начатые вчера).
Продавцы магазина: кто отметился (скан бейджа) и во сколько, кто вышел («Выйти») и во сколько — сайт магазина пишет
это в RMS (`POST /sellers/events`, `src/entities/seller/api/seller-events.ts`). «Мои магазины»: звёздочка у магазина или
«Настроить», режим «Все / Мои»; список хранится у пользователя в RMS (`/favorite_stores`). Режима работы, инцидентов и
связи с кассой пока нет — эти части прототипа не показываются.

### Закрытые магазины

Магазин, название которого в 1С начинается с «ЯЯЯ», закрыт (`src/entities/store/model/closed-store.ts`): его нет
в выборе магазина (`/api/entities/stores`), в выборе магазинов в админке и в оборудовании; RMS не берёт его в планы
продаж (список, итоги по дням, формирование из другого месяца) и в счёт магазинов стопперов.

### Приложение на телефоне

Сайт, добавленный на экран «Домой», открывается как приложение — без адресной строки браузера
(`src/app/manifest.ts`, `display: standalone`; на iPhone — `appleWebApp` в `src/app/layout.tsx`).

### Документы и материалы

В блоке «Задания» кнопка «Документы и материалы» открывает хранилище:
каталоги и их вложенные разделы слева, файлы справа; на телефоне вместо дерева — строка «Раздел» с
выпадающим списком каталогов (вложенные с отступом). Данные загружаются из
RMS `/files/`, включая иконки, порядок и даты обновления. Счётчики каталогов
учитывают PDF/HTML во вложенных разделах и текущий поисковый запрос.
Доступно чтение всем авторизованным пользователям, создание — в админке.

Сервис `src/widgets/documents/api/documents.ts` обращается к защищённым
`/api/documents` и `/api/documents/:id/content`. Просмотр содержимого требует
нового метода RMS `GET /files/:id/content`, добавленного в проект
`/home/tz/projects/go/rms`: он читает активный файл из приватного S3.
Для работы просмотра нужно обновить также RMS. HTML отображается в sandbox
без доступа к приложению; кнопка печати доступна только для PDF.
