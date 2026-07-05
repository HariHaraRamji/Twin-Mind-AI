import { promises as fs } from 'fs';
import path from 'path';
import { GmailRule, ExecutionLog, BrainDocument } from './src/types';

const DB_PATH = path.join(process.cwd(), 'db.json');

interface DatabaseSchema {
  tokens: {
    googleAccessToken: string | null;
    googleEmail: string | null;
    githubToken: string | null;
    githubUsername: string | null;
    googleLastSync: string | null;
    githubLastSync: string | null;
  };
  rules: GmailRule[];
  logs: ExecutionLog[];
  documents: BrainDocument[];
}

const DEFAULT_DB: DatabaseSchema = {
  tokens: {
    googleAccessToken: null,
    googleEmail: null,
    githubToken: null,
    githubUsername: null,
    googleLastSync: null,
    githubLastSync: null,
  },
  rules: [
    {
      id: 'rule-1',
      trigger: 'If an email mentions an interview, offer, or exam',
      template: 'Thank you for your email regarding the opportunity. I would love to confirm a convenient time to connect. I will confirm by this evening.',
      active: true,
    },
    {
      id: 'rule-2',
      trigger: 'If an email asks for a resume or CV',
      template: 'Hi there, thanks for reaching out! I would be glad to share my resume. You can access my portfolio and details online, or we can coordinate a call to discuss.',
      active: false,
    }
  ],
  logs: [
    {
      id: 'log-1',
      type: 'gmail_reply',
      actionName: 'Gmail Auto-Reply',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      status: 'success',
      explanation: 'Matched incoming email from recruitment@company.com containing "interview scheduling". Sent auto-reply.',
    },
    {
      id: 'log-2',
      type: 'drive_action',
      actionName: 'PDF Summarize',
      timestamp: new Date(Date.now() - 7200000).toISOString(),
      status: 'success',
      explanation: 'Successfully summarized "project_proposal.pdf" and generated 3 key insights.',
    }
  ],
  documents: []
};

async function ensureDbExists(): Promise<void> {
  try {
    await fs.access(DB_PATH);
  } catch {
    await fs.writeFile(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2), 'utf-8');
  }
}

export async function readDb(): Promise<DatabaseSchema> {
  await ensureDbExists();
  try {
    const data = await fs.readFile(DB_PATH, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading db.json, returning default:', err);
    return DEFAULT_DB;
  }
}

export async function writeDb(db: DatabaseSchema): Promise<void> {
  try {
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing to db.json:', err);
  }
}

export async function addLog(log: Omit<ExecutionLog, 'id' | 'timestamp'>): Promise<ExecutionLog> {
  const db = await readDb();
  const newLog: ExecutionLog = {
    ...log,
    id: `log-${Math.random().toString(36).substring(2, 9)}`,
    timestamp: new Date().toISOString()
  };
  db.logs.unshift(newLog); // Put new logs at the top
  // Cap at 100 logs
  if (db.logs.length > 100) {
    db.logs = db.logs.slice(0, 100);
  }
  await writeDb(db);
  return newLog;
}
