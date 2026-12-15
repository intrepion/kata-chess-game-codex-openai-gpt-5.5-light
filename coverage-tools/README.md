# Authored game coverage

Run from the repository root with Node.js 24:

```sh
npm ci --ignore-scripts
npm ci --prefix coverage-tools --ignore-scripts
npm run --prefix coverage-tools report
```

The report covers both authored runtime modules, `chess-rules.ts` and `game.ts`. Unexecuted authored code remains in the denominator. Generated JavaScript, vendored chess.js, and test tooling are excluded. The report does not enforce a percentage threshold.

The report runs the shipped rules tests against the browser's vendored engine and exercises the full UI script using DOM, storage, audio, and clipboard fixtures. This supplements the repository's normal checks and is not a real browser or screen-reader test.
