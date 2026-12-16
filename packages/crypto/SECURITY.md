# Security Policy

## Supported Versions

Currently, `zk-veil` is in an experimental phase (v0.1.x) and has **not** undergone a formal, independent cryptographic audit.

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |
| < 0.1.0 | :x:                |

## Reporting a Vulnerability

Security is our absolute priority. If you discover a vulnerability in `zk-veil` or `zk-veil-wasm`, please do **not** open a public issue.

Instead, please send a responsible disclosure report directly to the maintainers (Email placeholder / Contact to be provided).

We will try to acknowledge your report within 48 hours and work with you to fix the vulnerability before it is publicly disclosed.

## Audit Status

This library relies on standard, audited implementations (`dalek`, `RustCrypto`, `ml-kem`). However, the `zk-veil` orchestration layer itself is awaiting funding for a formal independent audit. Use in production systems at your own risk.
