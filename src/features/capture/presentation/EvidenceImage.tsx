import { useId, useState } from 'react'
import type { ObservationRevision } from '../domain/revision'
import { resolveEvidenceAssets } from './evidenceAssets'
import styles from './EvidenceImage.module.css'

type EvidenceReference = NonNullable<ObservationRevision['photo']> & {
  imageSource?: { kind: string }
}

interface EvidenceImageProps {
  evidence?: EvidenceReference | null
  thumbnail?: boolean
  zoom?: number
  rotation?: number
}

export function EvidenceImage({ evidence, thumbnail = false, zoom = 100, rotation = 0 }: EvidenceImageProps) {
  if (!evidence) return <p className={styles.fallback} role="status">No evidence available.</p>

  const pieces = evidence.imageSource && evidence.imageSource.kind !== 'synthetic_illustration'
    ? undefined
    : resolveEvidenceAssets(evidence.imageId)
  if (!pieces) return <p className={styles.fallback} role="status">Evidence illustration unavailable.</p>

  return (
    <EvidenceScene
      key={evidence.imageId}
      pieces={pieces}
      altText={evidence.altText.trim() ? evidence.altText : `Synthetic tea leaf illustration for ${evidence.imageId}`}
      thumbnail={thumbnail}
      zoom={zoom}
      rotation={rotation}
    />
  )
}

function EvidenceScene({ pieces, altText, thumbnail, zoom, rotation }: {
  pieces: NonNullable<ReturnType<typeof resolveEvidenceAssets>>
  altText: string
  thumbnail: boolean
  zoom: number
  rotation: number
}) {
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set())
  const [failed, setFailed] = useState(false)
  const provenanceId = useId()

  if (failed) return <p className={styles.fallback} role="status">Evidence illustration unavailable.</p>

  return (
    <div className={styles.imageWindow}>
      <div
        className={thumbnail ? `${styles.scene} ${styles.thumbnailScene}` : styles.scene}
        role="img"
        aria-label={altText}
        aria-describedby={provenanceId}
        style={{ transform: `scale(${zoom / 100}) rotate(${rotation}deg)` }}
      >
        {pieces.map(({ src, className }) => (
          <img
            key={src}
            src={src}
            className={className}
            alt=""
            onLoad={() => setLoaded((current) => new Set(current).add(src))}
            onError={() => setFailed(true)}
          />
        ))}
      </div>
      {loaded.size < pieces.length && <span className={styles.imageLoading} role="status">Loading evidence…</span>}
      <span id={provenanceId} className={thumbnail ? `${styles.chip} ${styles.thumbnailChip}` : styles.chip}>
        Synthetic demonstration evidence
      </span>
    </div>
  )
}
