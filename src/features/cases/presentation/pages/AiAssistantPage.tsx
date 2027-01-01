import { useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router'

import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  TextAreaField,
  usePageBreadcrumbs,
  useToast,
} from '@/shared/components'

import { newIdempotencyKey } from '@/shared/api'
import type { CaseId } from '@/shared/types'

import type { AiAdvisoryResponse } from '../../application/ports'
import type {
  CaseRecord,
  CasesWorkspace,
} from '../../domain/models'

import {
  casesErrorText,
  casesPaths,
} from '../components/format'

import { CaseIdLink } from '../components/parts'
import { CasesQueryBoundary } from '../components/badges'

import {
  useCasesActions,
  useCasesWorkspace,
} from '../services/queries'

import sharedStyles from '../components/cases.module.css'
import styles from './styles/AiAssistantPage.module.css'

interface AdvisoryMessage {
  readonly id: number
  readonly question: string
  readonly response: AiAdvisoryResponse
}

const GENERAL_CONTEXT_VALUE = ''
const CASE_QUERY_PARAM = 'caseId'
const QUESTION_TEXTAREA_ROWS = 4
const DISEASE_CITATION_PATTERN = /^(DIS-[A-Za-z0-9-]+)/

/** Returns the latest active or published catalog version for display in the header. */
function getActiveCatalogVersion(workspace: CasesWorkspace) {
  return workspace.catalogVersions
    .filter(
      (version) =>
        version.status === 'Active' || version.status === 'Published',
    )
    .sort(
      (first, second) => second.versionNumber - first.versionNumber,
    )[0]
}

/** Extracts a Disease ID prefix from a catalog citation string when present. */
function extractCitationDiseaseId(citation: string): string | undefined {
  return citation.match(DISEASE_CITATION_PATTERN)?.[1]
}

/**
 * CASE-11: Advisory AI Assistant.
 * Provides read-only disease guidance with catalog citations and offline fallback.
 */
export function AiAssistantPage() {
  usePageBreadcrumbs([
    { label: 'Cases', to: casesPaths.dashboard },
    { label: 'AI Assistant' },
  ])
  const { diseaseId = '' } = useParams()
  const [searchParams] = useSearchParams()

  const workspaceQuery = useCasesWorkspace()
  const initialCaseId = searchParams.get(CASE_QUERY_PARAM) ?? ''

  return (
    <CasesQueryBoundary query={workspaceQuery} label="AI assistant context">
      {(workspace) => (
        <AiAssistantContent
          workspace={workspace}
          initialCaseId={initialCaseId}
          initialDiseaseId={diseaseId}
        />
      )}
    </CasesQueryBoundary>
  )
}

function AiAssistantContent({
  workspace,
  initialCaseId,
  initialDiseaseId,
}: {
  workspace: CasesWorkspace
  initialCaseId: string
  initialDiseaseId: string
}) {
  const actions = useCasesActions()
  const toast = useToast()

  // Resolve the initial case from the URL.
  const initialCase = workspace.cases.find(
    (record) => record.id === initialCaseId,
  )

  // An explicit disease URL parameter takes priority over the case's
  // suspected disease.
  const initialDisease = workspace.diseases.find(
    (disease) => disease.id === initialDiseaseId,
  )

  const [selectedCaseId, setSelectedCaseId] = useState(
    () => initialCase?.id ?? '',
  )

  const [selectedDiseaseId, setSelectedDiseaseId] = useState(
    () => initialDisease?.id ?? initialCase?.suspectedDiseaseId ?? '',
  )

  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<AdvisoryMessage[]>([])
  const [errorMessage, setErrorMessage] = useState('')

  const activeCatalog = getActiveCatalogVersion(workspace)

  const selectedCase = workspace.cases.find(
    (record) => record.id === selectedCaseId,
  )

  function handleCaseChange(nextCaseId: string) {
    setSelectedCaseId(nextCaseId)

    const nextCase = workspace.cases.find(
      (record) => record.id === nextCaseId,
    )

    setSelectedDiseaseId(nextCase?.suspectedDiseaseId ?? '')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedPrompt = question.trim()

    if (!trimmedPrompt) return

    setErrorMessage('')

    try {
      const response = await actions.sendAiPrompt.mutateAsync({
        idempotencyKey: newIdempotencyKey(),
        ...(selectedCaseId
          ? { caseId: selectedCaseId as CaseId }
          : {}),
        prompt: trimmedPrompt,
      })

      setMessages((current) => [
        ...current,
        {
          id: current.length + 1,
          question: trimmedPrompt,
          response,
        },
      ])

      setQuestion('')
    } catch (error) {
      const message = casesErrorText(error)

      setErrorMessage(message)

      toast.show({
        tone: 'error',
        title: 'AI assistant request failed',
        message,
      })
    }
  }

  return (
    <main className={styles.page}>
      <PageHeader
        title="AI Assistant"
        subtitle={
          activeCatalog
            ? `Advisory only · Catalog v${activeCatalog.versionNumber}`
            : 'Advisory only · Catalog version unavailable'
        }
        actions={
          <div className={styles.headerActions}>
            <Badge tone="neutral">Advisory only</Badge>

            {selectedCase && (
              <ButtonLink
                icon="inbox"
                to={casesPaths.case(selectedCase.id)}
                variant="secondary"
              >
                Open {selectedCase.id}
              </ButtonLink>
            )}
          </div>
        }
      />

      <section
        className={styles.contextToolbar}
        aria-label="Assistant context"
      >
        <SelectField
          label="Case"
          value={selectedCase?.id ?? GENERAL_CONTEXT_VALUE}
          options={[
            {
              value: GENERAL_CONTEXT_VALUE,
              label: 'None (general catalog)',
            },
            ...workspace.cases.map((record: CaseRecord) => ({
              value: record.id,
              label: `${record.id} · ${record.estateId} · ${record.divisionId}`,
            })),
          ]}
          onChange={(event) => handleCaseChange(event.target.value)}
        />

        <SelectField
          label="Disease"
          value={selectedDiseaseId}
          options={[
            {
              value: GENERAL_CONTEXT_VALUE,
              label: 'No disease selected',
            },
            ...workspace.diseases.map((disease) => ({
              value: disease.id,
              label: `${disease.name} (${disease.id})`,
            })),
          ]}
          onChange={(event) => setSelectedDiseaseId(event.target.value)}
        />
      </section>

      <Card
        title="Advisory conversation"
        className={styles.chatCard}
      >
        <div className={styles.advisoryNotice}>
          <Badge tone="neutral">Read-only guidance</Badge>
          <p>
            AI suggestions are advisory only. They do not create or modify
            official diagnoses, Case records or catalog entries.
          </p>
        </div>

        <div className={sharedStyles.chatStream} aria-live="polite">
          {messages.length === 0 ? (
            <EmptyState
              title="Start an advisory conversation"
              message="Ask a question about tea diseases, symptoms or recommended field management."
              icon="flask"
            />
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={styles.messageGroup}
              >
                <article className={sharedStyles.chatBubbleUser}>
                  <span className={styles.messageAuthor}>You</span>
                  <p>{message.question}</p>
                </article>

                <article className={sharedStyles.chatBubbleAssistant}>
                  <div className={styles.assistantHeading}>
                    <span className={styles.messageAuthor}>
                      AI Assistant
                    </span>

                    {message.response.degraded && (
                      <Badge tone="warning">Offline fallback</Badge>
                    )}
                  </div>

                  <p>{message.response.answer}</p>

                  {message.response.citations.length > 0 && (
                    <div className={styles.citations}>
                      <span className={styles.citationTitle}>
                        References
                      </span>

                      {message.response.citations.map((citation, index) => {
                        const citationDiseaseId = extractCitationDiseaseId(citation)

                        return citationDiseaseId ? (
                          <div
                            key={`${citation}-${index}`}
                            className={sharedStyles.citationCard}
                          >
                            <CaseIdLink to={casesPaths.disease(citationDiseaseId)}>
                              {citation}
                            </CaseIdLink>
                          </div>
                        ) : (
                          <Badge
                            key={`${citation}-${index}`}
                            tone="neutral"
                          >
                            {citation}
                          </Badge>
                        )
                      })}
                    </div>
                  )}
                </article>
              </div>
            ))
          )}
        </div>

        {errorMessage && (
          <p className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}

        <form
          className={styles.questionForm}
          onSubmit={(event) => void handleSubmit(event)}
        >
          <TextAreaField
            label="Question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about disease symptoms, identification or field management..."
            rows={QUESTION_TEXTAREA_ROWS}
            required
          />

          <div className={styles.formFooter}>
            <span className={styles.helperText}>
              Advisory only. Verify recommendations before field application.
            </span>

            <Button
              type="submit"
              icon="send"
              disabled={
                !question.trim() || actions.sendAiPrompt.isPending
              }
              loading={actions.sendAiPrompt.isPending}
            >
              Send
            </Button>
          </div>
        </form>
      </Card>
    </main>
  )
}
