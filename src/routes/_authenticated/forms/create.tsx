import { createFileRoute } from '@tanstack/react-router'
import { CreateFormPage } from '@/features/forms/create'

export const Route = createFileRoute('/_authenticated/forms/create')({
  component: CreateFormPage,
})
