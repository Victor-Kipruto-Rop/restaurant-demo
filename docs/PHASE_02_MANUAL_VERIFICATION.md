# Phase 02 — Owner and independent participant acceptance

Complete these checks only on the isolated staging deployment. No paid services, real customer records, production changes, or credential sharing are required or authorized by this runbook. Keep provider credentials, passkeys, authenticator seeds, recovery codes, and owner passwords in approved private custody; never paste them into this document, commits, screenshots, logs, or shared messages.

## 1. Persistent email delivery, independent invitation

- Verify a dedicated owner-approved sending subdomain in the Resend free plan. Add only the exact required DNS records supplied for that subdomain; do not modify existing website, mail, or product DNS records. Confirm the provider shows the new sender as verified. Use a sending-only key restricted to the verified subdomain, separately scoped for each staging deployment where supported. Store it as a Worker secret (`RESEND_API_KEY`); configure the corresponding verified `AUTH_EMAIL_FROM` and private `AUTH_EMAIL_TEST_RECIPIENTS` with only the approved consenting recipients. Remove an obsolete single-recipient setting when using the multi-recipient setting; never use both. Staging fails closed without a valid allowlist. Leave unrelated sender keys untouched.
- Enroll the owner with their privately chosen bootstrap password, verified contact and their own authenticator. Save recovery codes privately. Create a manager invitation for a distinct consenting person with their actual verified contact; share the private invitation link directly with that person, never in public logs. They set their own password, receive their actual OTP, enable MFA and reach the assigned workspace. Confirm the link cannot be replayed and a different contact is denied. The manager may invite a separate waiter to demonstrate branch-restricted access. Record only role, test outcome and time; not the invite URL, contact, OTP or other credentials.
- Capture evidence of provider delivery and rendering of the redesigned verification email, including the selectable code and copy cue, with the code and recipient redacted. A free `resend.dev` testing sender delivering only to the account holder does **not** meet independent-delivery acceptance.

## 2. Google OAuth and live SMS

- Create a dedicated staging OAuth web client in the owner-authorized Google Auth Platform project, with the app in Testing and only authorized test participants. Register the exact restaurant staging origin and its exact callback `<restaurant-staging-origin>/api/auth/google/callback`; use independent clients/credentials for the two restaurant tenants. Keep the platform administration plane Google-disabled by design. Store `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` securely and enable the provider after configuration. Verify first-time customer Google registration and mandatory MFA, returning Google login, verified-account linking and unlinked/mismatched-account rejection. Do not save OAuth authorization codes or tokens in evidence.
- The current SMS adapter targets Africa's Talking. Use only an owner-authorized live account with confirmed zero-cost available allowance; the sandbox simulator is not live handset delivery. Configure `AT_API_KEY`, `AT_USERNAME`, optional `AT_SENDER`, and `AT_SANDBOX=false` for isolated staging. Enable SMS after authorization, test a consenting Kenyan handset's registration OTP, expiry, replay rejection, and MFA; disable again if the free allowance is depleted. No alternate provider or charge without approval.

## 3. Real device and owner-custodied MFA rotation

- Use a real physical device with a platform authenticator or supported security key. In Account security, provide fresh TOTP and enroll a passkey on the actual staging HTTPS origin. Log out, sign in using the passkey, prove the second factor is still required, and confirm account access. Remove that credential with fresh TOTP, sign out and prove it can no longer authenticate. A virtual browser authenticator or synthetic P-256 signature is protocol evidence only.
- Before setting or changing MFA encryption, retain both the independently generated current and previous 32-byte hex keys in an owner-controlled encrypted vault outside the Worker. Use separate key material and IDs for each tenant. Use a verified recovery bookmark and approved isolated restore procedure; do not change `SESSION_SECRET`, which is also used for legacy MFA and session/recovery-code security.
- Install `AUTH_KEY_ID` and `AUTH_KEY_CURRENT` together. During rotation, retain the old pair as `AUTH_PREVIOUS_KEY_ID` and `AUTH_PREVIOUS_KEY`; install a new independent key and unique ID as current. Use an approved single-Worker scoped deployment/secret-update method. Confirm new readiness succeeds and test actual TOTP and passkey-plus-MFA sign-in. A partial, duplicate-key or invalid configuration should report unavailable readiness; do not attempt a live outage to prove this.
- Use read-only D1 counts to identify any legacy/previous-key MFA identities without retrieving ciphertext. Do not retire a previous key until all enrolled accounts and pending enrollments are migrated or explicitly recovered, and owner-controlled backup recovery has been demonstrated. Successful TOTP sign-in or step-up migrates the stored ciphertext. The owner must retain historical key material as required by the recovery policy.

```sql
SELECT CASE
  WHEN mfa_cipher IS NULL THEN 'not_enrolled'
  WHEN substr(mfa_cipher, 1, 3) <> 'v2:' THEN 'legacy'
  WHEN instr(substr(mfa_cipher, 4), ':') = 0 THEN 'invalid_version'
  ELSE substr(mfa_cipher, 4, instr(substr(mfa_cipher, 4), ':') - 1)
END AS key_version, count(*) AS identities
FROM auth_identities GROUP BY key_version;

SELECT stage, count(*) AS pending_count
FROM auth_challenges
WHERE expires_at > CAST(strftime('%s','now') AS INTEGER)*1000
GROUP BY stage;
```

## 4. Independent operator-assisted recovery

- Use a separate consenting staging member, an independently enrolled manager and the enrolled owner. Neither operator may be the member, and the two approvers must be different people. The member verifies their contact to create a recovery reference, then completes an out-of-band identity review with each operator. Each operator uses their own fresh TOTP to approve. The same operator trying twice must be denied. Before waiting 24 hours, confirm recovery cannot complete; do not alter the system clock, D1 timestamps, or request status.
- After the actual server-enforced wait, the member completes a second OTP, selects a fresh password and enrolls new MFA. Verify old sessions, passkeys, linked Google identity and recovery codes cannot authenticate; verify the new security setup works. Record the redacted timestamps of the approvals and completion and the outcome of the early attempt. Do not disclose member credentials, contact details or the recovery reference.

## 5. Automated browser and native CI/CD acceptance

Install the pinned Playwright browser test dependency and its vendor browser binary in a permitted environment. Test without contacting live providers from synthetic fixtures:

```sh
npm install --no-save --package-lock=false playwright@1.62.0
npx playwright install chromium
npm run build:platform
node tests/local-http.mjs --browser
RELEASE_SHA='<exact-application-commit>' node tests/browser-phase02.mjs --all-staging
```

The new Phase 02 browser suite checks the two restaurant authentication UIs and platform-only sign-in at both 1440px desktop and 390px touch/mobile widths, provider configuration, invitation entry, recovery authorization and horizontal layout overflow. It blocks cross-origin and unauthorized mutating requests. The existing local browser suite checks actual UI registration, simulated delivery, MFA, recovery-code display and session sign-out. Local or desktop-only results do not satisfy the complete live mobile and CI gates.

Native Cloudflare Builds must actually run the verification and deployment commands for the exact feature-branch commit using a verified least-privilege staging credential. Do not use an existing account-wide production-capable token. Verify build logs, all passing steps and deployed release identity. If the provider does not offer a compatible individually scoped user credential, stop and request an owner-approved change to the CI execution method; do not silently change the roadmap or pay to remove the blocker.

## Closeout

Record PASS/BLOCKED for each gate only with observed evidence. Keep both Phase 01 and Phase 02 blocked until all mandatory acceptance tests pass; do not start Phase 03. Revoke temporary provider and deployment credentials, remove authorized synthetic fixtures only after explicit cleanup approval, and keep permanent owner/provider secrets private. No paid services or production actions.
