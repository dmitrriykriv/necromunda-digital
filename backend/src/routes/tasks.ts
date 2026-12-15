import { Router } from 'express';
import {
  deleteTaskRow,
  getTaskRow,
  insertTaskRow,
  listTaskRows,
  updateTaskRow,
  type TaskRow,
} from '../db.ts';

const STATUSES = ['заявлено', 'Принято', 'В работе', 'Выполнено'] as const;
const NAME_MAX = 200;
const COMMENT_MAX = 2000;
const ID = /^t[a-z0-9]+$/;

type TaskStatus = (typeof STATUSES)[number];

function isStatus(value: string): value is TaskStatus {
  return (STATUSES as readonly string[]).includes(value);
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function asText(value: unknown, max: number): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function toTask(row: TaskRow) {
  return {
    id: row.id,
    name: row.name,
    comment: row.comment,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function taskRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ tasks: listTaskRows().map(toTask) });
  });

  router.post('/', (req, res) => {
    const name = asText(req.body?.name, NAME_MAX);
    if (!name) {
      res.status(400).json({ error: 'Укажите имя' });
      return;
    }
    const status = asText(req.body?.status, 40) || 'заявлено';
    if (!isStatus(status)) {
      res.status(400).json({ error: 'Некорректный статус' });
      return;
    }
    const stamp = nowIso();
    const row: TaskRow = {
      id: newId(),
      name,
      comment: asText(req.body?.comment, COMMENT_MAX),
      status,
      created_at: stamp,
      updated_at: stamp,
    };
    insertTaskRow(row);
    res.status(201).json(toTask(row));
  });

  router.put('/:id', (req, res) => {
    const id = String(req.params.id || '');
    if (!ID.test(id) || !getTaskRow(id)) {
      res.status(404).json({ error: 'Задача не найдена' });
      return;
    }
    const name = asText(req.body?.name, NAME_MAX);
    if (!name) {
      res.status(400).json({ error: 'Укажите имя' });
      return;
    }
    const status = asText(req.body?.status, 40);
    if (!isStatus(status)) {
      res.status(400).json({ error: 'Некорректный статус' });
      return;
    }
    const fields = {
      name,
      comment: asText(req.body?.comment, COMMENT_MAX),
      status,
      updated_at: nowIso(),
    };
    updateTaskRow(id, fields);
    const row = getTaskRow(id);
    res.json(toTask(row as TaskRow));
  });

  router.delete('/:id', (req, res) => {
    const id = String(req.params.id || '');
    if (!ID.test(id) || !deleteTaskRow(id)) {
      res.status(404).json({ error: 'Задача не найдена' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
