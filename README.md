Serverless Task Manager API — Demo Project

> A complete demo project that implements a CRUD Task API using Express, wrapped for AWS Lambda with @vendia/serverless-express, and using DynamoDB for storage. Includes Postman collection and README.

---

Repo file tree

serverless-task-manager-demo/
├── package.json
├── README.md
├── postman_collection.json
├── src/
│   ├── app.js           # Express app and routes
│   ├── lambda.js        # Lambda handler wrapping Express
│   ├── db.js            # DynamoDB helper functions
│   └── server.js        # local server runner (dev only)
└── .gitignore

---

package.json

{
  "name": "serverless-task-manager-demo",
  "version": "1.0.0",
  "description": "Demo Serverless Task Manager API (Express + Lambda + DynamoDB)",
  "main": "src/lambda.js",
  "scripts": {
    "start": "node src/server.js",
    "start:local": "node src/server.js",
    "lint": "echo \"no lint configured\"",
    "package": "zip -r function.zip . -x node_modules/aws-sdk/**",
    "test": "echo \"no tests\""
  },
  "dependencies": {
    "@aws-sdk/client-dynamodb": "^3.XX.0",
    "@aws-sdk/lib-dynamodb": "^3.XX.0",
    "@vendia/serverless-express": "^4.0.0",
    "express": "^4.18.2",
    "uuid": "^9.0.0"
  }
}

> Note: Replace ^3.XX.0 with the latest AWS SDK v3 minor you prefer (install via npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb). aws-sdk (v2) is available by default on Lambda, but here we use AWS SDK v3.

---

src/app.js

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

---

src/db.js

// src/db.js
// DynamoDB helper functions using AWS SDK v3 and DocumentClient wrapper

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, ScanCommand, GetCommand, UpdateCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');

// TABLE NAME: TASKS_TABLE (use env var or default)
const TABLE_NAME = process.env.TASKS_TABLE || 'TasksTable';

const client = new DynamoDBClient({});
const ddb = DynamoDBDocumentClient.from(client);

async function createTask(task) {
  const params = {
    TableName: TABLE_NAME,
    Item: task
  };
  await ddb.send(new PutCommand(params));
  return task;
}

async function getTasks() {
  const params = { TableName: TABLE_NAME };
  const res = await ddb.send(new ScanCommand(params));
  return res.Items || [];
}

async function getTaskById(taskId) {
  const params = {
    TableName: TABLE_NAME,
    Key: { taskId }
  };
  const res = await ddb.send(new GetCommand(params));
  return res.Item || null;
}

async function updateTask(taskId, updates) {
  // build update expression
  const setParts = [];
  const exprAttrNames = {};
  const exprAttrVals = {};
  let idx = 0;
  for (const k of Object.keys(updates)) {
    idx++;
    const nameKey = `#k${idx}`;
    const valKey = `:v${idx}`;
    setParts.push(`${nameKey} = ${valKey}`);
    exprAttrNames[nameKey] = k;
    exprAttrVals[valKey] = updates[k];
  }
  const UpdateExpression = 'SET ' + setParts.join(', ');

  const params = {
    TableName: TABLE_NAME,
    Key: { taskId },
    UpdateExpression,
    ExpressionAttributeNames: exprAttrNames,
    ExpressionAttributeValues: exprAttrVals,
    ReturnValues: 'ALL_NEW'
  };

  const res = await ddb.send(new UpdateCommand(params));
  return res.Attributes || null;
}

async function deleteTask(taskId) {
  const params = {
    TableName: TABLE_NAME,
    Key: { taskId },
    ReturnValues: 'ALL_OLD'
  };
  const res = await ddb.send(new DeleteCommand(params));
  return !!res.Attributes;
}

module.exports = {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask
};


---

src/lambda.js

// src/lambda.js
const serverlessExpress = require('@vendia/serverless-express');
const app = require('./app');

exports.handler = serverlessExpress({ app });

> @vendia/serverless-express will adapt the Express app to Lambda events. When deploying, set handler to src/lambda.handler.

---

src/server.js (local dev)

// src/server.js
const app = require('./app');
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server listening on http://localhost:${port}`));

---

DynamoDB table

Create a table named TasksTable (or set TASKS_TABLE env var to your table name) with primary key taskId (String). Example using AWS CLI:

aws dynamodb create-table \
  --table-name TasksTable \
  --attribute-definitions AttributeName=taskId,AttributeType=S \
  --key-schema AttributeName=taskId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST


---

Environment variables (for Lambda / local)

TASKS_TABLE — DynamoDB table name (default: TasksTable).

AWS credentials (for local testing): AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION.

When running locally and targeting real DynamoDB, ensure AWS credentials are configured (profile, env vars, or role).


---

Deploying to AWS (simple ZIP upload)

1. Install dependencies: npm install --production.

2. Create a zip excluding local dev files: npm run package (script defined in package.json).


3. Create Lambda function (or update) using AWS CLI or console. Make sure the handler is src/lambda.handler and runtime is nodejs18.x (or nodejs20.x depending on availability).


4. Set environment variable TASKS_TABLE on Lambda.


5. Create an HTTP API in API Gateway and add a single integration to the Lambda function. Configure routes for /tasks and /tasks/{taskId} for methods GET, POST, PUT, DELETE.

> Alternatively use SAM, Serverless Framework, or AWS CDK to automate provisioning. This README keeps steps intentionally simple.

---

Postman collection (postman_collection.json)

{
  "info": { "name": "Task Manager API", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
  "item": [
    {
      "name": "Create Task",
      "request": {
        "method": "POST",
        "header": [{ "key": "Content-Type", "value": "application/json" }],
        "body": { "mode": "raw", "raw": "{ \"title\": \"Buy milk\", \"description\": \"2 liters\" }" },
        "url": { "raw": "{{baseUrl}}/tasks", "host": ["{{baseUrl}}"], "path": ["tasks"] }
      }
    },
    {
      "name": "Get All Tasks",
      "request": { "method": "GET", "url": { "raw": "{{baseUrl}}/tasks", "host": ["{{baseUrl}}"], "path": ["tasks"] } }
    },
    {
      "name": "Get Task",
      "request": { "method": "GET", "url": { "raw": "{{baseUrl}}/tasks/:taskId", "host": ["{{baseUrl}}"], "path": ["tasks", ":taskId"] } }
    },
    {
      "name": "Update Task",
      "request": { "method": "PUT", "header": [{ "key": "Content-Type", "value": "application/json" }], "body": { "mode": "raw", "raw": "{ \"status\": \"completed\" }" }, "url": { "raw": "{{baseUrl}}/tasks/:taskId", "host": ["{{baseUrl}}"], "path": ["tasks", ":taskId"] } }
    },
    {
      "name": "Delete Task",
      "request": { "method": "DELETE", "url": { "raw": "{{baseUrl}}/tasks/:taskId", "host": ["{{baseUrl}}"], "path": ["tasks", ":taskId"] } }
    }
  ],
  "variable": [ { "key": "baseUrl", "value": "http://localhost:3000" } ]
}


---

README.md (short)

# Serverless Task Manager API

Run locally:

1. Install deps: `npm install`.
2. Create a DynamoDB table named `TasksTable` or set `TASKS_TABLE` env var.
3. Start locally: `npm run start:local` (runs Express on port 3000).

API endpoints:
- POST /tasks
- GET /tasks
- GET /tasks/:taskId
- PUT /tasks/:taskId
- DELETE /tasks/:taskId

Deploy to Lambda:
- Zip the project (exclude dev files), upload to Lambda using handler `src/lambda.handler`.
- Configure environment variable `TASKS_TABLE`.
- Create API Gateway HTTP API and integrate with Lambda.

Test with Postman: import `postman_collection.json` and set `baseUrl` to your local server or API Gateway URL.


---

Notes & Tips

For development without AWS, you can run DynamoDB Local and point AWS_REGION and endpoint via environment variables when creating DynamoDBClient.

Validation is intentionally minimal to keep the demo focused on serverless wiring. Add input validation and proper error handling for production.

Consider adding paging to getTasks (Scan is used for simplicity).

---

If you'd like, I can:

generate the repository ZIP for download,

produce a CloudFormation/SAM template to automate deployment,

add input validation and unit tests,

or switch storage to an in-memory option instead of DynamoDB.


Tell me which of those you'd like next and I'll add it directly into this repo doc.

Done — I created a complete project document titled Serverless-task-manager-demo (includes full Express app, DynamoDB helpers, Lambda handler, Postman collection and README). Open the Serverless-task-manager-demo canvas on the right to view and download the code.
