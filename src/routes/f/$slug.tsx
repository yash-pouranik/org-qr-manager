import { createFileRoute } from '@tanstack/react-router'
import { PublicFormRunner } from '@/features/forms/public-form-runner'

export const Route = createFileRoute('/f/$slug')({
  component: PublicFormRunner,
})
