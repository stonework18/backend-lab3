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
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'ID должен быть числом' });

    const student = students.find(s => s.id === id);
    if (!student) return res.status(404).json({ error: 'Студент не найден' });

    res.json({
        student: student.name,
        group: student.group,
        grades: [5, 4, 4, 5, 3],
        average: student.avg_grade
    });
});
// GET /groups/:group/students - элементы категории
app.get('/groups/:group/students', (req, res) => {
    const group = req.params.group;
    const filtered = students.filter(s => s.group.toLowerCase() === group.toLowerCase());

    res.json({
        group,
        count: filtered.length,
        items: filtered
    });
});
// GET /categories/:catId/items/:itemId
app.get('/groups/:groupId/students/:studentId', (req, res) => {
    const { groupId, studentId } = req.params;
    const id = parseInt(studentId);

    if (isNaN(id)) return res.status(400).json({ error: 'ID студента должен быть числом' });

    const student = students.find(s => 
        s.id === id && s.group.toLowerCase() === groupId.toLowerCase()
    );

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