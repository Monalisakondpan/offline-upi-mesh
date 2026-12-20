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
