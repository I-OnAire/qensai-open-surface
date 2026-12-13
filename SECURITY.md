# Security Policy

## Scope

This security policy applies to the open-surface artifacts distributed in `qensai-open-surface` (JSON schemas, TypeScript client contracts, standalone utilities, and CLI tooling).

Core proprietary QenSAi backend services and hosted infrastructure are maintained in separate private repositories and are not part of this open-source distribution.

## Reporting a Vulnerability

If you discover a security issue in any utility, parser, or schema in this repository (for example, a regex ReDoS issue in `pii-scrubber.js`, an SSRF bypass in `json-shape-guard.js`, or a SQL comment escaping flaw in `trace-context.js`):

1. **Do not open a public GitHub issue** with exploit details.
2. Report it privately using GitHub Security Advisories (*Security → Advisories → Report a vulnerability*) or contact `security@qensai.dev`.
3. Include a minimal reproduction case and expected vs. actual behavior.

We aim to acknowledge reports within **72 hours** and publish fixes with regression tests in `tests/open-surface.test.mjs`.
