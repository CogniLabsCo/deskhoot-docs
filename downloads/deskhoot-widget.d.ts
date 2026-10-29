export type DeskHootTheme = 'light' | 'dark' | 'system';
export type DeskHootJSON = null | boolean | number | string | DeskHootJSON[] | {[key: string]: DeskHootJSON};
export interface DeskHootIdentityChallenge {
  challenge: string;
  project_id: string;
  expires_in: number;
  expires_at: string;
  issuer: string;
  audience: string;
}
/** Own identifiers and reported-metadata versions only; this contains no history. */
export interface DeskHootContext {
  context_id: string;
  customer_id: string;
  session_id: string | null;
  customer_version: number;
  session_version: number;
  staged_session_version: number;
}
export interface DeskHootMetadataPatch {
  set?: {[key: string]: DeskHootJSON};
  remove?: string[];
  /** Omit to resolve once when the command starts. A stale explicit version conflicts. */
  expected_version?: number;
}
export interface DeskHootMetadataInput {
  context_id?: string;
  customer?: DeskHootMetadataPatch;
  session?: DeskHootMetadataPatch;
  session_id?: string | null;
}
export interface DeskHootMetadataRecord {
  version: number;
  data: {[key: string]: DeskHootJSON};
  provenance: {[key: string]: {source: string; updated_at: string}};
}
export interface DeskHootMetadataResult {
  customer?: DeskHootMetadataRecord;
  session?: DeskHootMetadataRecord | {staged: true; version: number};
}
export interface DeskHootEvents {
  ready: Record<string, never>;
  open: Record<string, never>;
  close: Record<string, never>;
  unread: {count: number};
  identityChanged: {identified: boolean};
  /** Identity may be established now, including after hosted chat is opened. */
  identityRequired: Record<string, never>;
  'identity-error': {code: string};
  error: {code: string};
}
export type DeskHootEvent = keyof DeskHootEvents;
export interface DeskHootClientOptions {
  name: string;
  projectId: string;
  widgetOrigin?: string;
}
export interface DeskHootClientRegistry {
  create(options: DeskHootClientOptions): DeskHootSDK;
  get(name: string): DeskHootSDK | undefined;
}
export interface DeskHootSDK {
  readonly name: string;
  readonly projectId: string;
  readonly widgetOrigin: string;
  createClient(options: DeskHootClientOptions): DeskHootSDK;
  getClient(name: string): DeskHootSDK | undefined;
  ready(): Promise<void>;
  open(): void;
  close(): void;
  show(): void;
  hide(): void;
  setTheme(theme: DeskHootTheme): Promise<{theme: DeskHootTheme}>;
  getIdentityChallenge(): Promise<DeskHootIdentityChallenge>;
  getContext(): Promise<DeskHootContext>;
  setUser(identity: {proof: string}): Promise<{identified: true}>;
  reset(): Promise<{reset: true}>;
  /** options.version is supported only for one scope and must agree with an explicit version. */
  setMetadata(metadata: DeskHootMetadataInput, options?: {version?: number}): Promise<DeskHootMetadataResult>;
  on<E extends DeskHootEvent>(event: E, handler: (payload: DeskHootEvents[E]) => void): () => void;
  off<E extends DeskHootEvent>(event: E, handler: (payload: DeskHootEvents[E]) => void): void;
  destroy(): void;
}
declare global {
  interface Window {
    DeskHoot: DeskHootSDK;
    DeskHootClients: DeskHootClientRegistry;
  }
}
