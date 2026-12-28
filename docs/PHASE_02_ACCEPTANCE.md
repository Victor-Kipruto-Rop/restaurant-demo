# Phase 02 acceptance checkpoint

Last reviewed: 28 December 2026. Roadmap revision 1.4 remains in force. This is a redacted release and verification summary, not a substitute for the mandatory phase gates.

## Current decision

**Phase 02: BLOCKED (implementation and verification in progress). Phase 01: BLOCKED. Phase 03: NOT STARTED.** No production release is authorized.

## Verified implementation and staging evidence

| Acceptance area | Observed result |
| --- | --- |
| Tenant partitioning and memberships | Implemented; separate restaurant partitions, distinct credentials, enforced role/branch boundaries, overlapping business keys tested. |
| Platform administration | Implemented and observed in authenticated staging; both restaurant readiness checks were ready through restricted public health interfaces. |
| Authentication | Email registration, contact verification, authenticator MFA, recovery codes, password reset, session revocation and replay rejection verified using explicitly authorized staging test fixtures. Independent owner sign-ins verified. |
| Passkeys | Eleven live protocol checks using a synthetic cryptographic authenticator; physical-device acceptance remains open. |
| Staff invitations, assisted recovery and key rotation | Implemented and exercised using isolated local fixtures; actual independent delivery, two-operator live cooling period and owner-controlled MFA-key custody remain open. |
| Staging readiness | All three isolated application deployments passed the 35-check live HTTP suite and primary smoke; the protected-header release was confirmed live before this checkpoint. |
| Credential cleanup | Temporary provider and deployment tokens revoked; synthetic authentication identities and sessions removed. Bootstrap credentials rotated; privately chosen owner credentials are needed before enrollment. |
| Regression | 365 local HTTP assertions, template checks, simulated provider checks, migration/recovery, infrastructure, operations, static build and localhost HTTP smoke passed. |
| Browser evidence | Five actual, redacted staging screenshots are stored in the [README](../README.md#live-staging-screenshots); desktop navigation was additionally observed on live staging. Repeatable desktop/mobile automation is implemented, but the browser runtime was unavailable to execute the suite. |
| Protected-page headers | Final audit identified missing frame, cache and referrer protections on recovery and platform administration HTML. Fixed in the deployed header release; ten local protected-route checks and nine live header checks passed. |

The next staged release adds fail-closed email recipient restrictions, stricter versioned MFA key configuration readiness, a fail-closed operator recovery UI, and desktop/mobile browser automation. A dedicated free-tier sending subdomain has been verified. Deployment and live email delivery are still pending at this checkpoint. See the [manual acceptance runbook](PHASE_02_MANUAL_VERIFICATION.md).

## Mandatory acceptance still open

- Install individually domain-restricted persistent email credentials in the updated staging release; verify actual delivery of redesigned email templates.
- Actual Google OAuth sign-in; the provider administration console was unavailable during setup.
- Actual SMS verification with authorized free-tier credentials.
- Independent staff invitation acceptance with real delivery; two-operator assisted recovery including the required waiting period.
- Real-device passkey, owner-custodied MFA key rotation/recovery, repeatable automated desktop and mobile browser verification.
- Native automated CI/CD verification from Phase 01. The existing staging recovery policy remains D1 Time Travel; independently encrypted exports are deferred under the owner-approved staging policy.

The owner has directed that mandatory gates remain mandatory. Simulations and cryptographic test authenticators are not substitutes for real device or provider acceptance. No paid services, production deployments or live payment actions were authorized or performed.
