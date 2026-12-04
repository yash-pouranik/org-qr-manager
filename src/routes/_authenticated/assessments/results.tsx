import { createFileRoute } from '@tanstack/react-router'
import { AssessmentWorkspaceSection } from '@/features/assessments/workspace-section'

export const Route = createFileRoute('/_authenticated/assessments/results')({
  component: () => <AssessmentWorkspaceSection section='results' />,
})
