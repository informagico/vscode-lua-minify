const luamin = require('luamin')
const luaformat = require('./luamin.js')

interface MinifyOptions {
	flavour?: string
	renameVariables?: boolean
	renameGlobals?: boolean
	solveMath?: boolean
}

export function minifyCode(code: string, options: MinifyOptions = {}): string {
	if (options.flavour !== 'lua-format') {
		return luamin.minify(code)
	}

	const result = luaformat.Minify(code, {
		RenameVariables: options.renameVariables ?? false,
		RenameGlobals: options.renameGlobals ?? false,
		SolveMath: options.solveMath ?? false
	})
	return result.replace("--discord.gg/boronide, code generated using luamin.js™\n\n\n\n", "")
}
