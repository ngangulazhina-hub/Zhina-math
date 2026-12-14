# Contributing

1. Fork the repository and create a focused branch.
2. Install dependencies with `npm ci`.
3. Make the smallest change that addresses the issue.
4. Run `npm run typecheck`, `npm run lint`, and `npm test`.
5. Include a regression test for mathematical behavior changes.
6. Open a pull request describing the change and the verification performed.

For calculation changes, preserve exact results where possible and clearly distinguish approximate numerical results from exact symbolic results.
