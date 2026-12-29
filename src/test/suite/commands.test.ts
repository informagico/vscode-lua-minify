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
			await runTest()
		} catch (error) {
			console.error(`Failed: ${name}`)
			throw error
		} finally {
			await vscode.workspace.saveAll(false)
			await vscode.commands.executeCommand('workbench.action.closeAllEditors')
			await fs.promises.rm(testFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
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

	console.log(`  ${passed} passing`)
}
