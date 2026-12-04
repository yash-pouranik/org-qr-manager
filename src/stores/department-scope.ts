import { create } from 'zustand'

interface DepartmentScopeState {
  selectedDepartmentId: string
  setSelectedDepartmentId: (id: string) => void
}

export const useDepartmentScope = create<DepartmentScopeState>((set) => ({
  selectedDepartmentId: 'all',
  setSelectedDepartmentId: (id) => set({ selectedDepartmentId: id }),
}))
