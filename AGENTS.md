# Questera development rules

- Application is still in testing you can remove the previously added dead code without worrying about backward compatibility
- Prefer conventional framework patterns, strict TypeScript and a minimal modular monolith. Add packages, services and abstractions when there is a concrete requirement.
- Consult current official SDK documentation and verify stable dependency compatibility before installation. Commit the pnpm lockfile. Keep credentials out of source control and never invent provider credentials.
- Keep product vision, architecture, roadmap and setup documentation synchronized with implementation. Document precise configuration and significant decisions.
- Do not present placeholders as working functionality. Report unresolved blockers and unverified checks.
- During initial development, add automated tests only when explicitly requested. For each milestone, run lint, typecheck and build, manually verify functionality and relevant API/database behavior, and record how to reproduce the checks.
- Keep authorization, validation, session timing and transactional invariants on the backend. Protect private answers, clues, coordinates and media. Use database migrations.

## Local browser testing with Chrome MCP

- Reuse an existing signed-in Questera tab when it has the account needed for the test. Otherwise, open `http://localhost:3000/sign-in` and use `user1+clerk_test@example.com` or `user2+clerk_test@example.com` with Clerk's built-in test code `424242`. Use these test accounts only with the local app connected to the Clerk development instance.
- For tests that need both accounts, use a separate Chrome browser context for each account. Tabs in the same context share the sign-in session.
