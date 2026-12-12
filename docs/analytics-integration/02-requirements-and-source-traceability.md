# Requirement and source traceability

| Reviewed source | Integration decision |
| --- | --- |
| Interim Report, sections 5.4.8 and 5.4.9 | REQ-53 covers estate dashboard indicators. REQ-55 through REQ-58 cover trends, blocks, bush health, filters, PDF/XLSX and export logging. REQ-59 through REQ-64 describe EIDSS rules that require owner approval. |
| Software Project Draft Proposal, section 4.4, and TeaLeaf Field Scout project slides | Keep manager analytics and reporting in scope. Geographic and EIDSS features depend on approved data contracts and governance. |
| TeaLeaf Field Scout PRD, management-dashboard scope and roles | The PRD places estate analytics in the companion admin application. The local API uses a reporting grant. The team still needs to approve the production Identity entitlement for the Estate Manager persona. |
| Final Work Distribution, Member 4 section, and Web Team Development Guide, section 1 | The distribution assigns Estate Manager and Analytics to Member 4. The newer frontend guide lists Analytics under Member 5. Team lead confirmation remains open. |
| Design System Details, section 4, and Interim Report, section 2.3 | Analytics uses Poppins headings and Inter body text. Integrated team tokens and feature-scoped styling preserve the verified local appearance while older palette and type-scale references differ. The frontend uses React and TypeScript. The specified jsPDF integration remains pending its reporting contract. |
| Microservices Roadmap and Backend Team Setup Guide | Keep service contracts independent. The roadmap describes an eventual Gateway and Identity-first sequencing. The frozen local integration uses NestJS, Drizzle, PostgreSQL and OpenAPI. |
| Web Team Collaboration Guide and Frontend Team Development Guide | Shared routing, authentication, shell and tooling changes require team-owner review before integration and merge. |
| Module-wise Web UI Design and Implementation Baseline v3.8 | The older baseline proposes Express, SQLite and JWT. The verified local integration uses the frozen NestJS backend and cookie-based contract. |
| Frozen release source, Data Freshness integration and reporting reviews | Preserve eight visible pages, the protected legacy freshness redirect and nine report types. Historical verification supports independent capture and diagnosis dates, synthetic block metrics and audit-before-delivery. |

REQ-54 states, "The system shall display disease hotspot and disease spread maps based on observation locations." The source is the Interim Report, section 5.4.8, PDF page 57. **Both maps remain deferred.**

The eight visible pages are Analytics Dashboard, Estate Overview, Division Overview, Observation Statistics, Disease Distribution, Suspected vs Confirmed, Review Bottlenecks, and Reporting Filters. Data Freshness is integrated into report pages. The protected legacy freshness route opens Dashboard with details expanded. Report retrieval time records when the report was fetched. Source publication time records when the underlying data was published.

Team owners still need to resolve the verified-only disease cohort versus the broader review-workload population. The current implementation preserves the existing cohort and event-date semantics.
