export type Role = 'USER' | 'ADMIN'

export interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresInSeconds: number
  username: string
  role: Role
  vpa: string | null
}

export interface Account {
  vpa: string
  holderName: string
  balance: number
  pinLocked: boolean
  pinFailedAttempts: number
}

export interface Me {
  username: string
  role: Role
  vpa: string | null
  account: Account | null
}

/** GET /api/me/profile */
export interface Profile {
  username: string
  role: Role
  vpa: string | null
  holderName: string | null
  memberSince: string
  /** False for the shared demo logins, whose password and PIN stay as published. */
  canChangeCredentials: boolean
}

export type TxStatus = 'RECEIVED' | 'DECRYPTED' | 'SETTLED' | 'REJECTED' | 'FAILED'

export interface TransactionSummary {
  id: number
  status: TxStatus
  failureReason: string | null
  senderVpa: string
  receiverVpa: string
  amount: number
  /** When the sender's phone signed it (may be long before the bank saw it). */
  signedAt: string
  receivedAt: string
  completedAt: string | null
  hopCount: number
}

export interface TxEvent {
  from: TxStatus | null
  to: TxStatus
  reason: string | null
  at: string
}

export interface Transaction extends TransactionSummary {
  packetHash: string
  bridgeNodeId: string | null
  history: TxEvent[]
}

export interface TransactionPage {
  items: TransactionSummary[]
  page: number
  size: number
  totalItems: number
  totalPages: number
}

export interface Contact {
  vpa: string
  holderName: string
}

/** Pushed over the WebSocket when a payment reaches a final state. */
export interface PaymentEvent {
  transactionId: number
  status: 'SETTLED' | 'REJECTED' | 'FAILED'
  reason: string | null
  senderVpa: string
  receiverVpa: string
  amount: number
  completedAt: string
  processingMillis: number
}

export interface MeshDevice {
  deviceId: string
  hasInternet: boolean
  packetCount: number
  /** First 8 characters of each packet id. */
  packetIds: string[]
}

export interface MeshState {
  devices: MeshDevice[]
  notYetAtBank: number
}

export interface SendResponse {
  packetId: string
  ciphertextPreview: string
  ttl: number
  injectedAt: string
}

export interface GossipResponse {
  transfers: number
  deviceCounts: Record<string, number>
}

export interface UploadResult {
  bridgeNode: string
  packetId: string
  outcome: 'ACCEPTED' | 'SETTLED' | 'REJECTED' | 'DUPLICATE_DROPPED' | 'ERROR' | string
  reason: string
  /** -1 when the bank did not create a transaction (duplicate or error). */
  transactionId: number
}

export interface FlushResponse {
  uploadsAttempted: number
  results: UploadResult[]
}

export interface AdminStats {
  total: number
  inFlight: number
  byStatus: Record<TxStatus, number>
}

export interface ActivityBucket {
  /** Start of the minute, UTC. */
  minute: string
  settled: number
  rejected: number
  failed: number
  settledAmount: number
}

export interface QueueInfo {
  consumers: number
  messages: number
}

export interface Pipeline {
  mode: string
  outboxUnpublished: number
  outboxEntries: number
  settlementQueue?: QueueInfo
  deadLetterQueue?: QueueInfo
}

export interface ReconcileReport {
  at: string
  accounts: number
  mismatches: number
  totalBalance: number
  details: { vpa: string; balance: number; expected: number; ok: boolean }[]
}

/** One tool call the AI agent made while answering. */
export interface AgentStep {
  tool: string
  args: Record<string, unknown>
  ok: boolean
  ms: number
  /** Fetched before the model ran (the question obviously needed it). */
  prefetched: boolean
  resultPreview: string
}

export interface ChatAnswer {
  answer: string
  model: string
  turns: number
  ms: number
  steps: AgentStep[]
  /** Help-document sections the answer drew on (RAG). */
  sources: { source: string; section: string }[]
}

export interface Explanation {
  paymentId: number
  explanation: string
  model: string
  fineTuned: boolean
  ms: number
}

export interface AiHealth {
  status: string
  database: boolean
  ollama: boolean
  models: { chat: boolean; embed: boolean; explainFineTuned: boolean }
  index: { chunks: number; embeddedChunks: number } | null
}
