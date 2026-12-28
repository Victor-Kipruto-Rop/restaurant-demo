# Restaurant platform implementation instructions

Before changing this repository, read docs/IMPLEMENTATION_PLAN.md and docs/PHASE_STATUS.md. Follow the current roadmap revision and phase gate protocol.

- Work only on the active first non-PASSED phase unless the owner explicitly authorized an implementation-only roadmap revision. Keep all prior acceptance gates mandatory. Reuse verified existing code, but do not presume it meets a phase's full acceptance gate.
- Integrate UI, API, database, security, tests and documentation end to end. Keep prior regression tests passing; record actual evidence. Never represent simulations, previews, incomplete UI, or unverified provider integrations as live.
- Update the phase tracker with precise blockers, commits, test outcomes and acceptance evidence. Mark PASSED only after every gate and required approval; do not advance while blocked.
- Preserve staging/production isolation. Never commit secrets or personal data. Obtain explicit approval for production deployments/migrations, real merchant charges/refunds, customer messages, paid services or destructive changes.
- Material scope/order changes require user-approved roadmap revision.
