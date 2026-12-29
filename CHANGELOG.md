# Change Log

## [Unreleased]

- Feature: add `vscode-lua-minify.outputDirectory` to write generated `.min.lua` files to a separate folder (#17).
- Security: constrain workspace-configured output directories, reject linked source and destination paths, and detect conflicting destinations before generating workspace copies.
- Security: migrate stable and pre-release publishing to OIDC Trusted Publishing with branch-restricted environments and separate packaging jobs.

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
