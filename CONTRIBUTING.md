# Contributing to QenSAi Open Surface

Thank you for your interest in `qensai-open-surface`!

## Guiding Principles

1. **Zero Runtime Dependencies:** All utilities under `utils/` and `tools/` must run on Node.js >= 20 built-ins only.
2. **Pure & Deterministic:** Sanitization, metering, profiling, and matching helpers must remain pure functions with no hidden network or database side effects.
3. **Fail-Closed by Default:** Safety gates (such as `blender-script-precheck.js`, `json-shape-guard.js`, and tri-state claims in `sdk/claims.ts`) must never silently degrade into a pass.
4. **Open-Surface Boundary:** Never submit secrets, tenant identifiers, private URLs, or proprietary backend logic.

## Development Workflow

```bash
# Run the full schema + unit test suite
npm test

# Run the 1-command end-to-end showcase
npm run demo

# Run the polyglot header provenance linter
npm run lint:headers
```

## Pull Request Checklist

- [ ] Added or updated unit tests in `tests/open-surface.test.mjs`
- [ ] `npm test` and `npm run demo` pass cleanly on Node.js >= 20
- [ ] Any new JSON schema includes a matching sanitized example in `schemas/examples/`
- [ ] Zero secrets, internal URLs, or external runtime dependencies introduced
