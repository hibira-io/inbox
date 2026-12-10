import type { InboxStatus, Notification, PreferenceView, Preferences } from './types.js';

export type { InboxStatus, Notification, NotifyChannel, PreferenceView, Preferences } from './types.js';

export interface InboxOptions {
  appId: string;
  key: string;
  secret: string;
  /** The HTTP API host. Default api.hibira.io; may include http:// for a local server. */
  host?: string;
  fetch?: typeof fetch;
}

export interface SendInput {
  /** 1 to 1,000 user IDs. */
  users: string[];
  title: string;
  body?: string;
  url?: string;
  icon?: string;
  category?: string;
  /** Idempotency key: a user who already has it does not get the notification again. */
  key?: string;
  data?: Record<string, unknown>;
  /** Push to users with no open connection (default), always, or never. */
  push?: 'offline' | 'always' | 'never';
}

export interface SendResult {
  notifications: { user_id: string; id: string; new: boolean }[];
  push?: { users: number; error?: string };
}

export interface Page {
  notifications: Notification[];
  next: string;
  unread: number;
}

export type MarkInput = ({ ids: string[]; all?: never } | { all: true; ids?: never }) & { read?: boolean; archived?: boolean };

/** A workflow recipient: a user ID, or a profile that is saved as well. */
export type Recipient =
  | string
  | { id: string; name?: string; email?: string; phone?: string; locale?: string; time_zone?: string; chat_webhook?: string; data?: Record<string, unknown> };

export interface TriggerInput {
  /** 1 to 1,000 recipients. */
  users: Recipient[];
  /** Template data: {{data.name}} in the workflow's steps. At most 8 KB. */
  data?: Record<string, unknown>;
  /** Idempotency key per user and workflow; also names the runs for cancel. */
  key?: string;
  /** Digests collect only triggers that share this key. */
  digestKey?: string;
}

export interface TriggerResult {
  runs: { user_id: string; id?: string; new: boolean; digested?: boolean }[];
}

export interface WorkflowUser {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  locale?: string;
  time_zone?: string;
  chat_webhook?: string;
  data?: Record<string, unknown>;
  preferences: Preferences;
  updated_at: string;
}

export interface Inbox {
  send(input: SendInput): Promise<SendResult>;
  list(userId: string, query?: { status?: InboxStatus; limit?: number; before?: string }): Promise<Page>;
  mark(userId: string, change: MarkInput): Promise<{ changed: string[]; unread: number }>;
  delete(userId: string, id?: string): Promise<{ deleted: string[]; unread: number }>;
  /** Starts a notification workflow (docs: hibira.io/guides/notify). */
  trigger(workflowId: string, input: TriggerInput): Promise<TriggerResult>;
  /** Cancels a workflow's runs triggered with key. */
  cancel(workflowId: string, key: string): Promise<{ canceled: number }>;
  getUser(userId: string): Promise<WorkflowUser>;
  setUser(userId: string, profile: Omit<Partial<WorkflowUser>, 'id' | 'preferences' | 'updated_at'>): Promise<WorkflowUser>;
  deleteUser(userId: string): Promise<unknown>;
  getPreferences(userId: string): Promise<PreferenceView>;
  setPreferences(userId: string, prefs: Preferences, options?: { replace?: boolean }): Promise<PreferenceView>;
  /** A user token for the frontend. expiresIn in seconds (default 1 day, at most 30 days). */
  userToken(userId: string, options?: { expiresIn?: number }): string;
}

export declare class InboxError extends Error {
  status: number;
}

export function createInbox(options: InboxOptions): Inbox;

export function signUserToken(options: { secret: string; userId: string; expiresIn?: number; now?: number }): string;
