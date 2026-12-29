# Lua Minify

[![Visual Studio Marketplace Version (short)](https://vsmarketplacebadges.dev/version-short/informagico.vscode-lua-minify.svg)](https://marketplace.visualstudio.com/items?itemName=informagico.vscode-lua-minify)
[![Visual Studio Marketplace Installs (short)](https://vsmarketplacebadges.dev/installs-short/informagico.vscode-lua-minify.svg)](https://marketplace.visualstudio.com/items?itemName=informagico.vscode-lua-minify)
[![Visual Studio Marketplace Rating (star)](https://vsmarketplacebadges.dev/rating-star/informagico.vscode-lua-minify.svg)](https://marketplace.visualstudio.com/items?itemName=informagico.vscode-lua-minify)

Minify Lua source code directly in Visual Studio Code. Process an entire file, a selection, or a workspace, and generate separate `.min.lua` files when you want to keep your source code intact.

Lua Minify provides two minification engines, `luamin` and `lua-format`, with support for Luau constructs and configurable variable renaming through `lua-format`.

## Installation

Requires Visual Studio Code 1.94.0 or later.

Install [Lua Minify](https://marketplace.visualstudio.com/items?itemName=informagico.vscode-lua-minify) from the Visual Studio Marketplace, or search for **Lua Minify** by **informagico** in the Extensions view of VS Code.

You can also install it from the command line.

```sh
code --install-extension informagico.vscode-lua-minify
```

## Usage

Open a Lua or Luau file, launch the Command Palette (`Ctrl+Shift+P` on Windows and Linux, `Cmd+Shift+P` on macOS), and search for `Lua Minify`.

![Lua Minify processing a source file in VS Code](https://github.com/informagico/vscode-lua-minify/blob/master/images/vscode-lua-minify.gif?raw=true)

### Commands

| Command | Description |
| --- | --- |
| `Lua Minify: Minify (current file)` | Minify the active file in place. |
| `Lua Minify: Minify (workspace)` | Minify Lua and Luau files across the workspace in place. |
| `Lua Minify: Minify selection` | Replace the selected editor text with its minified equivalent. |
| `Lua Minify: Generate .min file (current file)` | Create a minified copy of the active file in the configured output directory. |
| `Lua Minify: Generate .min file (workspace)` | Create minified copies of Lua and Luau files across the workspace. |

Workspace commands search recursively for `.lua` and `.luau` files and automatically skip existing `.min.lua` files. Additional exclusions can be configured through `vscode-lua-minify.excludeGlobs`.

File and workspace commands read the saved contents of files from disk. Save your changes before running them. By default, the generator creates or updates the corresponding `.min.lua` file alongside each source file, for example `main.lua` becomes `main.min.lua`.

### Minification example

Original Lua code

```lua
local greeting = "hello" -- A comment
return greeting
```

Minified with the default `luamin` engine

```lua
local a="hello"return a
```

## Configuration

Open the VS Code Settings editor and search for `Lua Minify`, or edit the user or workspace `settings.json` file directly.

| Setting | Default | Description |
| --- | --- | --- |
| `vscode-lua-minify.flavour` | `"luamin"` | Choose `luamin` or `lua-format` as the minification engine. |
| `vscode-lua-minify.renameVariables` | `false` | Rename local variables when using `lua-format`. |
| `vscode-lua-minify.renameGlobals` | `false` | Rename global variables when using `lua-format` with `renameVariables` enabled. |
| `vscode-lua-minify.solveMath` | `false` | Simplify constant arithmetic expressions when using `lua-format`. |
| `vscode-lua-minify.excludeGlobs` | `[]` | Glob patterns for files and directories to skip when running workspace commands. |
| `vscode-lua-minify.outputDirectory` | `""` | Directory for generated `.min.lua` copies. An empty value writes next to each source file. |

### Minification engines

- **`luamin`** is the default engine for Lua. It removes comments and unnecessary whitespace and automatically shortens local variable names.
- **`lua-format`** supports Luau syntax such as compound assignment. It also offers configurable local and global variable renaming and arithmetic simplification.

The renaming and arithmetic settings apply to `lua-format`. Enable the engine with the following configuration to preserve variable names while minifying Lua or Luau code.

```json
{
  "vscode-lua-minify.flavour": "lua-format",
  "vscode-lua-minify.renameVariables": false,
  "vscode-lua-minify.renameGlobals": false,
  "vscode-lua-minify.solveMath": false
}
```

For example, `lua-format` can minify this Luau code

```lua
local value = 1
value += 2
return value
```

to the following output.

```lua
local value=1;value+=2;return value
```

With `solveMath` enabled, a constant expression such as `return 2 + 3 * 4` becomes `return 14`.

### Excluding files from workspace minification

Use `excludeGlobs` to preserve specific files or directories when minifying a workspace or generating minified copies.

```json
{
  "vscode-lua-minify.excludeGlobs": [
    "config.lua",
    "vendor/**",
    "tests/**"
  ]
}
```

This example skips files named `config.lua` and Lua or Luau files under `vendor` or `tests` directories throughout the workspace.

### Choosing an output directory

Set `outputDirectory` to keep generated copies in a separate directory.

```json
{
  "vscode-lua-minify.outputDirectory": "minified/"
}
```

Relative paths are resolved from the workspace folder containing the source file, or from the source file's directory when it is outside a workspace. The source folder structure is preserved below the output directory. For example, `src/main.lua` produces `minified/src/main.min.lua`.

Workspace settings can select directories inside the source workspace. Use your personal User Settings for an absolute or parent-relative path outside that workspace.

Lua Minify requires a trusted workspace for file operations. It rejects linked source files and linked paths within the output directory to avoid writing through filesystem links. Workspace generation stops before writing if two source files would produce the same destination.

## Development and testing

Use Node.js 22.12 or newer for development. After cloning the repository, install the dependencies and run the complete test suite.

```sh
npm ci
npm test
```

The suite includes unit tests for both minification engines and integration tests that exercise the VS Code commands in a temporary workspace. The first integration test run downloads VS Code 1.94.2 into `.vscode-test`.

To run tests on a headless Linux machine, use `xvfb-run -a npm test`. GitHub Actions also runs the test suite on pull requests.

For interactive development, run `npm run compile` and use the **Run Extension** launch configuration in VS Code.

## Contributing

Contributions and bug reports are welcome. Open an [issue](https://github.com/informagico/vscode-lua-minify/issues) or submit a [pull request](https://github.com/informagico/vscode-lua-minify/pulls) with your changes.

See the [changelog](https://github.com/informagico/vscode-lua-minify/blob/master/CHANGELOG.md) for release history.

## Credits and license

A huge thanks to [Mathias Bynens](https://github.com/mathiasbynens) for building [luamin](https://github.com/mathiasbynens/luamin), and to [Herrtt](https://github.com/Herrtt) for building [lua-format](https://github.com/Herrtt/luamin.js), the two minification engines used by this extension.

Lua Minify is released under the [MIT license](https://github.com/informagico/vscode-lua-minify/blob/master/LICENSE).
