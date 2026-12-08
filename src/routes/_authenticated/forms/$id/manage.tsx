import { createFileRoute } from '@tanstack/react-router'
import { ManageFormPage } from '@/features/forms/manage'

export const Route = createFileRoute('/_authenticated/forms/$id/manage')({
  component: ManageFormPage,
})
