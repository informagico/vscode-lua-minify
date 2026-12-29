import { strict as assert } from 'assert'
import * as fs from 'fs'
import * as path from 'path'
import * as vscode from 'vscode'

const source = 'return   42 -- note\n'
const minified = 'return 42'
const commandPrefix = 'vscode-lua-minify.'

export async function run(): Promise<void> {
	let testFolder: string
	let config: vscode.WorkspaceConfiguration
	let passed = 0

	const workspace = vscode.workspace.workspaceFolders?.[0]
	assert.ok(workspace, 'Extension tests require a temporary workspace')
	const workspacePath = workspace.uri.fsPath

	async function test(name: string, runTest: () => Promise<void>): Promise<void> {
		testFolder = fs.mkdtempSync(path.join(workspacePath, 'command-'))
		config = vscode.workspace.getConfiguration('vscode-lua-minify')
		try {
			await config.update('flavour', 'luamin', vscode.ConfigurationTarget.Workspace)
			await config.update('excludeGlobs', [], vscode.ConfigurationTarget.Workspace)
			await config.update('outputDirectory', undefined, vscode.ConfigurationTarget.Workspace)
			await config.update('outputDirectory', undefined, vscode.ConfigurationTarget.Global)
			await runTest()
		} catch (error) {
			console.error(`Failed: ${name}`)
			throw error
		} finally {
			await config.update('outputDirectory', undefined, vscode.ConfigurationTarget.Global)
			await vscode.workspace.saveAll(false)
			await vscode.commands.executeCommand('workbench.action.closeAllEditors')
			await fs.promises.rm(testFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
			await fs.promises.rm(path.join(workspacePath, 'minified'), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
		}
		passed++
		console.log(`  PASS ${name}`)
	}

	function writeFile(relativePath: string, contents = source): string {
		const file = path.join(testFolder, relativePath)
		fs.mkdirSync(path.dirname(file), { recursive: true })
		fs.writeFileSync(file, contents)
		return file
	}

	function readFile(file: string): string {
		return fs.readFileSync(file, 'utf8')
	}

	async function openFile(file: string): Promise<vscode.TextEditor> {
		const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file))
		return vscode.window.showTextDocument(document)
	}

	function execute(command: string): Thenable<unknown> {
		return vscode.commands.executeCommand(commandPrefix + command)
	}

	console.log('Lua Minify commands')

	await test('minifies the current file', async () => {
		const file = writeFile('current.lua')
		await openFile(file)
		await execute('minifyLuaFile')
		assert.equal(readFile(file), minified)
	})

	await test('creates a minified copy of the current file', async () => {
		const file = writeFile('current.lua')
		await openFile(file)
		await execute('createMinifiedFile')
		assert.equal(readFile(file), source)
		assert.equal(readFile(path.join(testFolder, 'current.min.lua')), minified)
	})

	await test('minifies only the selected text', async () => {
		const file = writeFile('selection.lua', '-- first\nreturn   42 -- note\n-- last')
		const editor = await openFile(file)
		editor.selection = new vscode.Selection(1, 0, 1, editor.document.lineAt(1).text.length)

		await execute('minifyLuaSelection')

		assert.equal(editor.document.getText(), '-- first\nreturn 42\n-- last')
	})

	await test('leaves invalid Lua files intact', async () => {
		const invalid = 'local = 1'
		const file = writeFile('invalid.lua', invalid)
		await openFile(file)
		await execute('minifyLuaFile')
		assert.equal(readFile(file), invalid)
	})

	await test('minifies Lua files in the workspace while respecting excludeGlobs', async () => {
		const globs = ['skip.lua', 'vendor/**']
		await config.update('excludeGlobs', globs, vscode.ConfigurationTarget.Workspace)
		const included = [writeFile('main.lua'), writeFile('nested/other.lua'), writeFile('luau.luau')]
		const excluded = [
			writeFile('skip.lua'),
			writeFile('nested/skip.lua'),
			writeFile('vendor/library.lua'),
			writeFile('nested/already.min.lua'),
			writeFile('notes.txt')
		]

		await execute('minifyLuaWorkspace')

		for (const file of included) {
			assert.equal(readFile(file), minified, file)
		}
		for (const file of excluded) {
			assert.equal(readFile(file), source, file)
		}
		assert.deepEqual(vscode.workspace.getConfiguration('vscode-lua-minify').get('excludeGlobs'), globs)
	})

	await test('generates workspace copies without processing existing minified files', async () => {
		const file = writeFile('main.lua')
		const nested = writeFile('nested/other.lua')
		const existing = writeFile('nested/already.min.lua')
		const text = writeFile('notes.txt')

		await execute('createMinifiedFileWorkspace')
		await execute('createMinifiedFileWorkspace')

		for (const original of [file, nested, existing, text]) {
			assert.equal(readFile(original), source, original)
		}
		assert.equal(readFile(path.join(testFolder, 'main.min.lua')), minified)
		assert.equal(readFile(path.join(testFolder, 'nested/other.min.lua')), minified)
		for (const name of ['main.min.min.lua', 'nested/other.min.min.lua', 'nested/already.min.min.lua', 'notes.min.lua']) {
			assert.equal(fs.existsSync(path.join(testFolder, name)), false, name)
		}
	})

	await test('respects excludeGlobs when generating workspace copies', async () => {
		await config.update('excludeGlobs', ['skip.lua'], vscode.ConfigurationTarget.Workspace)
		writeFile('main.lua')
		writeFile('skip.lua')

		await execute('createMinifiedFileWorkspace')

		assert.equal(readFile(path.join(testFolder, 'main.min.lua')), minified)
		assert.equal(fs.existsSync(path.join(testFolder, 'skip.min.lua')), false)
	})

	await test('uses lua-format for Luau files when configured', async () => {
		await config.update('flavour', 'lua-format', vscode.ConfigurationTarget.Workspace)
		const file = writeFile('script.luau', 'local value = 1\nvalue += 2\nreturn value')

		await execute('minifyLuaWorkspace')

		assert.equal(readFile(file), 'local value=1;value+=2;return value')
	})

	await test('writes a minified copy to outputDirectory', async () => {
		await config.update('outputDirectory', 'minified', vscode.ConfigurationTarget.Workspace)
		const file = writeFile('current.lua')
		await openFile(file)

		await execute('createMinifiedFile')

		assert.equal(readFile(file), source)
		assert.equal(fs.existsSync(path.join(testFolder, 'current.min.lua')), false)
		assert.equal(readFile(path.join(workspacePath, 'minified', path.basename(testFolder), 'current.min.lua')), minified)
	})

	await test('preserves folder structure when generating workspace copies into outputDirectory', async () => {
		await config.update('outputDirectory', 'minified/', vscode.ConfigurationTarget.Workspace)
		const root = writeFile('main.lua')
		const nested = writeFile('nested/other.lua')
		const existing = writeFile('nested/already.min.lua')
		const testName = path.basename(testFolder)

		await execute('createMinifiedFileWorkspace')
		await execute('createMinifiedFileWorkspace')

		for (const original of [root, nested, existing]) {
			assert.equal(readFile(original), source, original)
		}
		assert.equal(readFile(path.join(workspacePath, 'minified', testName, 'main.min.lua')), minified)
		assert.equal(readFile(path.join(workspacePath, 'minified', testName, 'nested', 'other.min.lua')), minified)
		assert.equal(fs.existsSync(path.join(workspacePath, 'minified', testName, 'nested', 'already.min.min.lua')), false)
		assert.equal(fs.existsSync(path.join(workspacePath, 'minified', 'minified', 'main.min.lua')), false)
	})

	await test('supports an absolute outputDirectory inside the workspace', async () => {
		const absoluteOutput = path.join(testFolder, 'out', 'minified')
		await config.update('outputDirectory', absoluteOutput, vscode.ConfigurationTarget.Workspace)
		const file = writeFile('nested/current.lua')
		await openFile(file)

		await execute('createMinifiedFile')

		assert.equal(readFile(file), source)
		assert.equal(readFile(path.join(absoluteOutput, path.basename(testFolder), 'nested', 'current.min.lua')), minified)
	})

	await test('prevents workspace settings from generating files outside the workspace', async () => {
		const outside = fs.mkdtempSync(path.join(path.dirname(workspacePath), 'output-'))
		try {
			const file = writeFile('current.lua')
			await openFile(file)
			const externalFile = path.join(outside, path.basename(testFolder), 'current.min.lua')
			fs.mkdirSync(path.dirname(externalFile), { recursive: true })
			fs.writeFileSync(externalFile, 'protected')

			for (const directory of [outside, path.relative(workspacePath, outside)]) {
				await config.update('outputDirectory', directory, vscode.ConfigurationTarget.Workspace)
				await execute('createMinifiedFile')
				assert.equal(readFile(externalFile), 'protected')
			}
			assert.equal(readFile(file), source)
			assert.equal(fs.existsSync(path.join(testFolder, 'current.min.lua')), false)
		} finally {
			await fs.promises.rm(outside, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
		}
	})

	await test('allows an external outputDirectory from User Settings', async () => {
		const outside = fs.mkdtempSync(path.join(path.dirname(workspacePath), 'output-'))
		try {
			await config.update('outputDirectory', outside, vscode.ConfigurationTarget.Global)
			const file = writeFile('current.lua')
			await openFile(file)

			await execute('createMinifiedFile')

			assert.equal(readFile(path.join(outside, path.basename(testFolder), 'current.min.lua')), minified)
			assert.equal(readFile(file), source)
		} finally {
			await fs.promises.rm(outside, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
		}
	})

	await test('rejects duplicate output paths before generating workspace copies', async () => {
		const lua = writeFile('shared.lua')
		const luau = writeFile('shared.luau')
		const other = writeFile('other.lua')

		await execute('createMinifiedFileWorkspace')

		for (const original of [lua, luau, other]) {
			assert.equal(readFile(original), source, original)
		}
		assert.equal(fs.existsSync(path.join(testFolder, 'shared.min.lua')), false)
		assert.equal(fs.existsSync(path.join(testFolder, 'other.min.lua')), false)
	})

	await test('workspace commands leave linked source directories untouched', async () => {
		const outside = fs.mkdtempSync(path.join(path.dirname(workspacePath), 'linked-source-'))
		const linkedDirectory = path.join(testFolder, 'linked')
		try {
			const protectedFile = path.join(outside, 'external.lua')
			fs.writeFileSync(protectedFile, source)
			fs.symlinkSync(outside, linkedDirectory, process.platform === 'win32' ? 'junction' : 'dir')
			const normal = writeFile('main.lua')

			await execute('minifyLuaWorkspace')
			await execute('createMinifiedFileWorkspace')

			assert.equal(readFile(normal), minified)
			assert.equal(readFile(protectedFile), source)
			assert.equal(fs.existsSync(path.join(outside, 'external.min.lua')), false)
			assert.equal(readFile(path.join(testFolder, 'main.min.lua')), minified)
		} finally {
			await fs.promises.rm(linkedDirectory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
			await fs.promises.rm(outside, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
		}
	})

	console.log(`  ${passed} passing`)
}
