// All shared types for ShardLoop Phase 1

export interface Config {
  model: string;
  port: number;
  ollamaUrl: string;
  dataDir: string;
}

export interface Session {
  id: string;
  name: string;
  model: string;
  systemPrompt: string;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  model?: string;
  tokenCount?: number;
}

// Ollama API types

export interface OllamaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OllamaChatRequest {
  model: string;
  messages: OllamaChatMessage[];
  stream?: boolean;
}

export interface OllamaChatChunk {
  model: string;
  message: { role: string; content: string };
  done: boolean;
}

export interface OllamaModel {
  name: string;
  size: number;
  digest: string;
  modified_at: string;
}

export interface OllamaTagsResponse {
  models: OllamaModel[];
}

export interface HealthStatus {
  status: "ok" | "error";
  ollama: "connected" | "disconnected";
  models?: string[];
  activeModel?: string;
}
