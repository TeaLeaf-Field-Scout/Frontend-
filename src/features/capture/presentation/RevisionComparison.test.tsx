import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { RevisionComparison } from '@/features/capture'
import type { ComparableRevision } from '../domain/revision'

const first: ComparableRevision = {
  id: 'revision-alpha', observationId: 'OBS-005', number: 1,
  submittedAt: '2026-10-06T15:05:00+05:30', submittedBy: { id: 'USR-009', fullName: 'Hiruni Nadeesha' },
  correctionId: null, estate: 'Riverbend', division: 'East Hills', gps: '6.980, 80.635',
  suspectedDisease: 'Blister blight', symptoms: ['Raised patches'], note: 'Original note',
  photo: { imageId: 'IMG-005', altText: 'Synthetic evidence for revision 1' },
}
const middle: ComparableRevision = {
  ...first, id: 'revision-bravo', number: 4, submittedAt: '2026-10-12T15:05:00+05:30',
  note: 'Updated note', photo: { imageId: 'IMG-005', altText: 'Synthetic evidence for revision 4' },
}
const last: ComparableRevision = {
  ...middle, id: 'revision-charlie', number: 8, submittedAt: '2026-10-20T15:05:00+05:30',
  division: 'West Terrace', photo: null,
}
const differences = () => screen.queryByRole('table', { name: /Field differences between/ })

describe('Capture revision comparison', () => {
  it('defaults to the latest adjacent pair in validated order and selects and inspects by ID', async () => {
    render(<RevisionComparison revisions={[last, first, middle]} />)
    const user = userEvent.setup()
    const previous = screen.getByRole('combobox', { name: 'Previous revision' })
    const compared = screen.getByRole('combobox', { name: 'Compared revision' })
    expect(previous).toHaveValue(middle.id)
    expect(compared).toHaveValue(last.id)
    expect(screen.getByRole('table', { name: `Field differences between ${middle.id} and ${last.id}` })).toBeVisible()
    await user.selectOptions(previous, first.id)
    expect(previous).toHaveValue(first.id)
    expect(differences()).toHaveAccessibleName(`Field differences between ${first.id} and ${last.id}`)
    await user.click(screen.getByRole('button', { name: `Inspect ${middle.id}` }))
    expect(compared).toHaveValue(middle.id)
    const rows = within(differences()!).getAllByRole('row')
    expect(rows).toHaveLength(8)
    expect(within(differences()!).getByRole('row', { name: /Field notes Original note Updated note Changed/ })).toBeVisible()
    expect(within(differences()!).getByRole('row', { name: /Evidence reference IMG-005 IMG-005 No change/ })).toBeVisible()
    expect(screen.getByText('1 field changed')).toBeVisible()
  })

  it('handles empty input and preserves a single snapshot without fabricating a pair', () => {
    const { rerender } = render(<RevisionComparison revisions={[]} />)
    expect(screen.getByRole('heading', { name: 'No revisions available' })).toBeVisible()
    rerender(<RevisionComparison revisions={[last]} />)
    expect(screen.getByText('No previous version')).toBeVisible()
    expect(screen.getByText('No evidence available.')).toBeVisible()
    expect(differences()).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('orders missing version numbers by reliable submission timestamps', () => {
    render(<RevisionComparison revisions={[{ ...last, number: undefined }, { ...first, number: null }]} />)
    expect(screen.getByRole('combobox', { name: 'Previous revision' })).toHaveValue(first.id)
    expect(screen.getByRole('combobox', { name: 'Compared revision' })).toHaveValue(last.id)
    expect(within(differences()!).getByRole('columnheader', { name: first.id })).toBeVisible()
  })

  it('uses reliable numbers when submission timestamps cannot establish an order', () => {
    render(<RevisionComparison revisions={[{ ...last, submittedAt: 'invalid' }, { ...first, submittedAt: '2026-02-30' }]} />)
    expect(differences()).toHaveAccessibleName(`Field differences between ${first.id} and ${last.id}`)
    expect(screen.getAllByText('Submission time unavailable')).toHaveLength(2)
  })

  it.each([first.id, '   '])('rejects duplicate or empty IDs (%j)', (id) => {
    render(<RevisionComparison revisions={[first, { ...last, id }]} />)
    expect(screen.getByRole('alert')).toHaveTextContent('missing or duplicate revision IDs')
    expect(differences()).not.toBeInTheDocument()
  })

  it('leaves ambiguous ordering unselected and permits an explicit manual comparison', async () => {
    const tied = { ...last, number: null, submittedAt: first.submittedAt }
    render(<RevisionComparison revisions={[tied, { ...first, number: undefined }]} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Submission order unavailable')
    expect(differences()).not.toBeInTheDocument()
    const user = userEvent.setup()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Left revision' }), first.id)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Right revision' }), tied.id)
    expect(differences()).toHaveAccessibleName(`Field differences between ${first.id} and ${tied.id}`)
  })

  it('does not guess a default when version numbers conflict with submission dates', () => {
    render(<RevisionComparison revisions={[first, { ...last, submittedAt: '2026-10-01' }]} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Submission order unavailable')
    expect(differences()).not.toBeInTheDocument()
  })

  it('does not order a date-only submission against a timestamp on the same recorded day', () => {
    render(<RevisionComparison revisions={[
      { ...first, number: null, submittedAt: '2026-10-06' },
      { ...last, number: null, submittedAt: first.submittedAt },
    ]} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Submission order unavailable')
    expect(differences()).not.toBeInTheDocument()
  })

  it('does not substitute a revision when an initial or existing selection is invalid', async () => {
    const initialSelection = { previousId: 'missing-id', comparedId: last.id }
    const { rerender } = render(<RevisionComparison revisions={[first, middle, last]} initialSelection={initialSelection} />)
    const previous = screen.getByRole('combobox', { name: 'Previous revision' })
    expect(previous).toHaveValue('')
    expect(screen.getByText('Select two available revisions.')).toBeVisible()
    const user = userEvent.setup()
    await user.selectOptions(previous, last.id)
    expect(screen.getByText('Select two different revisions.')).toBeVisible()
    await user.selectOptions(previous, middle.id)
    expect(differences()).toBeVisible()
    rerender(<RevisionComparison revisions={[first, last]} initialSelection={initialSelection} />)
    expect(previous).toHaveValue('')
    expect(differences()).not.toBeInTheDocument()
  })

  it('enlarges only known synthetic evidence, supports Escape and restores trigger focus', async () => {
    render(<RevisionComparison revisions={[first, last]} />)
    expect(screen.getByText('No evidence available.')).toBeVisible()
    expect(screen.getByRole('img', { name: first.photo!.altText })).toHaveAccessibleDescription('Synthetic demonstration evidence')
    const trigger = screen.getByRole('button', { name: `Enlarge evidence for ${first.id}` })
    const user = userEvent.setup()
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: `Evidence illustration · ${first.id}` })
    expect(within(dialog).getByRole('button', { name: 'Close dialog' })).toHaveFocus()
    expect(within(dialog).getByRole('img')).toHaveAccessibleName(first.photo!.altText)
    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})
