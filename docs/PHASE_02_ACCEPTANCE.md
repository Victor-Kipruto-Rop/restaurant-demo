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
| Staging readiness | Application release `b4f9ff62a57f759ec5f907727517f47eff712943` deployed to all three isolated Workers. After persistent provider secret installation, all three passed the 35-check live HTTP suite, exact-release readiness, and primary smoke. |
| Credential cleanup | Previous temporary provider and deployment tokens revoked; synthetic authentication identities and sessions removed. Three new temporary individually scoped deployment tokens revoked after verification. Persistent domain-restricted provider keys are retained only as Worker secrets; local transfer copies removed. Privately chosen owner credentials are needed before enrollment. |
| Regression | 365 local HTTP assertions, template checks, simulated provider checks, migration/recovery, infrastructure, operations, static build and localhost HTTP smoke passed. |
| Browser evidence | Five actual, redacted staging screenshots are stored in the [README](../README.md#live-staging-screenshots); desktop navigation was additionally observed on live staging. Repeatable desktop/mobile automation is implemented, but the browser runtime was unavailable to execute the suite. |
| Protected-page headers | Final audit identified missing frame, cache and referrer protections on recovery and platform administration HTML. Fixed in the deployed header release; ten local protected-route checks and nine live header checks passed. |

The deployed release adds fail-closed email recipient restrictions, stricter versioned MFA key configuration readiness, a fail-closed operator recovery UI, and desktop/mobile browser automation. The dedicated free-tier sending subdomain is verified; three separate sending-only domain-restricted provider keys are configured. Email capability is live on all three Workers. Both restaurants reject unapproved recipients without issuing a challenge. The provider confirmed actual delivery of the redesigned Harvest registration code and Ember password-reset code to the approved test recipient. No new account was created or password changed during these delivery-only checks. The control-plane sender is configured but real sign-in with the new persistent provider credential awaits private owner enrollment. See the [manual acceptance runbook](PHASE_02_MANUAL_VERIFICATION.md).

## Mandatory acceptance still open

- Actual platform-control sign-in with the new persistent email credential, and real owner/independent recipient enrollment.
- Actual Google OAuth sign-in; the provider administration console was unavailable during setup.
- Actual SMS verification with authorized free-tier credentials.
- Independent staff invitation acceptance with real delivery; two-operator assisted recovery including the required waiting period.
- Real-device passkey, owner-custodied MFA key rotation/recovery, repeatable automated desktop and mobile browser verification.
- Native automated CI/CD verification from Phase 01. The existing staging recovery policy remains D1 Time Travel; independently encrypted exports are deferred under the owner-approved staging policy.

The owner has directed that mandatory gates remain mandatory. Simulations and cryptographic test authenticators are not substitutes for real device or provider acceptance. No paid services, production deployments or live payment actions were authorized or performed.
