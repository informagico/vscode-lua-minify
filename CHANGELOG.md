# Change Log

## [1.8.1] - 2026-12-29

- Migrated unit tests to the built-in Node.js test runner, removing Mocha and its vulnerable indirect `glob` and `minimatch` dependencies.
- Updated indirect development dependencies `diff` to 4.0.4 and `semver` to 5.7.3, resolving the remaining npm audit findings.

## [1.8.0] - 2026-12-29

- Added `vscode-lua-minify.outputDirectory` to generate `.min.lua` files in a configurable directory while preserving the source folder structure (#17, #44).
- Strengthened file security by constraining workspace-configured output paths, rejecting linked sources and destinations, detecting output collisions, and replacing files atomically.
- Updated development dependencies to address security advisories in cross-spawn, brace-expansion, serialize-javascript, minimatch, glob, and js-yaml (#39–#43).
- Upgraded Mocha to version 12 and kept the extension integration tests compatible with VS Code 1.94.2. Added tests for output directories and filesystem safety.
- Refreshed the README with new Marketplace badges, command documentation, configuration examples, and development instructions.
- Migrated stable and pre-release publishing to OIDC Trusted Publishing with branch-restricted environments, separate packaging and publishing jobs, and pinned GitHub Actions.

## [1.6.2] - 2026-12-29

- Fix: update picomatch and minimatch development dependencies.
- Fix: restrict workspace minification and generation to Lua and Luau source files while respecting exclusions.
- Fix: wait for selection minification to complete.
- Tests: add unit tests for both minification engines and Luau, VS Code command integration tests, and CI for pull requests.

## [1.6.1] - 2025-11-20

- Fix: update dependencies

## [1.6.0] - 2024-10-04

- Fix: follow VS SemVer conventions (release)

## [1.5.0] - 2024-10-04

- Fix: follow VS SemVer conventions (pre-release)

## [1.4.1] - 2024-10-04

- Fix: update CHANGELOG

## [1.4.0] - 2024-10-04

- Fix: upgrade all dependencies and code cleanup. Also aligned release and pre-release versions.

## [0.9.0]

- Feature: new setting has been added to support file exclusion on workspace minification (see README)

## [0.7.1] - 2022-11-19

- Feature: manually included npm package `lua-format` to fetch latest features.

## [0.7.0] - 2022-05-31

- Feature: added new flavour 'lua-format' to support `Luau` language formatting (settings needs to be adjusted, see README)

## [0.6.1] - 2020-04-21

- Updated dependencies

## [0.4.3] - 2019-11-27

- Fixed repository homepage url

## [0.4.2] - 2019-11-27

- Initial beta release
