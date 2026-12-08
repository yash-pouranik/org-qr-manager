import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ActiveTool = 'hub' | 'qr' | 'assessment' | 'form'

interface ToolScopeState {
  activeTool: ActiveTool
  setActiveTool: (tool: ActiveTool) => void
}

export const useToolScope = create<ToolScopeState>()(
  persist(
    (set) => ({
      activeTool: 'qr',
      setActiveTool: (tool) => set({ activeTool: tool }),
    }),
    {
      name: 'org_active_tool',
    }
  )
)
