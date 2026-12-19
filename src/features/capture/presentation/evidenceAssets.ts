import leaf from './assets/leaf.svg?inline'
import spot1 from './assets/spot-1.svg?inline'
import spot2 from './assets/spot-2.svg?inline'
import spot3 from './assets/spot-3.svg?inline'
import spot4 from './assets/spot-4.svg?inline'
import styles from './EvidenceImage.module.css'

const pieces = [
  { src: leaf, className: styles.leaf },
  { src: spot1, className: styles.spot1 },
  { src: spot2, className: styles.spot2 },
  { src: spot3, className: styles.spot3 },
  { src: spot4, className: styles.spot4 },
]

// The committed Capture seed uses this illustration for these two evidence records.
const illustrations = new Map([
  ['IMG-005', pieces],
  ['IMG-014', pieces],
])

export function resolveEvidenceAssets(imageId: string) {
  return illustrations.get(imageId)
}
