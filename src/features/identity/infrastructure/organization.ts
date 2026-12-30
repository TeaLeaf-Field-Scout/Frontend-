import { z } from 'zod'
import type { HttpClient } from '@/shared/api'
import type { IdentityAdminPort } from '../application/ports'
import type { EstateSummary, DivisionSummary } from '../domain/models'

const location = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string().nullable(),
  status: z.enum(['active', 'inactive']),
  version: z.number().int().positive(),
})
const estate = location.extend({ region: z.string().nullable(), divisionCount: z.number().int().nonnegative() })
const division = location.extend({ estateId: z.string().uuid() })
const root = '/api/v1/'
export function organization(
  http: HttpClient,
): Pick<
  IdentityAdminPort,
  | 'listEstates'
  | 'listDivisions'
  | 'getEstate'
  | 'getDivision'
  | 'createEstate'
  | 'createDivision'
  | 'updateEstate'
  | 'updateDivision'
> {
  async function all<T extends { id: string }>(path: string, schema: z.ZodType<T>, signal?: AbortSignal) {
    const rows: T[] = []
    const ids = new Set<string>()
    for (let page = 1; ; page++) {
      const data = await http.get(root + path, z.object({ items: z.array(schema), total: z.number().int().nonnegative() }), {
        signal,
        query: { page, pageSize: 100, sort: 'code' },
      })
      for (const item of data.items) {
        if (ids.has(item.id)) throw new Error('Directory changed. Reload the list.')
        ids.add(item.id)
        rows.push(item)
      }
      if (rows.length === data.total) return rows
      if (!data.items.length || rows.length > data.total) throw new Error('Incomplete directory')
    }
  }
  function estateRow(e: z.infer<typeof estate>): EstateSummary {
    return {
      id: e.code,
      recordId: e.id,
      version: e.version,
      name: e.name ?? '',
      region: e.region ?? '',
      status: e.status,
      divisionCount: e.divisionCount,
      observationCount: null,
      supervisor: null,
      expert: null,
    }
  }
  function parentFor(rows: EstateSummary[], key: string) {
    const estate = rows.find((e) => e.recordId === key || e.id === key)
    if (!estate?.recordId) throw new Error('Estate unavailable')
    return estate
  }
  function divisionRow(d: z.infer<typeof division>, parent: EstateSummary): DivisionSummary {
    if (d.estateId !== parent.recordId) throw new Error('Parent changed')
    return {
      id: d.code,
      recordId: d.id,
      parentId: d.estateId,
      version: d.version,
      name: d.name ?? '',
      estateId: parent.id,
      estateName: parent.name,
      status: d.status,
      fieldWorkers: [],
      observationCount: null,
      pendingReviewCount: null,
      verifiedCount: null,
    }
  }
  const estates = async (signal?: AbortSignal) => (await all('estates', estate, signal)).map(estateRow)
  async function divisions(signal?: AbortSignal, knownParents?: EstateSummary[]) {
    const [rows, parents] = await Promise.all([all('divisions', division, signal), knownParents ?? estates(signal)])
    return rows.map((row) => divisionRow(row, parentFor(parents, row.estateId)))
  }
  const lookup = <T extends { id: string }>(items: T[], id: string) => {
    const matches = items.filter((x) => x.id === id)
    if (matches.length !== 1) throw new Error('Location unavailable or ambiguous')
    return matches[0]
  }
  return {
    listEstates: estates,
    listDivisions: divisions,
    async getEstate(id, signal) {
      const parents = await estates(signal)
      const current = lookup(parents, id)
      const row = estateRow(await http.get(root + 'estates/' + current.recordId, estate, { signal }))
      return {
        estate: row,
        divisions: (await divisions(signal, parents)).filter((d) => d.estateId === row.id),
        team: [],
        activity: [],
      }
    },
    async getDivision(id, signal) {
      const parents = await estates(signal)
      const current = lookup(await divisions(signal, parents), id)
      const row = await http.get(root + 'divisions/' + current.recordId, division, { signal })
      const parent = parentFor(parents, row.estateId)
      return {
        division: divisionRow(row, parent),
        region: parent.region,
        supervisor: null,
        expertConfirmedCaseIds: [],
        recentObservations: [],
      }
    },
    async createEstate(input) {
      return estateRow(await http.post(root + 'estates', input, estate))
    },
    async updateEstate(id, { recordId, ...input }) {
      if (!recordId || !input.version || !id) throw new Error('Reload the estate')
      return estateRow(await http.put(root + 'estates/' + recordId, input, estate))
    },
    async createDivision(input) {
      const parent = parentFor(await estates(), input.estateId)
      return divisionRow(await http.post(root + 'divisions', { ...input, estateId: parent.recordId }, division), parent)
    },
    async updateDivision(id, { recordId, ...input }) {
      if (!recordId || !input.version || !id) throw new Error('Reload the division')
      const parents = await estates()
      const row = await http.put(root + 'divisions/' + recordId, input, division)
      return divisionRow(row, parentFor(parents, row.estateId))
    },
  }
}
