import crypto from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'
import { UrBackendClient } from '@urbackend/sdk'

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
  urBackendBaseUrl?: string
  publishableKey?: string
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
    urBackendBaseUrl = 'https://urbackend-api.onrender.com',
    publishableKey = '',
    hasSecretKey,
    initialSuperAdminEmail,
    fallbackUsers = [],
  } = deps

  async function resolveRoleAndDept(
    me: any,
    email: string,
    authUserId: string
  ): Promise<{ role: AppRole; department_id: string | null; status: string }> {
    const normalizedEmail = email.trim().toLowerCase()
    const isInitialSuperAdmin =
      normalizedEmail === initialSuperAdminEmail.trim().toLowerCase()

    if (hasSecretKey()) {
      try {
        const live = await serverUrClient.db.getAll('user_profiles')
        const usersList = Array.isArray(live) ? live : []

        const matched = usersList.find(
          (u: any) =>
            String(u.email || '').trim().toLowerCase() === normalizedEmail ||
            (authUserId && String(u.auth_id || '') === authUserId)
        )

        if (matched) {
          const rawDept = matched.department_id || matched.departmentId
          return {
            role: isInitialSuperAdmin ? 'super_admin' : ((matched.role as AppRole) || 'member'),
            department_id: rawDept ? String(rawDept) : null,
            status: String(matched.status || 'active'),
          }
        }

        // Auto-sync authenticated urBackend user into `user_profiles` collection
        const fullName = String(me?.name || me?.username || email.split('@')[0]).trim()
        const parts = fullName.split(/\s+/)
        const initialRole: AppRole = isInitialSuperAdmin ? 'super_admin' : 'member'
        await serverUrClient.db
          .insert('user_profiles', {
            auth_id: authUserId || normalizedEmail,
            email: normalizedEmail,
            full_name: fullName,
            firstName: me?.firstName || parts[0] || '',
            lastName: me?.lastName || parts.slice(1).join(' ') || '',
            username: me?.username || normalizedEmail.split('@')[0],
            phoneNumber: me?.phoneNumber || me?.phone || '',
            role: initialRole,
            department_id: null,
            department_name: isInitialSuperAdmin ? 'All Departments' : 'Unassigned',
            status: 'active',
          })
          .catch((syncErr: any) => {
            console.warn(
              '[AuthMiddleware] Could not sync into user_profiles collection:',
              syncErr?.message || syncErr
            )
          })

        return {
          role: initialRole,
          department_id: null,
          status: 'active',
        }
      } catch (lookupErr: any) {
        console.warn(
          '[AuthMiddleware] user_profiles lookup skipped:',
          lookupErr?.message || lookupErr
        )
        return {
          role: isInitialSuperAdmin ? 'super_admin' : ((me?.role as AppRole) || 'member'),
          department_id: null,
          status: 'active',
        }
      }
    }

    const matched = fallbackUsers.find(
      (u: any) =>
        String(u.email || '').trim().toLowerCase() === normalizedEmail ||
        (authUserId && String(u.auth_id || '') === authUserId)
    )
    if (matched) {
      return {
        role: isInitialSuperAdmin ? 'super_admin' : ((matched.role as AppRole) || 'member'),
        department_id: matched.department_id || null,
        status: matched.status || 'active',
      }
    }

    return {
      role: isInitialSuperAdmin ? 'super_admin' : 'member',
      department_id: null,
      status: 'active',
    }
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
      const headerPk = String(req.headers['x-publishable-key'] || '').trim()
      const activeClient =
        !publishableKey && headerPk.startsWith('pk_live_')
          ? new UrBackendClient({ apiKey: headerPk, baseUrl: urBackendBaseUrl })
          : authClient

      const meRes = (await activeClient.auth.me(bearerToken)) as any
      const me = meRes?.user || meRes?.data || meRes
      const email = String(me?.email || '').trim()
      if (!email) {
        return res.status(401).json({
          success: false,
          error: 'Invalid or expired session token.',
        })
      }

      const authId = String(me?._id || me?.id || me?.userId || '')
      const { role, department_id, status } = await resolveRoleAndDept(
        me,
        email,
        authId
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
