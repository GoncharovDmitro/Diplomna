# ULTRA TV — Інтернет-магазин телевізорів

Дипломний проєкт: повноцінний інтернет-магазин телевізорів зі сучасним
дизайном, повною інтеграцією з **Firebase Firestore** та **Firebase
Authentication**.

## Стек

* **HTML5 / CSS3** — статична верстка, без бандлерів
* **Vanilla JS (ES6+)** — уся бізнес-логіка
* **Firebase 12.x (modular)** — Firestore + Auth
* **Font Awesome 6** — іконки
* **Google Fonts** — Inter + Manrope

## Структура

```
project/
├─ index.html          # Головна
├─ catalog.html        # Каталог з фільтрами / сортуванням
├─ product.html        # Детальна сторінка товару (?id=…)
├─ cart.html           # Кошик + 3-кроковий чекаут
├─ offers.html         # Акції + countdown
├─ contacts.html       # Контактна форма + FAQ + карта
├─ wishlist.html       # Список бажаного (localStorage)
├─ profile.html        # Профіль + історія замовлень
├─ admin.html          # Адмін-панель: імпорт товарів у Firestore
│
├─ firebase-config.js  # Єдина точка ініціалізації Firebase
├─ products-data.js    # 25 товарів-фолбек (якщо Firestore недоступний)
├─ script.js           # Уся бізнес-логіка
├─ style.css           # Дизайн-система + усі сторінки
├─ firestore.rules     # Security Rules
└─ pic/                # Зображення товарів (WebP)
```

## Швидкий старт

1. Розпакуйте архів і відкрийте `index.html` у браузері — сайт працює без
   серверу. Без Firestore використовуються 25 вбудованих товарів.

2. Або запустіть локальний сервер:

   ```bash
   cd project
   python -m http.server 8000
   # → http://localhost:8000
   ```

## Підключення Firebase

1. Перевірте `firebase-config.js` — він уже налаштований під проект
   `ultratv-project`. Замініть конфіг при потребі.

2. У консолі Firebase:
   * **Firestore** → створіть базу даних, активуйте `products`, `carts`,
     `orders`, `users`, `subscribers`, `contacts`.
   * **Authentication** → ввімкніть провайдера Email/Password.
   * **Rules** → завантажте `firestore.rules`.

3. Відкрийте `admin.html` і натисніть «Імпортувати товари» —
   це створить 25 документів у колекції `products`.

## Промокоди (для демо)

| Код | Знижка |
| --- | --- |
| `ULTRA10` | 10 % |
| `DIPLOMA` | 15 % |
| `OLED20` | 20 % |

## Сторінки

| Сторінка | Опис |
| --- | --- |
| `index.html` | Hero, категорії, рекомендовані, переваги, відгуки, розсилка |
| `catalog.html` | 25 товарів, фільтри (бренд, ціна, діагональ), сортування |
| `product.html?id=…` | Галерея, специфікації, схожі товари, додавання до кошика/бажаного |
| `cart.html` | Перелік, керування кількістю, знижка, чекаут (3 кроки) |
| `offers.html` | Картки зі знижкою (де `oldPrice > price`), таймер |
| `contacts.html` | Telephone / Email / Telegram / FAQ / форма / карта |
| `wishlist.html` | Локально збережені улюблені моделі |
| `profile.html` | Дані користувача, історія замовлень |
| `admin.html` | Один-кліковий імпорт товарів у Firestore |

## Кольори

| Токен | Значення | Призначення |
| --- | --- | --- |
| `--bg` | `#050810` | Фон сторінки |
| `--surface` | `#0f1622` | Картки, панелі |
| `--primary` | `#4f8ef7` | Основний акцент |
| `--accent` | `#7c3aed` | Кнопки CTA |
| `--text` | `#f1f5f9` | Основний текст |

## Авторство

Дмитро Гончаров — дипломна робота, 2026.
