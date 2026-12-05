import { Department, CreateDepartmentInput, UpdateDepartmentInput } from '@/types/department'
import { apiFetch } from '@/lib/api-client'

export const departmentService = {
  async getAll(): Promise<Department[]> {
    const res = await apiFetch('/api/admin/departments')
    const data = await res.json()
    if (!res.ok || !data.success) {
      throw new Error(data.error || `Failed to load departments (HTTP ${res.status})`)
    }
    return Array.isArray(data.data) ? data.data : []
  },

  async create(input: CreateDepartmentInput): Promise<Department> {
    const res = await apiFetch('/api/admin/departments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to create department')
    }

    return result.data
  },

  async update(id: string, input: UpdateDepartmentInput): Promise<Department> {
    const res = await apiFetch(`/api/admin/departments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to update department')
    }

    return result.data
  },

  async delete(id: string): Promise<{ success: boolean; message?: string }> {
    const res = await apiFetch(`/api/admin/departments/${id}`, {
      method: 'DELETE',
    })

    const result = await res.json()
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Failed to delete department')
    }

    return result
  },
}
