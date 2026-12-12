import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EvidenceImage } from '@/features/capture'

const original = {
  imageId: 'IMG-005',
  altText: 'Synthetic tea leaf evidence placeholder for OBS-005, revision 1',
}

describe('Capture evidence image', () => {
  it.each(['IMG-005', 'IMG-014'])('renders the five local illustration layers for %s', (imageId) => {
    const { container } = render(<EvidenceImage evidence={{ ...original, imageId }} />)
    const image = screen.getByRole('img', { name: original.altText })
    expect(image).toHaveAccessibleDescription('Synthetic demonstration evidence')
    expect(screen.getByText('Synthetic demonstration evidence')).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('Loading evidence')

    const layers = container.querySelectorAll('img')
    expect(layers).toHaveLength(5)
    for (const layer of layers) {
      expect(layer).toHaveAttribute('alt', '')
      expect(layer.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)
      fireEvent.load(layer)
    }
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getAllByRole('img')).toEqual([image])
  })

  it('preserves the revision alt text when the same image is reused', () => {
    const { rerender } = render(<EvidenceImage evidence={original} />)
    const corrected = { ...original, altText: 'Synthetic tea leaf evidence placeholder for OBS-005, revision 2' }
    rerender(<EvidenceImage evidence={corrected} />)
    expect(screen.getByRole('img')).toHaveAccessibleName(corrected.altText)
  })

  it('announces missing evidence without rendering an illustration', () => {
    render(<EvidenceImage evidence={null} />)
    expect(screen.getByRole('status')).toHaveTextContent('No evidence available.')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it.each([
    { imageId: 'IMG-999', altText: 'Unknown asset' },
    { ...original, imageSource: { kind: 'licensed_photo' } },
  ])('does not substitute a synthetic illustration for unsupported evidence ($imageId)', (evidence) => {
    const { container } = render(<EvidenceImage evidence={evidence} />)
    expect(screen.getByRole('status')).toHaveTextContent('Evidence illustration unavailable.')
    expect(container.querySelector('img')).toBeNull()
  })

  it('announces a failed layer instead of leaving the loading state active', () => {
    const { container } = render(<EvidenceImage evidence={original} />)
    fireEvent.error(container.querySelectorAll('img')[0])
    expect(screen.getByRole('status')).toHaveTextContent('Evidence illustration unavailable.')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('applies thumbnail sizing and visual transforms without adding controls', () => {
    render(<EvidenceImage evidence={original} thumbnail zoom={150} rotation={90} />)
    const image = screen.getByRole('img', { name: original.altText })
    expect(image).toHaveClass('thumbnailScene')
    expect(image).toHaveStyle({ transform: 'scale(1.5) rotate(90deg)' })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
