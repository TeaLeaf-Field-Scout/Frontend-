import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, type FormEvent } from 'react'
import { isAppError } from '@/shared/api'
import { USER_ROLES } from '@/shared/types'
import type { ProvisionAccount } from '../../../application/ports'

export function submissionError(error: unknown) {
  if (isAppError(error)) {
    if (error.status === 400 && error.code === 'ACTIVATION_RECIPIENT_DENIED') {
      return 'No new account was created. This environment restricts activation email delivery. Check the address and delivery mode.'
    }
    if (error.status === 503 && error.code === 'ACTIVATION_DELIVERY_FAILED') {
      return 'The account was created and deactivated because invitation delivery could not be confirmed. Ask the operator to recover the existing account. Do not create it again.'
    }
    if (error.status === 400) return 'Check the name, email and role, then try again.'
    if (error.status === 401) return 'Your session has expired. Sign in again before creating an account.'
    if (error.status === 403) return 'Your session does not have permission to create accounts.'
    if (error.status === 429) return 'Too many registration attempts. Wait a minute before trying again.'
    if (error.status === 409)
      return 'An account already has this email address. Ask the operator to check its activation status.'
  }
  return 'Creation could not be confirmed. Ask the operator to check for an existing account and verify invitation delivery before retrying.'
}

export function useProvisionAccount(provisionAccount?: ProvisionAccount) {
  const client = useQueryClient()
  const creation = useMutation({
    mutationFn: provisionAccount,
    retry: false,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['identity'] })
    },
  })
  const submitting = useRef(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || creation.data) return

    const data = new FormData(event.currentTarget)
    const fullName = String(data.get('fullName') ?? '').trim()
    const email = String(data.get('email') ?? '').trim()
    const role = USER_ROLES.find((candidate) => candidate === data.get('role'))
    if (!fullName || !role) return

    submitting.current = true
    creation.mutate(
      { fullName, email, role },
      {
        onSettled: () => {
          submitting.current = false
        },
      },
    )
  }

  return { creation, submit }
}
