import express from 'express';
import path from 'path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { readDb, writeDb, addLog } from './server-db';
import { processDocumentWithGemini } from './document-parser';
import { BrainDocument } from './src/types';
import * as dotenv from 'dotenv';
import { exec } from 'child_process';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Set up Gemini AI client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Configure Multer for document uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 } // 25MB limit
});

// Helper for Cosine Similarity
function cosineSimilarity(A: number[], B: number[]): number {
  if (!A || !B || A.length !== B.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < A.length; i++) {
    dotProduct += A[i] * B[i];
    normA += A[i] * A[i];
    normB += B[i] * B[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Extract email body recursively from Gmail payload
function extractEmailBody(payload: any): string {
  if (payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64').toString('utf-8');
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      const result = extractEmailBody(part);
      if (result) return result;
    }
  }
  return '';
}

// ==========================================
// API ROUTES
// ==========================================

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Get current connections status
app.get('/api/connections', async (req, res) => {
  const db = await readDb();
  res.json({
    gmail: {
      connected: !!db.tokens.googleAccessToken,
      lastSync: db.tokens.googleLastSync || undefined,
      email: db.tokens.googleEmail || undefined
    },
    drive: {
      connected: !!db.tokens.googleAccessToken,
      lastSync: db.tokens.googleLastSync || undefined,
      email: db.tokens.googleEmail || undefined
    },
    github: {
      connected: !!db.tokens.githubToken,
      lastSync: db.tokens.githubLastSync || undefined,
      email: db.tokens.githubUsername || undefined
    }
  });
});

// Post Google auth credentials
app.post('/api/auth/google-token', async (req, res) => {
  const { accessToken, email } = req.body;
  if (!accessToken) {
    return res.status(400).json({ error: 'Access token is required' });
  }

  const db = await readDb();
  db.tokens.googleAccessToken = accessToken;
  db.tokens.googleEmail = email || 'google.user@gmail.com';
  db.tokens.googleLastSync = new Date().toISOString();
  await writeDb(db);

  await addLog({
    type: 'gmail_reply',
    actionName: 'Google Account Connection',
    status: 'success',
    explanation: `Successfully connected Google Account (${db.tokens.googleEmail}) for Gmail & Drive.`
  });

  res.json({ success: true, email: db.tokens.googleEmail });
});

// Post GitHub credentials (accept token and optionally username)
app.post('/api/auth/github-token', async (req, res) => {
  const { token, username } = req.body;
  if (!token) {
    return res.status(400).json({ error: 'Token is required' });
  }

  const db = await readDb();
  db.tokens.githubToken = token;
  db.tokens.githubUsername = username || 'github-user';
  db.tokens.githubLastSync = new Date().toISOString();
  await writeDb(db);

  await addLog({
    type: 'github_push',
    actionName: 'GitHub Connection',
    status: 'success',
    explanation: `Connected GitHub account "${db.tokens.githubUsername}" via Personal Access Token.`
  });

  res.json({ success: true, username: db.tokens.githubUsername });
});

// Disconnect an app
app.post('/api/auth/disconnect', async (req, res) => {
  const { app: appName } = req.body;
  const db = await readDb();

  if (appName === 'google' || appName === 'gmail' || appName === 'drive') {
    db.tokens.googleAccessToken = null;
    db.tokens.googleEmail = null;
    db.tokens.googleLastSync = null;
    await addLog({
      type: 'gmail_reply',
      actionName: 'Google Disconnection',
      status: 'success',
      explanation: 'Disconnected Google Account. Auto-reply and Drive actions are now paused.'
    });
  } else if (appName === 'github') {
    db.tokens.githubToken = null;
    db.tokens.githubUsername = null;
    db.tokens.githubLastSync = null;
    await addLog({
      type: 'github_push',
      actionName: 'GitHub Disconnection',
      status: 'success',
      explanation: 'Disconnected GitHub account. Code deployments are now paused.'
    });
  }

  await writeDb(db);
  res.json({ success: true });
});

// Manage Gmail rules
app.get('/api/rules', async (req, res) => {
  const db = await readDb();
  res.json(db.rules);
});

app.post('/api/rules', async (req, res) => {
  const { trigger, template } = req.body;
  if (!trigger || !template) {
    return res.status(400).json({ error: 'Trigger and template are required' });
  }

  const db = await readDb();
  const newRule = {
    id: `rule-${Math.random().toString(36).substring(2, 9)}`,
    trigger,
    template,
    active: true
  };
  db.rules.push(newRule);
  await writeDb(db);

  res.json(newRule);
});

app.put('/api/rules/:id', async (req, res) => {
  const { id } = req.params;
  const { trigger, template, active } = req.body;

  const db = await readDb();
  const ruleIndex = db.rules.findIndex(r => r.id === id);
  if (ruleIndex === -1) {
    return res.status(404).json({ error: 'Rule not found' });
  }

  db.rules[ruleIndex] = {
    ...db.rules[ruleIndex],
    ...(trigger !== undefined && { trigger }),
    ...(template !== undefined && { template }),
    ...(active !== undefined && { active })
  };

  await writeDb(db);
  res.json(db.rules[ruleIndex]);
});

app.delete('/api/rules/:id', async (req, res) => {
  const { id } = req.params;
  const db = await readDb();
  db.rules = db.rules.filter(r => r.id !== id);
  await writeDb(db);
  res.json({ success: true });
});

// Logs API
app.get('/api/logs', async (req, res) => {
  const db = await readDb();
  res.json(db.logs);
});

// Clear all logs
app.post('/api/logs/clear', async (req, res) => {
  const db = await readDb();
  db.logs = [];
  await writeDb(db);
  res.json({ success: true });
});

// ==========================================
// GOOGLE DRIVE ENDPOINTS
// ==========================================

app.get('/api/drive/search', async (req, res) => {
  const { q } = req.query;
  const db = await readDb();
  const token = db.tokens.googleAccessToken;

  if (!token) {
    return res.status(401).json({ error: 'Google account not connected.' });
  }

  try {
    const queryStr = q ? `name contains '${q}' and trashed = false` : "mimeType != 'application/vnd.google-apps.folder' and trashed = false";
    const googleRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(queryStr)}&fields=files(id,name,mimeType,modifiedTime)&pageSize=15`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!googleRes.ok) {
      const errText = await googleRes.text();
      console.error('Google Drive search failed:', errText);
      throw new Error('Google Drive search failed.');
    }

    const data = await googleRes.json();
    res.json(data.files || []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/drive/summarize', async (req, res) => {
  const { fileId, fileName, saveBack, saveFolderId } = req.body;
  const db = await readDb();
  const token = db.tokens.googleAccessToken;

  if (!token) {
    return res.status(401).json({ error: 'Google account not connected.' });
  }

  try {
    // 1. Fetch file content from Drive
    const driveFileRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!driveFileRes.ok) {
      throw new Error(`Failed to download file from Drive: ${driveFileRes.statusText}`);
    }

    const fileBuffer = Buffer.from(await driveFileRes.arrayBuffer());

    // 2. Pass to Gemini for Summary
    const base64Data = fileBuffer.toString('base64');
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: 'application/pdf'
          }
        },
        'Please generate a thorough and concise summary of this document, structured in 3-4 bullet points. Give it a bold title at the start.'
      ]
    });

    const summaryText = response.text || 'Summary could not be generated.';

    // 3. Save Back to Drive option
    let savedFile = null;
    if (saveBack) {
      const boundary = 'foo_bar_baz';
      const metadata = {
        name: `Summary - ${fileName}.txt`,
        mimeType: 'text/plain',
        parents: saveFolderId ? [saveFolderId] : undefined
      };

      const multipartBody = [
        `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
        `\r\n--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${summaryText}\r\n`,
        `\r\n--${boundary}--\r\n`
      ].join('');

      const saveRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body: multipartBody
      });

      if (saveRes.ok) {
        savedFile = await saveRes.json();
      }
    }

    await addLog({
      type: 'drive_action',
      actionName: 'PDF Summarization',
      status: 'success',
      explanation: `Successfully summarized file "${fileName}" via Drive API & Gemini API.${savedFile ? ' Saved summary back as a new text file.' : ''}`
    });

    res.json({ summary: summaryText, savedFile });
  } catch (err: any) {
    console.error('Summarize error:', err);
    await addLog({
      type: 'drive_action',
      actionName: 'PDF Summarization',
      status: 'fail',
      explanation: `Failed to summarize "${fileName}": ${err.message}`
    });
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/drive/create-folder', async (req, res) => {
  const { folderName } = req.body;
  const db = await readDb();
  const token = db.tokens.googleAccessToken;

  if (!token) {
    return res.status(401).json({ error: 'Google account not connected.' });
  }

  try {
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder'
      })
    });

    if (!createRes.ok) {
      throw new Error(`Failed to create folder: ${await createRes.text()}`);
    }

    const folder = await createRes.json();

    await addLog({
      type: 'drive_action',
      actionName: 'Create Drive Folder',
      status: 'success',
      explanation: `Created Google Drive folder "${folderName}" (ID: ${folder.id}) successfully.`
    });

    res.json(folder);
  } catch (err: any) {
    await addLog({
      type: 'drive_action',
      actionName: 'Create Drive Folder',
      status: 'fail',
      explanation: `Failed to create folder "${folderName}": ${err.message}`
    });
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/drive/save-report', async (req, res) => {
  const { folderId } = req.body;
  const db = await readDb();
  const token = db.tokens.googleAccessToken;

  if (!token) {
    return res.status(401).json({ error: 'Google account not connected.' });
  }

  try {
    // Generate AI Report of automation logs
    const activeRules = db.rules.filter(r => r.active).length;
    const totalLogs = db.logs.length;
    const successLogs = db.logs.filter(l => l.status === 'success').length;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: `Generate a high-profile automation activity report for this week.
Stats:
- Active rules: ${activeRules}
- Total automation runs: ${totalLogs}
- Successful executions: ${successLogs}

Make it sound highly professional, executive summary style, with a brief table-of-contents or bullet-points. Provide the content as beautiful plain text.`
    });

    const reportText = response.text || 'Failed to generate report text.';

    const boundary = 'report_boundary';
    const metadata = {
      name: `Automation Report - ${new Date().toLocaleDateString()}.txt`,
      mimeType: 'text/plain',
      parents: folderId ? [folderId] : undefined
    };

    const multipartBody = [
      `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `\r\n--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${reportText}\r\n`,
      `\r\n--${boundary}--\r\n`
    ].join('');

    const saveRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    });

    if (!saveRes.ok) {
      throw new Error(`Failed to save report: ${await saveRes.text()}`);
    }

    const reportFile = await saveRes.json();

    await addLog({
      type: 'drive_action',
      actionName: 'Save AI Report',
      status: 'success',
      explanation: `Successfully generated weekly AI Automation report and saved it to Google Drive.`
    });

    res.json(reportFile);
  } catch (err: any) {
    await addLog({
      type: 'drive_action',
      actionName: 'Save AI Report',
      status: 'fail',
      explanation: `Failed to save automation report: ${err.message}`
    });
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// GITHUB ACTIONS ENDPOINTS
// ==========================================

app.get('/api/github/repos', async (req, res) => {
  const db = await readDb();
  const token = db.tokens.githubToken;

  if (!token) {
    return res.status(401).json({ error: 'GitHub account not connected.' });
  }

  try {
    const reposRes = await fetch('https://api.github.com/user/repos?per_page=100&sort=updated', {
      headers: {
        Authorization: `token ${token}`,
        'User-Agent': 'TwinMind-AI'
      }
    });

    if (!reposRes.ok) {
      throw new Error(`Failed to fetch repos: ${reposRes.statusText}`);
    }

    const repos = await reposRes.json();
    const formatted = repos.map((r: any) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      owner: r.owner.login
    }));

    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/github/push', async (req, res) => {
  const { repoFullName, files, commitMessage } = req.body;
  const db = await readDb();
  const token = db.tokens.githubToken;

  if (!token) {
    return res.status(401).json({ error: 'GitHub account not connected.' });
  }

  if (!repoFullName || !files || !files.length) {
    return res.status(400).json({ error: 'Repository and files are required.' });
  }

  try {
    const headers = {
      Authorization: `token ${token}`,
      'User-Agent': 'TwinMind-AI',
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    };

    // 1. Get latest commit SHA of default branch (usually main or master)
    // First, fetch repo details to check the default branch
    const repoInfoRes = await fetch(`https://api.github.com/repos/${repoFullName}`, { headers });
    if (!repoInfoRes.ok) {
      throw new Error(`Repo not found: ${repoFullName}`);
    }
    const repoInfo = await repoInfoRes.json();
    const defaultBranch = repoInfo.default_branch || 'main';

    const branchRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/ref/heads/${defaultBranch}`, { headers });
    let latestCommitSha = '';
    let baseTreeSha = '';

    if (branchRes.ok) {
      const branchData = await branchRes.json();
      latestCommitSha = branchData.object.sha;

      // Get Tree SHA of this commit
      const commitRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/commits/${latestCommitSha}`, { headers });
      const commitData = await commitRes.json();
      baseTreeSha = commitData.tree.sha;
    }

    // 2. Create blobs for each file
    const treeItems = [];
    for (const file of files) {
      const blobRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/blobs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: file.content,
          encoding: 'utf-8'
        })
      });

      if (!blobRes.ok) {
        throw new Error(`Failed to create blob for file: ${file.path}`);
      }

      const blobData = await blobRes.json();
      treeItems.push({
        path: file.path,
        mode: '100644',
        type: 'blob',
        sha: blobData.sha
      });
    }

    // 3. Create a new Tree
    const treePayload: any = { tree: treeItems };
    if (baseTreeSha) {
      treePayload.base_tree = baseTreeSha;
    }

    const newTreeRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/trees`, {
      method: 'POST',
      headers,
      body: JSON.stringify(treePayload)
    });

    if (!newTreeRes.ok) {
      throw new Error(`Failed to create tree: ${await newTreeRes.text()}`);
    }

    const newTreeData = await newTreeRes.json();
    const newTreeSha = newTreeData.sha;

    // 4. Create commit
    const commitPayload: any = {
      message: commitMessage || 'Pushed folder via TwinMind AI',
      tree: newTreeSha
    };
    if (latestCommitSha) {
      commitPayload.parents = [latestCommitSha];
    }

    const newCommitRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/commits`, {
      method: 'POST',
      headers,
      body: JSON.stringify(commitPayload)
    });

    if (!newCommitRes.ok) {
      throw new Error(`Failed to create commit: ${await newCommitRes.text()}`);
    }

    const newCommitData = await newCommitRes.json();
    const newCommitSha = newCommitData.sha;

    // 5. Update reference
    const refPayload = {
      sha: newCommitSha,
      force: true
    };

    const refUrl = branchRes.ok 
      ? `https://api.github.com/repos/${repoFullName}/git/refs/heads/${defaultBranch}`
      : `https://api.github.com/repos/${repoFullName}/git/refs`;
    
    const finalPayload = branchRes.ok ? refPayload : { ref: `refs/heads/${defaultBranch}`, sha: newCommitSha };

    const updateRefRes = await fetch(refUrl, {
      method: branchRes.ok ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify(finalPayload)
    });

    if (!updateRefRes.ok) {
      throw new Error(`Failed to update branch reference: ${await updateRefRes.text()}`);
    }

    await addLog({
      type: 'github_push',
      actionName: 'GitHub Folder Deployment',
      status: 'success',
      explanation: `Successfully committed and pushed ${files.length} files to "${repoFullName}" (${defaultBranch} branch). Commit SHA: ${newCommitSha.substring(0, 7)}.`
    });

    res.json({ success: true, commitSha: newCommitSha, filesPushed: files.length });
  } catch (err: any) {
    console.error('GitHub Push Error:', err);
    await addLog({
      type: 'github_push',
      actionName: 'GitHub Folder Deployment',
      status: 'fail',
      explanation: `Failed pushing files to GitHub repository: ${err.message}`
    });
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// DIGITAL BRAIN ENDPOINTS
// ==========================================

// Upload and analyze documents
app.post('/api/brain/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  const { originalname, buffer } = req.file;
  const extension = path.extname(originalname).toLowerCase();
  let type: 'pdf' | 'docx' | 'pptx' = 'pdf';

  if (extension === '.docx') type = 'docx';
  else if (extension === '.pptx') type = 'pptx';
  else if (extension !== '.pdf') {
    return res.status(400).json({ error: 'Invalid file type. Only PDF, DOCX, and PPTX are supported.' });
  }

  try {
    // 1. Parse document, extract text, generate summary, generate tags using Gemini
    const { text, summary, tags } = await processDocumentWithGemini(buffer, originalname, type, ai);

    // 2. Generate vector embedding using gemini-embedding-2-preview
    let embedding: number[] = [];
    try {
      const embedRes = await ai.models.embedContent({
        model: 'gemini-embedding-2-preview',
        contents: text.substring(0, 8000) // Embed first 8k chars
      });
      embedding = (embedRes as any).embedding?.values || (embedRes as any).embeddings?.[0]?.values || [];
    } catch (embErr) {
      console.error('Embedding generation failed:', embErr);
      // Fallback: simple deterministic hash vector for similarity
      embedding = new Array(768).fill(0).map((_, i) => Math.sin(originalname.length + i));
    }

    // 3. Save to database
    const db = await readDb();
    const newDoc: BrainDocument = {
      id: `doc-${Math.random().toString(36).substring(2, 9)}`,
      name: originalname,
      type,
      summary,
      tags,
      text,
      embedding,
      uploadedAt: new Date().toISOString()
    };

    db.documents.push(newDoc);
    await writeDb(db);

    await addLog({
      type: 'drive_action',
      actionName: 'Digital Brain Upload',
      status: 'success',
      explanation: `Uploaded and indexed "${originalname}" in the Digital Brain. AI extracted ${tags.length} tags and generated a summary.`
    });

    res.json(newDoc);
  } catch (err: any) {
    console.error('File Upload Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// List all documents
app.get('/api/brain/documents', async (req, res) => {
  const db = await readDb();
  // Don't send huge file text or embedding vectors to save bandwidth
  const briefDocs = db.documents.map(d => ({
    id: d.id,
    name: d.name,
    type: d.type,
    summary: d.summary,
    tags: d.tags,
    uploadedAt: d.uploadedAt
  }));
  res.json(briefDocs);
});

// Delete a document
app.delete('/api/brain/documents/:id', async (req, res) => {
  const { id } = req.params;
  const db = await readDb();
  const doc = db.documents.find(d => d.id === id);
  db.documents = db.documents.filter(d => d.id !== id);
  await writeDb(db);

  if (doc) {
    await addLog({
      type: 'drive_action',
      actionName: 'Digital Brain Delete',
      status: 'success',
      explanation: `Removed document "${doc.name}" from Digital Brain memory.`
    });
  }

  res.json({ success: true });
});

// Quick Action: Re-summarize, Extract Skills, Find similar
app.post('/api/brain/documents/:id/action', async (req, res) => {
  const { id } = req.params;
  const { action } = req.body;

  const db = await readDb();
  const docIndex = db.documents.findIndex(d => d.id === id);
  if (docIndex === -1) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  const doc = db.documents[docIndex];

  try {
    if (action === 're-summarize') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: `Create a comprehensive, direct, and detailed 4-sentence summary of this document text. Name: ${doc.name}.
Text:
${doc.text.substring(0, 10000)}`
      });

      doc.summary = response.text || doc.summary;
      await writeDb(db);

      await addLog({
        type: 'drive_action',
        actionName: 'Re-summarize Doc',
        status: 'success',
        explanation: `Successfully updated the AI summary for "${doc.name}".`
      });

      return res.json({ doc });
    } 
    
    if (action === 'extract-skills') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: `Review this document. Extract a robust list of professional skills, specialized technologies, tools, methodologies, and concepts explicitly mentioned. Return them in JSON format.
Text:
${doc.text.substring(0, 10000)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              skills: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'List of extracted skills or technologies.'
              }
            },
            required: ['skills']
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      const skills = parsed.skills || [];

      // Add unique skills to tags
      const currentTags = new Set(doc.tags);
      skills.forEach((s: string) => currentTags.add(s.toLowerCase()));
      doc.tags = Array.from(currentTags).slice(0, 10);
      await writeDb(db);

      await addLog({
        type: 'drive_action',
        actionName: 'Extract Skills',
        status: 'success',
        explanation: `Extracted professional skills from "${doc.name}" and mapped them to tags: ${skills.join(', ')}.`
      });

      return res.json({ doc, extracted: skills });
    }

    if (action === 'similar') {
      // Find other docs with the highest cosine similarity
      const docEmbed = doc.embedding;
      const scores = db.documents
        .filter(d => d.id !== id)
        .map(d => ({
          id: d.id,
          name: d.name,
          similarity: cosineSimilarity(docEmbed, d.embedding)
        }))
        .sort((a, b) => b.similarity - a.similarity);

      return res.json({ similar: scores.slice(0, 3) });
    }

    res.status(400).json({ error: 'Invalid action.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Semantic Search & Cross-document Q&A
app.post('/api/brain/search', async (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required.' });
  }

  const db = await readDb();
  if (!db.documents.length) {
    return res.json({ answer: 'No documents uploaded yet. Please upload PDF, DOCX or PPTX files first.', sources: [] });
  }

  try {
    // 1. Embed query
    const embedRes = await ai.models.embedContent({
      model: 'gemini-embedding-2-preview',
      contents: query
    });
    const queryEmbedding = (embedRes as any).embedding?.values || (embedRes as any).embeddings?.[0]?.values;

    if (!queryEmbedding) {
      throw new Error('Could not compute search query embedding.');
    }

    // 2. Score documents
    const docScores = db.documents.map(d => {
      const score = cosineSimilarity(queryEmbedding, d.embedding);
      
      // Extract a simple snippet matching some words or just start of document
      const words = query.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
      let snippet = d.text.substring(0, 300) + '...';
      if (words.length > 0) {
        const index = d.text.toLowerCase().indexOf(words[0]);
        if (index !== -1) {
          const start = Math.max(0, index - 100);
          const end = Math.min(d.text.length, index + 200);
          snippet = '...' + d.text.substring(start, end).replace(/\n/g, ' ') + '...';
        }
      }

      return {
        id: d.id,
        name: d.name,
        score,
        snippet,
        fullText: d.text
      };
    });

    // Sort and filter to best matches
    const bestMatches = docScores
      .filter(m => m.score > 0.1) // Minimum threshold
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (bestMatches.length === 0) {
      return res.json({
        answer: 'No relevant information found matching your query in the uploaded documents.',
        sources: []
      });
    }

    // 3. Ask Gemini to answer the question based on the best matching documents context
    const contextStr = bestMatches
      .map(m => `--- Document: "${m.name}" ---\n${m.fullText.substring(0, 5000)}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: `You are TwinMind AI. Your user asked: "${query}"
Answer their question directly and objectively based ONLY on the provided document contexts below.
Always cite the specific document names at the end of relevant points.
If the context does not contain the answer, explain what you found instead, or say that the documents do not specify.

Context Documents:
${contextStr}`
    });

    res.json({
      answer: response.text || 'Unable to formulate answer.',
      sources: bestMatches.map(m => ({
        documentId: m.id,
        documentName: m.name,
        score: m.score,
        snippet: m.snippet
      }))
    });
  } catch (err: any) {
    console.error('Semantic search failed:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// BACKGROUND AUTOMATION JOB (GMAIL AUTO-REPLY)
// ==========================================

async function runGmailAutoReplyWorker() {
  const db = await readDb();
  const token = db.tokens.googleAccessToken;

  if (!token) {
    // Google not connected, silently skip
    return;
  }

  const activeRules = db.rules.filter(r => r.active);
  if (activeRules.length === 0) {
    return;
  }

  try {
    // 1. Fetch unread messages
    const listRes = await fetch('https://www.googleapis.com/gmail/v1/users/me/messages?q=is:unread', {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!listRes.ok) {
      if (listRes.status === 401) {
        // Token expired, clear it
        db.tokens.googleAccessToken = null;
        await writeDb(db);
        await addLog({
          type: 'gmail_reply',
          actionName: 'Auto-Reply Daemon',
          status: 'fail',
          explanation: 'Google Access Token expired. Auto-reply daemon has been paused.'
        });
        return;
      }
      throw new Error(`Gmail API List failed: ${listRes.statusText}`);
    }

    const listData = await listRes.json();
    const messages = listData.messages || [];

    if (messages.length === 0) {
      return;
    }

    console.log(`[Auto-Reply Worker] Found ${messages.length} unread emails to process.`);

    for (const msgRef of messages) {
      const msgId = msgRef.id;

      // Fetch message details
      const detailRes = await fetch(`https://www.googleapis.com/gmail/v1/users/me/messages/${msgId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!detailRes.ok) continue;
      const message = await detailRes.json();

      const headersList = message.payload?.headers || [];
      const getHeader = (name: string) => headersList.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const fromHeader = getHeader('From');
      const subjectHeader = getHeader('Subject');
      const messageIdHeader = getHeader('Message-ID');
      const threadId = message.threadId;

      const bodyText = extractEmailBody(message.payload);
      const snippet = message.snippet || '';

      // Match against rules
      for (const rule of activeRules) {
        // Use Gemini to check match and craft response
        const prompt = `You are an AI Email Assistant executing a plain-English rule: "${rule.trigger}".
Analyze this incoming email:
From: ${fromHeader}
Subject: ${subjectHeader}
Snippet: ${snippet}
Body:
${bodyText.substring(0, 4000)}

Instruction:
1. Determine if the email matches the plain-English trigger rule.
2. If it MATCHES, draft a professional reply using this template instruction: "${rule.template}".
3. If it does NOT MATCH, return matched = false.
Return the output in the requested JSON structure.`;

        try {
          const geminiRes = await ai.models.generateContent({
            model: 'gemini-3.5-flash',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  matched: {
                    type: Type.BOOLEAN,
                    description: 'True if the email matches the plain-English trigger rule, false otherwise.'
                  },
                  replyText: {
                    type: Type.STRING,
                    description: 'The drafted reply email text. Required if matched is true.'
                  }
                },
                required: ['matched']
              }
            }
          });

          const matchResult = JSON.parse(geminiRes.text || '{}');

          if (matchResult.matched && matchResult.replyText) {
            // Reply matched! Send reply.
            // Gmail raw mail formatting
            const replyRaw = [
              `To: ${fromHeader}`,
              `Subject: Re: ${subjectHeader}`,
              `In-Reply-To: ${messageIdHeader}`,
              `References: ${messageIdHeader}`,
              `Content-Type: text/plain; charset=UTF-8`,
              '',
              matchResult.replyText
            ].join('\n');

            const base64Safe = Buffer.from(replyRaw)
              .toString('base64')
              .replace(/\+/g, '-')
              .replace(/\//g, '_')
              .replace(/=+$/, '');

            const sendRes = await fetch('https://www.googleapis.com/gmail/v1/users/me/messages/send', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                raw: base64Safe,
                threadId
              })
            });

            if (sendRes.ok) {
              await addLog({
                type: 'gmail_reply',
                actionName: 'Gmail Auto-Reply',
                status: 'success',
                explanation: `Replied to "${fromHeader}" regarding "${subjectHeader}". Rule: "${rule.trigger}".`
              });
            } else {
              throw new Error(`Gmail send failed: ${await sendRes.text()}`);
            }

            // Remove unread label so we don't process again
            await fetch(`https://www.googleapis.com/gmail/v1/users/me/messages/${msgId}/modify`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                removeLabelIds: ['UNREAD']
              })
            });

            // Break rules loop for this message once matched
            break;
          }
        } catch (gemErr) {
          console.error('Error during email matching/reply:', gemErr);
        }
      }

      // Mark unread emails as read anyway to avoid infinite processing loops
      await fetch(`https://www.googleapis.com/gmail/v1/users/me/messages/${msgId}/modify`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          removeLabelIds: ['UNREAD']
        })
      });
    }
  } catch (err: any) {
    console.error('Email auto-reply worker failure:', err);
  }
}

// Start polling daemon every 20 seconds for speedy developer review, instead of 3-5 minutes!
// This makes the demo feel instantly reactive and fast!
setInterval(runGmailAutoReplyWorker, 20000);

// ==========================================
// VITE DEV SERVER OR STATIC ASSETS
// ==========================================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
    
    // Automatically open browser on startup
    const url = `http://localhost:${PORT}`;
    const startCommand = process.platform === 'win32' ? `start ${url}` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`;
    exec(startCommand, (err) => {
      if (err) console.error('Failed to open browser:', err);
    });
  });
}

startServer();
