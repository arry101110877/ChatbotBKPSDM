import type { AccessMode, UserRole } from './knowledge';

export type ChatMode = AccessMode;

export interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
}

export interface ChatRequest {
  question: string;
  mode: ChatMode;
  history?: ChatHistoryItem[];
}

export interface SourceReference {
  chunkId: string;
  documentId: string;
  title: string;
  documentNumber: string;
  version: string;
  category: string;
  unit: string;
  accessMode: AccessMode;
  pageNumber: number | null;
  section: string;
  score: number;
  excerpt: string;
}

export interface ChatResponse {
  answer: string;
  mode: ChatMode;
  references: SourceReference[];
  model: string;
  noRelevantSource: boolean;
  timestamp: string;
}

export interface SessionUser {
  username: string;
  role: UserRole;
  displayName: string;
  authenticated: boolean;
}
