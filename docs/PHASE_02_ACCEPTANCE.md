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
| Staging readiness | All three isolated application deployments passed the 31-check live HTTP suite and primary smoke after the final bootstrap password rotation. |
| Credential cleanup | Temporary provider and deployment tokens revoked; synthetic authentication identities and sessions removed. Bootstrap credentials rotated; privately chosen owner credentials are needed before enrollment. |
| Regression | 337 local HTTP assertions, template checks, simulated provider checks, migration/recovery, infrastructure, operations, static build and localhost HTTP smoke passed. |
| Browser evidence | Five actual, redacted staging screenshots are stored in the [README](../README.md#live-staging-screenshots); repeatable mobile browser automation is not yet verified. |
| Protected-page headers | Final audit identified missing frame, cache and referrer protections on recovery and platform administration HTML. Fixed in commit `fcf9aeac213c0ac4a11bac32b2eeed6eb0663c42` with ten local protected-route checks; live deployment awaits scoped authorization. |

## Mandatory acceptance still open

- Persistent verified email sender and provider credential, and live delivery of the redesigned email templates.
- Actual Google OAuth sign-in; the provider administration console was unavailable during setup.
- Actual SMS verification with authorized free-tier credentials.
- Independent staff invitation acceptance with real delivery; two-operator assisted recovery including the required waiting period.
- Real-device passkey, owner-custodied MFA key rotation/recovery, repeatable automated desktop and mobile browser verification.
- Native automated CI/CD verification from Phase 01. The existing staging recovery policy remains D1 Time Travel; independently encrypted exports are deferred under the owner-approved staging policy.
- Deploy and verify the protected-page header fix when authorized.

The owner has directed that mandatory gates remain mandatory. Simulations and cryptographic test authenticators are not substitutes for real device or provider acceptance. No paid services, production deployments or live payment actions were authorized or performed.
