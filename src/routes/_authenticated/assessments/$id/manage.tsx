import { createFileRoute } from '@tanstack/react-router'
import { ManageAssessmentPage } from '@/features/assessments/manage'

export const Route = createFileRoute('/_authenticated/assessments/$id/manage')({
  component: ManageAssessmentPage,
})
