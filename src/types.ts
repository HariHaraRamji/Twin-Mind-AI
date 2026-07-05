export interface ConnectionState {
  connected: boolean;
  lastSync?: string;
  email?: string;
}

export interface Connections {
  gmail: ConnectionState;
  drive: ConnectionState;
  github: ConnectionState;
}

export interface GmailRule {
  id: string;
  trigger: string;
  template: string;
  active: boolean;
}

export interface ExecutionLog {
  id: string;
  type: 'gmail_reply' | 'github_push' | 'drive_action';
  actionName: string;
  timestamp: string;
  status: 'success' | 'fail';
  explanation: string;
}

export interface BrainDocument {
  id: string;
  name: string;
  type: 'pdf' | 'docx' | 'pptx';
  summary: string;
  tags: string[];
  text: string;
  embedding: number[];
  uploadedAt: string;
}

export interface SemanticSearchResponse {
  answer: string;
  sources: {
    documentId: string;
    documentName: string;
    score: number;
    snippet: string;
  }[];
}
