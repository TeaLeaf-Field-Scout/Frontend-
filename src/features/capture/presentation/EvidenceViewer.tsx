import { useState, type ComponentProps } from 'react'
import { Button, Modal } from '@/shared/components'
import { EvidenceImage } from './EvidenceImage'
import { resolveEvidenceAssets } from './evidenceAssets'

export function EvidenceViewer({ evidence }: Pick<ComponentProps<typeof EvidenceImage>, 'evidence'>) {
  const [expanded, setExpanded] = useState(false)
  const canEnlarge = evidence && (!evidence.imageSource || evidence.imageSource.kind === 'synthetic_illustration')
    && resolveEvidenceAssets(evidence.imageId)

  return (
    <>
      <EvidenceImage evidence={evidence} />
      {canEnlarge && (
        <Button variant="secondary" icon="expand" onClick={() => setExpanded(true)}>Enlarge evidence</Button>
      )}
      <Modal open={expanded && Boolean(canEnlarge)} title="Expanded evidence image" size="large" onClose={() => setExpanded(false)}>
        <EvidenceImage evidence={evidence} />
      </Modal>
    </>
  )
}
