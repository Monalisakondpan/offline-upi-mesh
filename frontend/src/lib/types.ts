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
