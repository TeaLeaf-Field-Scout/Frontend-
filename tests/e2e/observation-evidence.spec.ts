import { expect, test } from '@playwright/test'
import { registerTestServer } from './fixtures.ts'

const appURL = registerTestServer(test, { fixtureAuth: true })
const queue = '/dev/reviews?status=resubmitted'
const details = '/dev/reviews/observations/OBS-005?status=resubmitted'
const viewer = '/dev/reviews/observations/OBS-005/evidence?status=resubmitted&revision=OBSR-005-2'

for (const width of [1440, 390]) {
  test(`hands off recorded evidence and returns to observation details at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const requests: string[] = []
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) {
        requests.push(`${request.method()} ${request.url()}`)
      }
    })
    const storage = () => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
    await page.goto(appURL(queue))
    const before = await storage()
    const main = page.getByRole('main')
    await main.getByRole('link', { name: 'OBS-005', exact: true }).click()
    await expect(page).toHaveURL(appURL(details))
    const handoff = main.getByRole('link', { name: 'Open evidence viewer' })
    await expect(handoff).toHaveAttribute('href', viewer)
    await handoff.press('Enter')
    await expect(page).toHaveURL(appURL(viewer))
    const heading = main.getByRole('heading', { name: 'Observation Evidence Viewer' })
    await expect(heading).toBeVisible()
    await expect(heading.getByText('Observation Evidence Viewer')).toBeFocused()
    await expect(main.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
    await expect(main.getByRole('img', { name: /revision 2/i })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Evidence Viewer')).toHaveAttribute('aria-current', 'page')
    if (width === 390) {
      await page.getByRole('button', { name: 'Open navigation' }).press('Enter')
      const drawer = page.getByRole('dialog', { name: 'Navigation' })
      await expect(drawer.getByRole('link', { name: 'Observation Review', exact: true })).toHaveClass(/active/)
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
    }
    const enlarge = main.getByRole('button', { name: 'Enlarge evidence' })
    await enlarge.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Expanded evidence image' })
    await expect(dialog.getByRole('img', { name: /revision 2/i })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(enlarge).toBeFocused()
    await expect(main.getByRole('button')).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.goBack()
    await expect(page).toHaveURL(appURL(details))
    await expect(handoff).toBeVisible()
    await page.goto(appURL(viewer))
    await page.reload()
    await expect(main.getByRole('heading', { name: 'Revision 2 · OBSR-005-2' })).toBeVisible()
    await main.getByRole('link', { name: 'Back to observation review' }).press('Enter')
    await expect(page).toHaveURL(appURL(details))
    await expect(handoff).toBeVisible()
    await main.getByRole('link', { name: 'Back to Queue' }).press('Enter')
    await expect(page).toHaveURL(appURL(queue))
    await expect(main.getByRole('link', { name: 'OBS-005', exact: true })).toBeVisible()
    expect(await storage()).toEqual(before)
    expect(requests).toEqual([])
  })
}

test('direct entry displays missing evidence or an unavailable target without substitution', async ({ page }) => {
  const main = page.getByRole('main')
  await page.goto(appURL('/dev/reviews/observations/OBS-004/evidence?revision=OBSR-004-1'))
  await expect(main.getByRole('heading', { name: 'Revision 1 · OBSR-004-1' })).toBeVisible()
  await expect(main.getByText('No evidence available.')).toBeVisible()
  await expect(main.getByRole('button', { name: 'Enlarge evidence' })).toHaveCount(0)

  await page.goto(appURL(viewer.replace('OBSR-005-2', 'OBSR-014-1')))
  await expect(main.getByRole('heading', { name: 'Evidence viewer unavailable in this preview' })).toBeVisible()
  await expect(main.getByRole('img')).toHaveCount(0)
})

test('round-trips encoded recorded IDs in the browser and withholds a double-encoded alias', async ({ page }) => {
  const id = 'OBS-TEST/05 % leaf'
  const revision = 'OBSR-TEST/05 % leaf-1'
  // Add a test-local scoped record before the development read adapter reads its fixture.
  await page.route('**/src/features/review/testing/dashboardWorkspace.ts*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}
      dashboardWorkspace.observations.push({ ...dashboardWorkspace.observations.find(({ id }) => id === 'OBS-014'), id: ${JSON.stringify(id)} });` })
  })
  const encoded = encodeURIComponent(id)
  const scopedDetails = `/dev/reviews/observations/${encoded}`
  const search = new URLSearchParams({ revision })
  await page.goto(appURL(scopedDetails))
  await page.getByRole('link', { name: 'Open evidence viewer' }).press('Enter')
  await expect(page).toHaveURL(appURL(`${scopedDetails}/evidence?${search}`))
  await expect(page.getByRole('heading', { name: `Revision 1 · ${revision}` })).toBeVisible()
  await page.getByRole('link', { name: 'Back to observation review' }).press('Enter')
  await expect(page).toHaveURL(appURL(scopedDetails))

  await page.goto(appURL(`${scopedDetails.replace('%2F', '%252F')}/evidence?${search}`))
  await expect(page.getByRole('heading', { name: 'Evidence viewer unavailable in this preview' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to observation review' })).toHaveCount(0)
})

for (const { malformed, encoded, revision, label } of [
  { malformed: 'AUDIT-%ZZ', encoded: 'AUDIT-%25ZZ', revision: 'AUDIT-%ZZ', label: 'literal percent' },
  { malformed: 'AUDIT-%FF', encoded: 'AUDIT-%EF%BF%BD', revision: 'AUDIT-\uFFFD', label: 'replacement character' },
]) {
  test(`opens the encoded ${label} revision and rejects its malformed alias`, async ({ page }) => {
    const illustration = `Fixture evidence for ${revision}`
    // Extend the real preview adapter only in this browser, leaving its canonical fixture intact.
    await page.route('**/src/features/review/testing/observationDetailsFixture.ts*', async (route) => {
      const response = await route.fetch()
      const source = await response.text()
      const adapterExport = 'export const getObservationReviewFixture ='
      expect(source).toContain(adapterExport)
      await route.fulfill({ response, body: `${source.replace(adapterExport, 'const readFixture =')}
        export async function getObservationReviewFixture(...args) {
          const review = await readFixture(...args);
          review.revisions.push({ ...review.revisions[1], number: 3, id: ${JSON.stringify(revision)},
            photo: { imageId: 'IMG-005', altText: ${JSON.stringify(illustration)} } });
          return review;
        }` })
    })
    const main = page.getByRole('main')
    const path = '/dev/reviews/observations/OBS-005/evidence?revision='
    await page.goto(appURL(`${path}${encoded}`))
    await expect(main.getByRole('heading', { name: `Revision 3 · ${revision}` })).toBeVisible()
    await expect(main.getByRole('img')).toHaveCount(1)
    await expect(main.getByRole('img', { name: illustration })).toBeVisible()

    await page.goto(appURL(`${path}${malformed}`))
    await expect(main.getByRole('heading', { name: 'Evidence viewer unavailable in this preview' })).toBeVisible()
    await expect(main.getByRole('img')).toHaveCount(0)
  })
}
