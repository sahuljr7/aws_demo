// src/app.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('./db');

const app = express();
app.use(express.json());

// Helpers
function now() {
  return new Date().toISOString();
}

// POST /tasks -> create task
app.post('/tasks', async (req, res) => {
  try {
    const { title, description, status } = req.body;
    if (!title) return res.status(400).json({ message: 'title is required' });

    const task = {
      taskId: uuidv4(),
      title,
      description: description || '',
      status: status || 'pending',
      createdAt: now(),
      updatedAt: now()
    };

    await db.createTask(task);
    return res.status(201).json(task);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'internal error' });
  }
});

// GET /tasks -> list tasks
app.get('/tasks', async (req, res) => {
  try {
    const tasks = await db.getTasks();
    return res.json(tasks);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'internal error' });
  }
});

// GET /tasks/:taskId -> single task
app.get('/tasks/:taskId', async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await db.getTaskById(taskId);
    if (!task) return res.status(404).json({ message: 'task not found' });
    return res.json(task);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'internal error' });
  }
});

// PUT /tasks/:taskId -> update task
app.put('/tasks/:taskId', async (req, res) => {
  try {
    const { taskId } = req.params;
    const updates = req.body || {};
    const allowed = ['title', 'description', 'status'];
    const payload = {};
    for (const k of allowed) if (k in updates) payload[k] = updates[k];
    if (Object.keys(payload).length === 0) return res.status(400).json({ message: 'no updatable fields' });

    payload.updatedAt = now();

    const updated = await db.updateTask(taskId, payload);
    if (!updated) return res.status(404).json({ message: 'task not found' });
    return res.json(updated);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'internal error' });
  }
});

// DELETE /tasks/:taskId -> delete
app.delete('/tasks/:taskId', async (req, res) => {
  try {
    const { taskId } = req.params;
    const removed = await db.deleteTask(taskId);
    if (!removed) return res.status(404).json({ message: 'task not found' });
    return res.status(204).send();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'internal error' });
  }
});

module.exports = app;
