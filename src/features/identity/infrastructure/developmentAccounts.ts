// Synthetic accounts for local fixture mode. Never use these with a live service.
export const DEVELOPMENT_PASSWORD = 'TeaLeaf-Local-Only!2026'

export const DEVELOPMENT_ACCOUNTS = [
  { id: 'USR-9101', fullName: 'Demo Administrator', role: 'ADMINISTRATOR' },
  { id: 'USR-9102', fullName: 'Demo Supervisor', role: 'SUPERVISOR' },
  { id: 'USR-9103', fullName: 'Demo Disease Expert', role: 'DISEASE_EXPERT' },
  { id: 'USR-9104', fullName: 'Demo Reporting User', role: 'REPORTING_USER' },
] as const
