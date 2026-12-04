import { createFileRoute } from '@tanstack/react-router'
import { PublicAssessmentRunner } from '@/features/assessments/public-runner'

export const Route = createFileRoute('/a/$slug')({
  component: PublicAssessmentRunner,
})
