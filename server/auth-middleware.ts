import crypto from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'
import type { UrBackendClient } from '@urbackend/sdk'

export type AppRole = 'super_admin' | 'admin' | 'manager' | 'member'

export interface AuthenticatedUser {
  id: string
  email: string
  name: string
  role: AppRole
  department_id: string | null
  status: string
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser
    }
  }
}

interface AuthMiddlewareDeps {
  authClient: UrBackendClient
  serverUrClient: UrBackendClient
  hasSecretKey: () => boolean
  initialSuperAdminEmail: string
  fallbackUsers?: Array<{
    id?: string
    auth_id?: string
    email?: string
    full_name?: string
    role?: AppRole
    department_id?: string | null
    status?: string
  }>
}

interface CachedSession {
  user: AuthenticatedUser
  expiresAt: number
}

const TOKEN_CACHE_TTL_MS = 60 * 1000
const tokenCache = new Map<string, CachedSession>()

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function createAuthMiddleware(deps: AuthMiddlewareDeps) {
  const {
    authClient,
    serverUrClient,
    hasSecretKey,
    initialSuperAdminEmail,
    fallbackUsers = [],
  } = deps

  async function resolveRoleAndDept(
    email: string,
    authUserId: string,
    rawRole?: string
  ): Promise<{ role: AppRole; department_id: string | null; status: string }> {
    const normalizedEmail = email.trim().toLowerCase()
    if (normalizedEmail === initialSuperAdminEmail.trim().toLowerCase()) {
      return { role: 'super_admin', department_id: null, status: 'active' }
    }

    try {
      let usersList: any[] = fallbackUsers
      if (hasSecretKey()) {
        const live = await serverUrClient.db.getAll('users')
        if (Array.isArray(live)) {
          usersList = live
        }
      }

      const matched = usersList.find(
        (u: any) =>
          String(u.email || '').trim().toLowerCase() === normalizedEmail ||
          (authUserId && String(u.auth_id || '') === authUserId)
      )

      if (matched) {
        return {
          role: (matched.role as AppRole) || 'member',
          department_id: matched.department_id || null,
          status: matched.status || 'active',
        }
      }
    } catch {
      // Fall through to default role if users collection lookup fails
    }

    const validRoles: AppRole[] = ['super_admin', 'admin', 'manager', 'member']
    const resolvedRole: AppRole = validRoles.includes(rawRole as AppRole)
      ? (rawRole as AppRole)
      : 'member'

    return { role: resolvedRole, department_id: null, status: 'active' }
  }

  async function requireAuth(req: Request, res: Response, next: NextFunction) {
    // Allow CORS preflight
    if (req.method === 'OPTIONS') {
      return next()
    }

    const authHeader = req.headers.authorization
    const bearerToken =
      authHeader && authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : ''

    if (!bearerToken) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Missing Bearer token.',
      })
    }

    const tokenHash = hashToken(bearerToken)
    const cached = tokenCache.get(tokenHash)
    if (cached && cached.expiresAt > Date.now()) {
      if (cached.user.status === 'suspended') {
        return res.status(403).json({
          success: false,
          error: 'Account suspended. Contact your administrator.',
        })
      }
      req.authUser = cached.user
      return next()
    }

    try {
      const me = (await authClient.auth.me(bearerToken)) as any
      const email = String(me?.email || '').trim()
      if (!email) {
        return res.status(401).json({
          success: false,
          error: 'Invalid or expired session token.',
        })
      }

      const authId = String(me?._id || me?.id || me?.userId || '')
      const { role, department_id, status } = await resolveRoleAndDept(
        email,
        authId,
        me?.role
      )

      if (status === 'suspended') {
        return res.status(403).json({
          success: false,
          error: 'Account suspended. Contact your administrator.',
        })
      }

      const authUser: AuthenticatedUser = {
        id: authId || email,
        email,
        name: String(me?.name || me?.username || email.split('@')[0]),
        role,
        department_id,
        status,
      }

      tokenCache.set(tokenHash, {
        user: authUser,
        expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
      })

      req.authUser = authUser
      return next()
    } catch (err: any) {
      tokenCache.delete(tokenHash)
      return res.status(401).json({
        success: false,
        error: err?.message || 'Unauthorized: invalid or expired token.',
      })
    }
  }

  return { requireAuth }
}

export function requireRole(allowedRoles: AppRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.authUser
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required.',
      })
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: requires one of [${allowedRoles.join(', ')}], current role is ${user.role}.`,
      })
    }
    return next()
  }
}
