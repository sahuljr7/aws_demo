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