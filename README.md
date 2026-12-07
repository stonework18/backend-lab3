# backend-lab3
# Лабораторная работа №3

## Настройка среды разработки и первый HTTP-сервер

1) **Студент:** Горбунов Артём
2) **Группа:** ПИЖ-б-о-25-1
3) **Вариант:** 6
4) **Тема:** Маршрутизация, параметры пути и query-параметры
5) **Уровень:** Повышенный

---

**Цель работы:** Освоить различные способы передачи данных через URL. Научиться строить гибкие маршруты с параметрами пути и queryпараметрами, комбинировать их, обрабатывать вложенные ресурсы и валидировать входные данные. Понять разницу между req.params, req.query и req.body.

---

## Выполнение индивидуального задания

<img width="1126" height="76" alt="{1EBC47AA-82AD-4F27-9D22-5E6ACDD27BB1}" src="https://github.com/user-attachments/assets/fa8be848-65a9-4c1a-b39a-b2029f5d843e" />

### Требования продвинутого уровня:

1. вложенные маршруты: GET /categories/:catId/items, GET /categories/:catId/items/:itemId;
2. множественные параметры пути: GET /users/:userId/posts/:postId/comments/:commentId;
3. wildcard-маршрут для обработки 404;
4. валидация всех параметров с понятными сообщениями об ошибках;
5. консольное логирование всех запросов (метод + URL + время + IP);
6. дополнительный эндпоинт GET /items/stats - статистика (количество, среднее, min/max);
7. обработка 500 - глобальный обработчик ошибок.

## Код сервера — `app.js`

```
const express = require('express');
const app = express();
const port = 3000;

app.use(express.json());
// Консольное логирование
app.use((req, res, next) => {
    const time = new Date().toISOString();
    const ip = req.ip || req.socket.remoteAddress;
    console.log(`[${time}] ${req.method} ${req.originalUrl} | IP: ${ip}`);
    next();
});

let students = [
    { id: 1, name: 'Иванов', group: 'ПИ-21', course: 2, avg_grade: 4.5 },
    { id: 2, name: 'Петрова', group: 'ПИ-21', course: 2, avg_grade: 4.8 },
    { id: 3, name: 'Смирнов', group: 'СУ-22', course: 1, avg_grade: 4.2 },
    { id: 4, name: 'Кузнецова', group: 'СУ-22', course: 1, avg_grade: 3.9 },
    { id: 5, name: 'Попов', group: 'БИ-21', course: 2, avg_grade: 4.7 }
];
// Статистика. ВАЖНО: должно быть ДО маршрута /students/:id
app.get('/students/stats', (req, res) => {
    if (students.length === 0) {
        return res.json({ count: 0, minAvgGrade: null, maxAvgGrade: null, avgByGroup: {} });
    }

    const grades = students.map(s => s.avg_grade);
    const count = students.length;
    const minAvgGrade = Math.min(...grades);
    const maxAvgGrade = Math.max(...grades);
    // Статистика по группам
    const avgByGroup = {};
    students.forEach(s => {
        if (!avgByGroup[s.group]) avgByGroup[s.group] = { total: 0, count: 0 };
        avgByGroup[s.group].total += s.avg_grade;
        avgByGroup[s.group].count += 1;
    });

    Object.keys(avgByGroup).forEach(group => {
        avgByGroup[group] = (avgByGroup[group].total / avgByGroup[group].count).toFixed(2);
    });

    res.json({
        count,
        minAvgGrade,
        maxAvgGrade,
        avgByGroup
    });
});
//QUERY-параметры (поиск, сортировка, фильтрация, пагинация)
app.get('/students', (req, res) => {
    let result = [...students];
    // Поиск
    const search = req.query.search;
    if (search) {
        result = result.filter(s => s.name.toLowerCase().includes(search.toLowerCase()));
    }
    // Фильтрация
    const filter = req.query.filter;
    if (filter) {
        const [field, value] = filter.split(':');
        if (['group', 'course'].includes(field)) {
            result = result.filter(s => String(s[field]).toLowerCase() === value.toLowerCase());
        } else {
            return res.status(400).json({ error: `Фильтрация по полю '${field}' не поддерживается. Доступно: group, course` });
        }
    }
    // Сортировка
    const sort = req.query.sort;
    const order = req.query.order || 'asc';
    const allowedSortFields = ['id', 'name', 'avg_grade'];

    if (sort) {
        if (!allowedSortFields.includes(sort)) {
            return res.status(400).json({ error: `Поле сортировки должно быть одним из: ${allowedSortFields.join(', ')}` });
        }
        if (!['asc', 'desc'].includes(order)) {
            return res.status(400).json({ error: 'Параметр order должен быть asc или desc' });
        }

        result.sort((a, b) => {
            if (a[sort] < b[sort]) return order === 'desc' ? 1 : -1;
            if (a[sort] > b[sort]) return order === 'desc' ? -1 : 1;
            return 0;
        });
    }

    // Пагинация
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    if (page < 1) return res.status(400).json({ error: 'page должен быть >= 1' });
    if (limit < 1 || limit > 100) return res.status(400).json({ error: 'limit должен быть от 1 до 100' });

    const start = (page - 1) * limit;
    const paginated = result.slice(start, start + limit);

    res.json({
        count: result.length,
        page,
        limit,
        totalPages: Math.ceil(result.length / limit),
        items: paginated
    });
});
// GET /students/:id - один элемент
app.get('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    // Обработка 400 (нечисловой id)
    if (isNaN(id)) {
        return res.status(400).json({ error: 'ID должен быть числом' });
    }

    const student = students.find(s => s.id === id);
    // Обработка 404 (отсутствие элемента)
    if (!student) {
        return res.status(404).json({ error: 'Студент не найден' });
    }
    
    res.json(student);
});
// GET /students/:id/grades - вложенный ресурс
app.get('/students/:id/grades', (req, res) => {
    // Извлекаем параметр пути :id (он всегда приходит в виде строки) и приводим к числу
    const id = parseInt(req.params.id);
    
    // Валидация: если после parseInt получилось NaN (не число), возвращаем ошибку 400
    if (isNaN(id)) return res.status(400).json({ error: 'ID должен быть числом' });

    // Ищем студента в массиве по совпадению ID
    const student = students.find(s => s.id === id);
    
    // Обработка 404: если студент с таким ID не найден в базе
    if (!student) return res.status(404).json({ error: 'Студент не найден' });
    // Формируем успешный ответ.
    res.json({
        student: student.name,
        group: student.group,
        grades: [5, 4, 4, 5, 3],
        average: student.avg_grade
    });
});
// GET /groups/:group/students - элементы категории
app.get('/groups/:group/students', (req, res) => {
    // Извлекаем название группы из параметров пути
    const group = req.params.group;
    
    // Фильтруем общий массив студентов. toLowerCase() с обеих сторон для поиска
    const filtered = students.filter(s => s.group.toLowerCase() === group.toLowerCase());

    // Возвращаем JSON
    res.json({
        group,
        count: filtered.length,
        items: filtered
    });
});
// GET /categories/:catId/items/:itemId
app.get('/groups/:groupId/students/:studentId', (req, res) => {
    // Вытаскиваем параметры
    const { groupId, studentId } = req.params;
    
    // Параметры пути строки, поэтому ID студента приводим к числу
    const id = parseInt(studentId);

    // проверяем, что ID студента является корректным числом
    if (isNaN(id)) return res.status(400).json({ error: 'ID студента должен быть числом' });

    // Ищем студента по его ID, которое совпадает с запрошенным и он состоит в группе
    const student = students.find(s => 
        s.id === id && s.group.toLowerCase() === groupId.toLowerCase()
    );

    // Обработка 404: если студент с таким ID не найден именно в этой группе
    if (!student) {
        return res.status(404).json({ 
            error: `Студент с ID=${studentId} не найден в группе ${groupId}` 
        });
    }

    res.json({
        group: groupId,
        student
    });
});
// Wildcard-маршрут для обработки 404
app.use((req, res) => {
    res.status(404).json({ error: 'Маршрут не найден' });
});
// Глобальный обработчик 500
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});
// Запуск сервера
app.listen(port, () => {
    console.log(`Сервер запущен на http://localhost:${port}`);
});
```

### Проверка работы эндпоинтов

`GET http://localhost:3000/students` — список всех студентов.

<img width="1056" height="923" alt="{415A1DF3-F4B8-44AB-A4C9-4FE9C881B61E}" src="https://github.com/user-attachments/assets/7563d66a-bbc0-41f7-a835-830c74e67241" />

`GET http://localhost:3000/students/1` — Иван Иванов.

<img width="720" height="694" alt="{93978F8B-51F6-4F47-B989-43EA355E381E}" src="https://github.com/user-attachments/assets/3e9be967-5bc5-4a4b-9628-6be2485340f8" />

`GET http://localhost:3000/students/abc` — Ошибка 400.

<img width="399" height="181" alt="{0B8B1B31-0CDE-4923-9A74-6E03A08026AD}" src="https://github.com/user-attachments/assets/f151d752-d8f4-420b-a47e-9a43cf68ed1c" />

`GET http://localhost:3000/students/999` — Ошибка 404.

<img width="350" height="141" alt="{D5C3142E-D781-4E33-85ED-5097F1F8C124}" src="https://github.com/user-attachments/assets/bd08519a-d99a-4e38-a5da-30daddcc2c93" />

`GET http://localhost:3000/students/1/grades` — оценки первого студента.

<img width="384" height="187" alt="{E3F2A935-6047-4835-BF08-3F93616459E6}" src="https://github.com/user-attachments/assets/76c2de7b-5848-41c4-9114-4bdf179226b6" />

`GET http://localhost:3000/groups/ПИ-21/students` — студенты группы ПИ-21.

<img width="521" height="387" alt="{6B4BDA9D-F7AE-4E3F-8868-8A843D399E8A}" src="https://github.com/user-attachments/assets/7e4d7d4f-2d78-4fba-9db6-59c57843691c" />

Поиск: `GET http://localhost:3000/students?search=Петрова`

<img width="699" height="345" alt="{F244E489-4D76-45AF-AC8B-AE9873F0E375}" src="https://github.com/user-attachments/assets/1de5bb77-e788-4152-aed2-870771da31e4" />

Сортировка: `GET http://localhost:3000/students?sort=avg_grade&order=desc`

<img width="722" height="665" alt="{426FD2F8-45E6-4F83-9D4C-F2829B1EC96E}" src="https://github.com/user-attachments/assets/b27550e6-b28d-410e-a174-8de16d221c42" />

Пагинация: `GET http://localhost:3000/students?page=1&limit=2`

<img width="497" height="412" alt="{DCF65790-243A-431F-AA1B-9F65C1FDB610}" src="https://github.com/user-attachments/assets/6d8b994d-cf88-4332-a0a3-6f2b0b681e6f" />

Фильтрация: `GET http://localhost:3000/students?filter=course:1`

<img width="524" height="417" alt="{DD2EFA23-6847-449C-A684-A2C7B08D14DD}" src="https://github.com/user-attachments/assets/5d9aeadd-b9ea-4c72-9371-8d118c3d5917" />

Ошибка валидации: `GET http://localhost:3000/students?sort=invalid_field`

<img width="518" height="154" alt="{6229C2F9-0A5D-48B7-AF11-6EE38B181259}" src="https://github.com/user-attachments/assets/f04297ae-e5a0-4182-ac09-e3e81469e1d4" />

Статистика: `GET http://localhost:3000/students/stats`

<img width="346" height="231" alt="{91D981E8-F2B8-436D-A6A5-F985CE94CF8F}" src="https://github.com/user-attachments/assets/376e874f-b30f-4bae-9d61-4fc3fdfdef63" />

Вложенный маршрут: `GET http://localhost:3000/groups/ПИ-21/students/2` (Петрова в группе ПИ-21).

<img width="474" height="233" alt="{105CEEC7-C7FB-4F3C-8DB6-53EC189ACEDC}" src="https://github.com/user-attachments/assets/6c6fac75-9921-496c-b8da-ff8ac8aafdca" />

Обработка 404 (Wildcard): `GET http://localhost:3000/any-other-path`

<img width="341" height="143" alt="{54AE4B6A-518D-49FB-929F-F3548CDD890D}" src="https://github.com/user-attachments/assets/2cd532d4-f1e0-46c6-8490-ba05e9288e7b" />

### Итоговая структура проекта

<img width="183" height="115" alt="{A7B9A59C-635B-4E94-AA28-B5CF51672F41}" src="https://github.com/user-attachments/assets/323b3cbf-de3a-4d28-8e1a-d6cddebee631" />

## Контрольные вопросы (Продвинутый уровень)

**1. Как комбинировать параметры пути и query-параметры в одном запросе?**

Они просто указываются в URL вместе: параметры пути — до знака `?`, а query-параметры — после. 
Ппараметр пути используется для идентификации конкретного ресурса (кого именно мы ищем), а query-параметры — для настройки отображения (сортировка, фильтры).

**2. Как реализовать вложенные маршруты с несколькими уровнями?**

Вложенные маршруты задаются через слеши в пути. В Express можно прописать их напрямую, либо использовать `express.Router({ mergeParams: true })` для чистоты кода.

**3. Как обработать wildcard-маршрут и почему он должен быть последним?**

Wildcard-маршрут обрабатывает любой URL, который не подошел под остальные (обычно используется для отдачи страницы 404).
Express читает маршруты сверху вниз. Если wildcard-маршрут поставить в начало, он перехватит *все* запросы, и сервер никогда не дойдет до выполнения остальных маршрутов, прописанных ниже.

**4. Как реализовать глобальный обработчик ошибок?**

В Express глобальный обработчик ошибок — это middleware с **четырьмя** аргументами: `(err, req, res, next)`. Он должен быть объявлен в самом конце файла (после всех роутов и обработчика 404).

```javascript
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});
```

**5. Как логировать все запросы с IP-адресом клиента?**

Используется middleware, которое срабатывает до роутов. IP-адрес берется из `req.ip`.

```javascript
app.use((req, res, next) => {
    const time = new Date().toISOString();
    // Если сервер за Nginx/прокси, может потребоваться app.set('trust proxy', true);
    const ip = req.ip || req.socket.remoteAddress; 
    console.log(`[${time}] ${req.method} ${req.originalUrl} | IP: ${ip}`);
    next();
});
```

**6. Как защитить API от слишком больших значений limit?**

Нужно валидировать параметр `limit` на сервере, задавая максимально допустимое значение (например, 100). Это защищает сервер от перегрузки памяти и DoS-атак.

**7. Как реализовать статистику по коллекции?**

Создается отдельный эндпоинт (например, `/items/stats`), который не принимает ID, а агрегирует данные по всему массиву/таблице.
Эндпоинт статистики должен быть объявлен **до** эндпоинта с параметром `/:id`, иначе Express воспримет слово "stats" как ID.

**8. Как организовать структуру проекта при росте числа маршрутов?**

Когда `app.js` разрастается, используют паттерн **MVC** и модульную структуру, разделяя код на папки:
*   `routes/` (например, `students.js`, `teachers.js`) — тут используются `express.Router()`.
*   `controllers/` — логика обработки запросов.
*   `middlewares/` — валидация, логирование, авторизация.
*   `models/` — структуры данных или схемы БД.
*   `app.js` — только инициализация приложения и подключение роутов (`app.use('/api/students', studentRoutes)`).

**9. Как документировать параметры маршрутов (OpenAPI/Swagger)?**

Используются библиотеки `swagger-ui-express` и `swagger-jsdoc`. Документация пишется либо в отдельном `swagger.yaml` / `openapi.json` файле, либо прямо над роутами в виде JSDoc-комментариев.

Затем библиотека автоматически генерирует красивый веб-интерфейс (обычно по адресу `/api-docs`).

**10. Как тестировать маршруты с параметрами в Postman?**

1.  Создается новый запрос (например, `GET`).
2.  Вводится URL с переменными пути, например: `http://localhost:3000/students/:id` (Postman автоматически подсветит `:id`).
3.  В появившейся таблице **Params** (или прямо в URL) вместо `:id` подставляется нужное значение (например, `1`).
4.  Если нужны query-параметры, добавляем их в таблицу **Params** ниже (Key: `sort`, Value: `asc`) — Postman сам сформирует URL вида `?sort=asc`.
5.  Нажимаем **Send** и проверяем статус-код и ответ в нижнем окне.
