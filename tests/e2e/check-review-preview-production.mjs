import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

// Run after the production build. The ordinary Playwright suite uses the development server.
const outDir = process.env.REVIEW_PREVIEW_BUILD_DIR ?? 'dist'
const previewPaths = [
  '/dev/reviews/dashboard',
  '/dev/reviews/corrections',
  '/dev/reviews/corrections/COR-005?status=resubmitted',
  '/dev/reviews/corrections/COR-005/compare?status=resubmitted',
  '/dev/reviews/referrals?sent=REF-042',
  '/dev/reviews/referrals/REF-006/diagnosis?sent=REF-042',
  '/dev/reviews/quarantine',
  '/dev/reviews/quarantine/QUA-002',
  '/dev/reviews/division-quarantine',
  '/dev/reviews/division-quarantine/DQ-TEST',
  '/dev/reviews/division-quarantine/DQ-TEST/assignment/new',
  '/dev/reviews/division-quarantine/DQ-TEST/assignments/ASG-TEST',
  '/dev/reviews/division-quarantine/DQ-TEST/assignments/ASG-TEST/history',
  '/dev/reviews/history',
  '/dev/reviews/history?section=assignments',
  '/dev/reviews/assignments',
  '/dev/reviews/assignments/ASG-M02-DEMO%2Fdrainage%3Aridge?from=history',
  '/dev/reviews/assignments/draft/new',
  '/dev/reviews/assignments/draft/ASG-A06-DEMO%2Finspection%3Aridge/edit',
  '/dev/reviews/assignments/draft/ASG-A06-DEMO%2Ftask%3Avalley/edit',
  '/dev/reviews/assignments/new',
  '/assignments',
  '/assignments/sample',
  '/assignments/new',
  '/assignments/draft/new',
  '/assignments/sample/edit',
  '/assignments/draft/sample/edit',
  '/dev/reviews',
  '/dev/reviews/observations/OBS-005',
  '/dev/reviews/observations/OBS-005/compare',
  '/dev/reviews/observations/OBS-005/evidence?revision=OBSR-005-2',
]
const previewMarkers = [
  'Evidence viewer unavailable in this preview',
  '/dev/reviews',
  'Development Preview',
  'Compare submitted snapshots',
  'Observation Review ·',
  // Check the authenticated Supervisor route separately below.
  'Correction Queue',
  'View correction requests and their recorded revision status.',
  'Recorded counts in this preview workspace',
  'Recorded correction history',
  'Correction base revision',
  'Correction candidate revision',
  'Original vs Revised',
  'The recorded base and candidate references are missing or inconsistent.',
  'COR-041',
  'Expert Referral Status',
  'Expert diagnosis details unavailable',
  'View diagnosis details',
  'Recorded case links and diagnoses for referrals in your workspace.',
  'REF-042',
  'Ingestion Quarantine Queue',
  'Review current division operating status and recorded quarantine periods in this fixture workspace.',
  'Full quarantine details, related Quarantine Assignments and release actions are unavailable in this preview.',
  'Operational assignment submission and release actions are unavailable in this preview.',
  'Quarantine Assignment Preview',
  'Quarantine Assignment History',
  'Quarantine release execution is unavailable in this preview.',
  'No division quarantine records available',
  'This record could not be uniquely resolved in the preview workspace.',
  'Recorded intake and decision states for quarantined offline items.',
  'QDEVOBS-002',
  'Selected observation decisions recorded in this fixture workspace.',
  'No decision history available',
  'OBSR-005-2',
  'Updated synthetic symptom description',
  'This observation is unavailable in the Review development preview',
  'DEMO-FIELDWORK:',
  'ASG-M02-DEMO/',
  'Recorded assignment activity',
  'This assignment could not be uniquely resolved in the demo scope.',
  'View Assignment History',
  'Assignment Draft Preview',
  'Assignment Draft Edit Preview',
  'ASG-A06-DEMO/',
  'Synthetic drainage draft recorded.',
  'Validate draft preview',
  'draft-demo-worker-alder',
  'Draft Demo Crossed Division',
]

for (const relativePath of await readdir(outDir, { recursive: true })) {
  assert.doesNotMatch(relativePath, /ReviewPreviewLayout|Observation(Review|Compare|Evidence)Page|ReviewQueuePage|Correction(Queue|Detail|Compare)Page|ReferralsPage|ExpertDiagnosisPage|Quarantine(Queue|Record)Page|DivisionOperationalQuarantinePage|OperationalQuarantineDetailsPage|DecisionHistoryPage|CorrectionReadBoundary|correctionRevisions|dashboardWorkspace|observationDetailsFixture|Assignment(PreviewPages|DraftForm|Draft(Edit)?PreviewPage|List|Details|Activity|History)|assignment(List|Read)Fixture|assignmentDraft(PreviewOptions|EditModel)|assignmentPreviewWorkspace/)
  if (!/\.(js|css|html|map)$/.test(relativePath)) continue
  const content = await readFile(join(outDir, relativePath), 'utf8')
  for (const marker of previewMarkers) {
    assert.ok(!content.includes(marker), `Found development marker "${marker}" in ${relativePath}`)
  }
}
console.log('Production bundle excludes Review preview route, page, and fixture markers.')

const server = await preview({ configLoader: 'runner', build: { outDir }, preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  const address = server.httpServer.address()
  assert.ok(address && typeof address !== 'string', 'Production server did not open a TCP port')
  const url = `http://127.0.0.1:${address.port}/`
  browser = await chromium.launch()
  const page = await browser.newPage()

  await page.goto(url)
  await expect(page).toHaveURL(`${url}#/login`)
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()

  await page.goto(`${url}#/home`)
  await expect(page).toHaveURL(`${url}#/login?next=%2Fhome`)
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  await page.goto(`${url}#/reviews/dashboard`)
  await expect(page).toHaveURL(`${url}#/login?next=%2Freviews%2Fdashboard`)
  await expect(page.getByRole('heading', { name: 'Supervisor Dashboard' })).toHaveCount(0)
  const navigation = page.getByRole('navigation', { name: 'Main' })
  const homeNavigation = navigation.getByRole('link', { name: 'Home', exact: true })
  const reviewNavigation = navigation.getByRole('link', { name: /^(Dashboard|Fieldwork Assignments|Observation Review|Corrections|Expert Referrals|Quarantine|Division Operational Quarantine|Decision History)$/ })

  for (const path of previewPaths) {
    await page.goto(`${url}#${path}`)
    await expect(page).toHaveURL(`${url}#${path}`)
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await expect(homeNavigation).toBeVisible()
    await expect(homeNavigation).toHaveAttribute('href', '#/home')
    await expect(homeNavigation).not.toHaveAttribute('aria-current', 'page')
    await expect(reviewNavigation).toHaveCount(0)
    console.log(`Production hash fallback verified for ${path}`)
  }
  await page.getByRole('link', { name: 'Go home', exact: true }).click()
  await expect(page).toHaveURL(`${url}#/login?next=%2Fhome`)
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible()
  console.log(`Production Login, guarded Home redirect and all ${previewPaths.length} fallbacks verified in Chromium.`)
} finally {
  await browser?.close()
  await server.close()
}
