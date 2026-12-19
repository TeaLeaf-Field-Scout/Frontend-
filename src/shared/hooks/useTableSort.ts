import { useState } from 'react'

export type TableSortState = { columnId: string; direction: 'ascending' | 'descending' }

export function nextTableSort(columnId: string, previous?: TableSortState): TableSortState {
  return { columnId, direction: previous?.columnId === columnId && previous.direction === 'ascending' ? 'descending' : 'ascending' }
}

/**
 * Client-side column sorting for DataTable: sorts the whole filtered list before pagination.
 * Until a column is chosen rows keep their original order. Numbers sort
 * numerically; everything else uses a case-insensitive, numeric-aware comparison.
 */
export function sortTableRows<Row>(rows: readonly Row[], values: Record<string, (row: Row) => string | number>, sort?: TableSortState) {
  const value = sort ? values[sort.columnId] : undefined
  return (
    sort && value
      ? [...rows].sort((a, b) => {
          const first = value(a)
          const second = value(b)
          const result = typeof first === 'number' && typeof second === 'number' ? first - second : String(first).localeCompare(String(second), undefined, { numeric: true, sensitivity: 'base' })
          return sort.direction === 'ascending' ? result : -result
        })
      : rows
  )
}

export function useTableSort<Row>(rows: readonly Row[], values: Record<string, (row: Row) => string | number>, initial?: TableSortState) {
  const [sort, setSort] = useState<TableSortState | undefined>(initial)
  return {
    rows: sortTableRows(rows, values, sort),
    sort,
    onSort(columnId: string) {
      setSort((previous) => nextTableSort(columnId, previous))
    },
  }
}
