# Altare deployment

Push to `deploy/altare` to update [Italin Warehouse](https://italin-warehouse.go.altare.global).
The Netlify production workflow and `main` remain independent.

1. [GitHub Actions](https://github.com/AhmedAlian7/issue-note-creator/actions/workflows/altare.yml?query=branch%3Adeploy%2Faltare) runs lint, type checks, tests, a production build and mobile and desktop smoke tests against temporary PostgreSQL. The workflow runs only for the public repository on standard Linux runners.
2. A separate job writes the commit SHA, run ID and attempt to `revision` on `altare-verified`. Leave that branch to the workflow. Restrict write access to both branches to trusted deployers. Anyone who can promote code can run it in production.
3. Dallas checks the marker every two minutes, downloads the exact commit and builds in the inactive blue or green directory. The current app keeps serving while the build runs. The build environment omits database and signing credentials.
4. The candidate must pass authenticated database and Chromium checks on loopback. The controller then briefly restarts Next.js on the existing public port and checks readiness and the public login page. If either fails it starts the previous release. A green Actions run means promotion succeeded. Check `deployment.log` for `Live` and the expected SHA to confirm rollout.

## Operations

- Inspect `altr files cat italin-notes /deployment.log` and the Altare console for build errors. The last live release is in `private/altare-state.json`. Restarting resumes that release.
- After three failed staging attempts the controller waits for another marker. A failed switch is recorded to prevent repeated outages. Re-run the workflow on the current branch tip to retry, or revert the offending change on `deploy/altare` and push. Avoid force pushes.
- Neon remains shared. No production schema changes, seeding or new report timer run during deploys. Plan backward-compatible database changes separately before releasing code that needs them. Code rollback cannot reverse database changes.
- This installation uses the existing Dallas volume, `app-login` as the initial fallback, Node 24 and pnpm under `tools`, the Chromium cache and the private configuration files referenced in `deploy/altare-start.sh`. Never commit those private files.
- The controller itself runs outside the release directories. To update the controller deliberately, test with `node --test deploy/altare.test.mjs`, upload `deploy/altare.mjs` as `/altare.mjs` and `deploy/altare-start.sh` as `/start.sh` with LF endings, verify both and restart once. Ordinary app changes require no console action.

## Hourly report check

The controller calls the existing https://italiannotes.netlify.app/api/cron/reports endpoint at minute 07 UTC every hour. Netlify still handles the minute timer and email delivery. The app checks Cairo settings and claims periods in ReportLog. GitHub dispatch is manual only.

Store the Netlify CRON_SECRET in /private/report-token on the server volume, separate from the local app credential. The controller reads the file on each check. On restart, look for "Report timer authenticated" in deployment.log. This startup probe cannot send email. "Report check OK" confirms a full check. Errors retry twice at ten-second intervals. If the delivery site moves, update the pinned HTTPS endpoint and its test before installing the controller.
