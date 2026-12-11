# Authentication and session integration

Production Identity remains pending approved contracts. The guard fails closed for production Analytics. The optional local mode uses the frozen backend's login, session and logout endpoints. The backend issues the HttpOnly session cookie, verifies reporting permissions, and enforces estate and division scope. Browser requests use same-origin credentials. Request proof for logout and audited writes is held in memory.

Before showing reports, the guard verifies the backend profile and reporting grant. A 401 returns the user to Login. An unavailable check offers Retry. A valid session without reporting permission sees access denied. Each accepted session gets a separate report query client keyed to the verified account and session epoch. Unmount cancels queries and clears cached reports. Polling and focus revalidation check the session.

Before a local export, a separate session request validates request proof with a 15-second timeout and caller cancellation. An invalid, unavailable or expired response prevents the export request. The frontend does not automatically retry exports.

The Vite proxy accepts a loopback HTTP origin only in explicit local development mode. The backend enforces Origin, request proof and cookie rules. The synthetic demo uses a separate development-only route and fixture scope. The production build and Vite preview disable both local reporting mode and the demo. Existing password recovery retains the team's pending adapter.

## Historical disposable verification

Prior local verification exercised restricted and broad reporting scopes, out-of-scope 403 responses, logout across tabs and cookie-loss redirects. Switching from broad to restricted access cleared the old report and kept export unavailable while the new report was pending. Protected route regression tests cover unauthenticated and temporarily unavailable sessions.

A separate backend harness used its injectable clock at 6,000 times normal speed to exercise idle expiry, absolute expiry and rejection of a replayed logged-out session. The configured 30-minute and eight-hour durations were retained. The test used accelerated time. Production-duration and production-provider behavior remain unverified.
