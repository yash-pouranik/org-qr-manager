import { User } from '@/features/users/data/schema'
import { apiFetch } from '@/lib/api-client'

export interface UpdateUserRoleInput {
  targetUserId: string
  newRole?: string
  newStatus?: 'active' | 'inactive' | 'invited' | 'suspended'
  newDepartmentId?: string | null
  requesterEmail?: string
  firstName?: string
  lastName?: string
  phoneNumber?: string
}

export interface UpdateProfileInput {
  email: string
  firstName: string
  lastName: string
  username: string
  phoneNumber?: string
}

export interface ChangePasswordInput {
  email: string
  currentPassword?: string
  newPassword: string
}

export const userService = {
  async getAll(): Promise<User[]> {
    const res = await apiFetch('/api/admin/users')
    const json = await res.json()
    if (!res.ok || !json.success) {
      throw new Error(json.error || `Failed to load users (HTTP ${res.status})`)
    }
    return (Array.isArray(json.data) ? json.data : []).map((u: any) => ({
      ...u,
      createdAt: new Date(u.createdAt),
      updatedAt: new Date(u.updatedAt),
    }))
  },

  async updateRoleAndStatus(input: UpdateUserRoleInput): Promise<User> {
    const res = await apiFetch('/api/admin/users/update-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to update user role/status')
    }

    return {
      ...result.data,
      createdAt: new Date(result.data.createdAt),
      updatedAt: new Date(result.data.updatedAt),
    }
  },

  async delete(id: string): Promise<{ success: boolean; message?: string }> {
    const res = await apiFetch(`/api/admin/users/${id}`, {
      method: 'DELETE',
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to delete user')
    }

    return result
  },

  async updateProfile(input: UpdateProfileInput): Promise<User> {
    const res = await apiFetch('/api/user/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to update personal profile')
    }

    return {
      ...result.data,
      createdAt: new Date(result.data.createdAt),
      updatedAt: new Date(result.data.updatedAt),
    }
  },

  async changePassword(input: ChangePasswordInput): Promise<{ success: boolean; message?: string }> {
    const res = await apiFetch('/api/user/change-password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to update password')
    }

    return result
  },
}
