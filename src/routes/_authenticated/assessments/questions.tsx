import { createFileRoute } from '@tanstack/react-router'
import { AssessmentWorkspaceSection } from '@/features/assessments/workspace-section'

export const Route = createFileRoute('/_authenticated/assessments/questions')({
  component: () => <AssessmentWorkspaceSection section='questions' />,
})
