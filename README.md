# Обследования в текст

[Адрес GitHub Pages](https://fuksnitch.github.io/exams-to-text/)

JPEG, PNG и PDF обрабатываются в браузере. PDF.js читает текстовый слой, Tesseract.js распознаёт сканы на русском и английском. Сверяйте текст с оригиналом. OCR, группировка и удаление личных данных могут ошибаться.

Для сборки на Node.js 24 выполните `npm ci --ignore-scripts && npm test && npm run build`. Для публикации скопируйте содержимое dist в корень ветки gh-pages.

Для локального запуска выполните `python -m http.server 3000 --directory dist`. В другом терминале выполните `npm run check` или `npm run check -- https://fuksnitch.github.io/exams-to-text/`. Синтетический тест использует Chromium, Python с Pillow, NumPy и ReportLab, шрифты DejaVu Sans и Liberation Mono.

Модуль `dist/recognize.js` экспортирует `recognize(files, {signal, onProgress})`. Результат содержит `blocks`, `text`, `warnings`, `mixed`, `pages` со ссылками `preview` и `documents`. Для освобождения ссылок вызовите `release(documents)`.
