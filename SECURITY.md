# Security policy

This is a portfolio project that demonstrates offline UPI payments over a simulated
Bluetooth mesh. It is not a real payment system and handles no real money or personal data.

## Reporting a vulnerability

Please report security problems privately through GitHub: **Security → Report a
vulnerability** on this repository. Do not open a public issue. You can expect a reply
within a week.

## How this repository is kept secure

- Every push to `main` builds the container images and scans them with Trivy; results
  appear under **Security → Code scanning**.
- Dependabot opens update pull requests weekly and raises alerts for vulnerable dependencies.
- Findings are triaged in [docs/security.md](docs/security.md#vulnerability-scanning-libraries-images-kubernetes),
  including the ones that are accepted and why.

## Supported versions

Only the latest commit on `main` is supported.
