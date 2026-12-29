import { strict as assert } from 'assert'
import * as fs from 'fs'
import * as path from 'path'
import * as vscode from 'vscode'

const source = 'return   42 -- note\n'
const minified = 'return 42'
const commandPrefix = 'vscode-lua-minify.'

describe('Lua Minify commands', () => {
	let testFolder: string
	let config: vscode.WorkspaceConfiguration

	beforeEach(async () => {
		const workspace = vscode.workspace.workspaceFolders?.[0]
		assert.ok(workspace, 'Extension tests require a temporary workspace')
		testFolder = fs.mkdtempSync(path.join(workspace.uri.fsPath, 'command-'))
		config = vscode.workspace.getConfiguration('vscode-lua-minify')
		await config.update('flavour', 'luamin', vscode.ConfigurationTarget.Workspace)
		await config.update('excludeGlobs', [], vscode.ConfigurationTarget.Workspace)
		await config.update('outputDirectory', undefined, vscode.ConfigurationTarget.Workspace)
	})

	afterEach(async () => {
		await vscode.workspace.saveAll(false)
		await vscode.commands.executeCommand('workbench.action.closeAllEditors')
		await fs.promises.rm(testFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
		if (workspaceRoot) {
			await fs.promises.rm(path.join(workspaceRoot, 'minified'), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
		}
	})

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

	it('minifies the current file', async () => {
		const file = writeFile('current.lua')
		await openFile(file)
		await execute('minifyLuaFile')
		assert.equal(readFile(file), minified)
	})

	it('creates a minified copy of the current file', async () => {
		const file = writeFile('current.lua')
		await openFile(file)
		await execute('createMinifiedFile')
		assert.equal(readFile(file), source)
		assert.equal(readFile(path.join(testFolder, 'current.min.lua')), minified)
	})

	it('minifies only the selected text', async () => {
		const file = writeFile('selection.lua', '-- first\nreturn   42 -- note\n-- last')
		const editor = await openFile(file)
		editor.selection = new vscode.Selection(1, 0, 1, editor.document.lineAt(1).text.length)

		await execute('minifyLuaSelection')

		assert.equal(editor.document.getText(), '-- first\nreturn 42\n-- last')
	})

	it('leaves invalid Lua files intact', async () => {
		const invalid = 'local = 1'
		const file = writeFile('invalid.lua', invalid)
		await openFile(file)
		await execute('minifyLuaFile')
		assert.equal(readFile(file), invalid)
	})

	it('minifies Lua files in the workspace while respecting excludeGlobs', async () => {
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

	it('generates workspace copies without processing existing minified files', async () => {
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

	it('respects excludeGlobs when generating workspace copies', async () => {
		await config.update('excludeGlobs', ['skip.lua'], vscode.ConfigurationTarget.Workspace)
		writeFile('main.lua')
		writeFile('skip.lua')

		await execute('createMinifiedFileWorkspace')

		assert.equal(readFile(path.join(testFolder, 'main.min.lua')), minified)
		assert.equal(fs.existsSync(path.join(testFolder, 'skip.min.lua')), false)
	})

	it('uses lua-format for Luau files when configured', async () => {
		await config.update('flavour', 'lua-format', vscode.ConfigurationTarget.Workspace)
		const file = writeFile('script.luau', 'local value = 1\nvalue += 2\nreturn value')

		await execute('minifyLuaWorkspace')

		assert.equal(readFile(file), 'local value=1;value+=2;return value')
	})

	it('writes a minified copy to outputDirectory', async () => {
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
		assert.ok(workspaceRoot)
		await config.update('outputDirectory', 'minified', vscode.ConfigurationTarget.Workspace)
		const file = writeFile('current.lua')
		await openFile(file)

		await execute('createMinifiedFile')

		assert.equal(readFile(file), source)
		assert.equal(fs.existsSync(path.join(testFolder, 'current.min.lua')), false)
		assert.equal(
			readFile(path.join(workspaceRoot, 'minified', path.basename(testFolder), 'current.min.lua')),
			minified
		)
	})

	it('preserves folder structure when generating workspace copies into outputDirectory', async () => {
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
		assert.ok(workspaceRoot)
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
		assert.equal(readFile(path.join(workspaceRoot, 'minified', testName, 'main.min.lua')), minified)
		assert.equal(readFile(path.join(workspaceRoot, 'minified', testName, 'nested', 'other.min.lua')), minified)
		assert.equal(fs.existsSync(path.join(workspaceRoot, 'minified', testName, 'nested', 'already.min.min.lua')), false)
		assert.equal(fs.existsSync(path.join(workspaceRoot, 'minified', 'minified', 'main.min.lua')), false)
	})

	it('supports an absolute outputDirectory', async () => {
		const absoluteOutput = path.join(testFolder, 'out', 'minified')
		await config.update('outputDirectory', absoluteOutput, vscode.ConfigurationTarget.Workspace)
		const file = writeFile('nested/current.lua')
		await openFile(file)

		await execute('createMinifiedFile')

		assert.equal(readFile(file), source)
		assert.equal(readFile(path.join(absoluteOutput, path.basename(testFolder), 'nested', 'current.min.lua')), minified)
	})
})
