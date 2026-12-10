# Static deployment handoff
The Studio supports a real source export, not simulated deployments. Source verification matches all three saved workspace files to pinned GitHub artifact digests. A build-output preparation CLI validates the export and materializes Vercel Build Output API v3 static files without executing tenant JavaScript or build scripts.
1. Save project and export source bundle from Studio.
2. Run node scripts/prepare-studio-deployment.mjs exported-project.json NEW_DIRECTORY.
3. Inspect the generated static output. The HTML must reference style.css and app.js for hosted behavior. Use a separate, dedicated Vercel project and account/team without SENDA production secrets or domains. Link the prepared directory to that project with the authenticated Vercel CLI; verify the project before deploying.
4. Run vercel deploy --prebuilt from the linked directory (preview only). Inspect with vercel inspect; verify hosted files and source digest against the export. Do not promote automatically.
This command prepares output, does not deploy. Tenant-scoped provider OAuth, durable provider receipts, abuse controls and automated rollback remain required for native one-click hosting. Never paste provider tokens into chat or store them in workspace files. Do not connect an untrusted project to SENDA's production account or secrets.
