# API and reporting verification

The frozen local Swagger contract describes nine versioned report reads, legacy reads, local authentication, and estate and general report exports. Frontend adapters validate expected report responses. Historical local integration checks verified unauthenticated and wrong-origin rejection. Production endpoint reachability and entitlements remain pending.

PDF and XLSX are generated server-side. The backend validates authorization, report scope and snapshot/view proof, generates the PDF or SheetJS workbook, and commits the audit event before delivery. The frontend checks media type, file signature, bounded size and sanitized filenames. An uncertain export result retains a reconciliation reference and has no automatic retry. The demo uses synthetic snapshots for CSV and browser print.

The Interim Report lists jsPDF. Integration remains pending an approved reporting contract that preserves scope, snapshot consistency, file integrity and audit-before-delivery.

## Historical disposable integration

- The frozen backend rehearsal used an isolated PostgreSQL database. The nine report reads were checked with a valid session, and restricted estate and division reads returned 403.
- From each of the eight pages, refresh issued one current report request and one freshness request. The protected legacy freshness route opened Dashboard with details expanded.
- The UI delivered 18 artifacts covering PDF and XLSX for all nine report types. At delivery, the rehearsal found a committed audit event for each artifact and matched its file size and SHA-256 to the row. The checksum comparison was a rehearsal assertion.
- The rehearsal extracted text from all nine PDFs and parsed all nine workbooks. The workbooks contained numeric cells and passed checks for the absence of formulas, VBA and external workbook links. Separate Unicode stress and audit-fault evidence falls outside that run.
- A later targeted, post-transfer disposable verification downloaded one authorized PDF and one authorized XLSX after the pre-export correction. Both matched their committed audit records by size and SHA-256.

The frontend regression suite covers fixtures, mocked transport responses, scoped CSV, refresh and access failures. These checks and the historical real-server rehearsal have different scopes. Production delivery, authorization and upstream data remain pending validation.
