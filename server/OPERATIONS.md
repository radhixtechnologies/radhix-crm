# Release checks

Run the client lint, tests and build and the server tests in the deployment workflow before rollout. Server tests must use an isolated disposable MongoDB database. Do not run tests with a production connection string. The GitHub workflow uses a temporary MongoDB service. Keep the existing release and its configuration available until the new release passes verification.

## Optional sales assistant

Set CRM_AI_ENDPOINT to the full URL of an approved chat completions endpoint, CRM_AI_MODEL to its model ID and CRM_AI_KEY to the server-side credential if required. HTTPS is required except for loopback services. Keep these values out of Vite and source control. The endpoint must accept JSON messages and return choices[0].message.content. Leave the endpoint unset to use only the editable template. Restart the API after changing configuration.

The provider receives a fixed prompt based on the chosen language, channel and lead stage. Users can review and copy text. This feature has no delivery action. Test provider connectivity with a synthetic lead before enabling it for a team.

## Health and monitoring

Use /api/ready to check database readiness and /api/health to check server reachability. Monitor server logs for JSON events api_error and slow_response. These events include the request ID sent to the browser in X-Request-Id, HTTP status, route template and elapsed milliseconds. A slow response takes at least 1500 ms. Configure alerts on the hosting platform. See RECOVERY.md for key management and encrypted backup drills.

## Staging verification

- Check account isolation with two test companies. Revoke one device and confirm it loses access on the next request.
- Confirm private chat alerts using two test users and test retry after a network interruption.
- Exercise stage and score automation with test records only. Check existing follow-up dates are preserved.
- Verify invoice balances and payroll records with authorized account owners. Previously auto-generated paid records require reconciliation.
- Confirm mobile navigation, printed reports and exported workbook columns. Run Flutter tests on a host with the Flutter SDK.
- Check certificate validity, reverse proxy routing and notification delivery in staging. If readiness or access checks fail, restore the previous application release before investigating.

## Local and deployment verification

Run node scripts/checkWorkspaceLoad.js from server for the loopback smoke benchmark. It uses a randomly named disposable local MongoDB database and 400 synthetic leads. It measures readiness and authenticated planner response times with five workers. It does not estimate live capacity.

The deployment workflow expects the PM2 process name crm-backend and a checkout that can fast-forward to the tested commit. Verify that name before rollout. It checks HTTPS liveness and readiness after restart. A failed check marks the release failed and needs operator review. It does not automatically roll back. The separate mobile workflow runs on mobile pull requests and manual dispatch.

## Payroll review

Use a dedicated read-only credential for an authorized copy of the payroll database. Supply PAYROLL_REVIEW_URI and PAYROLL_REVIEW_DB to node scripts/reviewPayroll.js. Output contains aggregate counts only. The legacy pattern is based on the previous generator's amounts and payment day. Legitimate records may also match. Compare against independent payment records before deciding whether any correction is needed. This script never updates payroll.

## Offline lead board

Only stage moves made on an already open board while the browser reports offline are queued. Session storage holds lead IDs, original and requested stages, update timestamps, session ID and retry state. Keep the original tab open and signed in. Reconnecting retries pending changes. Review conflicts before discarding and making a new change. Reaching an already applied stage counts as success. Other forms require connectivity.

## Optional browser notifications

Generate one VAPID key pair in a private administrative terminal from the server directory using `node -e "console.log(require('web-push').generateVAPIDKeys())"`. Keep the output out of logs and source control. Store the values as PUSH_PUBLIC_KEY and PUSH_PRIVATE_KEY in the deployment secret manager. Set PUSH_SUBJECT to a monitored contact such as `mailto:ops@example.org`. Use the same pair on every instance and restart the API.

Serve the production client over HTTPS. Open Notifications in a supported browser and enable browser alerts. Verify a generic alert with a staging account and check that clicking opens the inbox. No customer or payroll details should appear on the lock screen. Without valid settings push stays disabled.

Offline read changes are held in the current tab for the current login only, up to 100 distinct records. Reconnect before closing the tab or signing out. Use Retry sync if the pending count remains visible.
