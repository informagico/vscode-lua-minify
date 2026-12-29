import * as fs from 'fs'
import * as path from 'path'
import * as vscode from 'vscode'
import { minifyCode } from './minify'
import { getSafeSourcePath, MinifiedOutput, resolveMinifiedOutput, writeMinifiedOutput } from './output'

const jschardet = require('jschardet')

export function activate(context: vscode.ExtensionContext) {
	/**
	 * Minify the whole active document text
	 */
	let minifyLuaFile = vscode.commands.registerCommand('vscode-lua-minify.minifyLuaFile', () => {
		const activeFile = getActiveFileUri();

		if (activeFile === undefined) {
			vscode.window.showErrorMessage('Unable to get Lua code!')
			return
		}

		minifyFileAndSave(activeFile);
	})

	context.subscriptions.push(minifyLuaFile)

	/**
	 * Minify all files in current workspace
	 */
	let minifyLuaWorkspace = vscode.commands.registerCommand('vscode-lua-minify.minifyLuaWorkspace', async () => {
		const files = await getLuaFilesInWorkspace()

		if (files === undefined) {
			vscode.window.showErrorMessage('Unable to get Lua files!')
			return;
		}

		files.map((file) => {
			minifyFileAndSave(file)
		})
	})

	context.subscriptions.push(minifyLuaWorkspace)

	// /**
	//  * Minify the selected document text
	//  */
	let minifyLuaSelection = vscode.commands.registerCommand('vscode-lua-minify.minifyLuaSelection', () => {
		return minifySelectedTextAndSave()
	})

	context.subscriptions.push(minifyLuaSelection)

	/**
	 * Create a minified version (.min) of the active Lua code file
	 */
	let createMinifiedFile = vscode.commands.registerCommand('vscode-lua-minify.createMinifiedFile', () => {
		const activeFile = getActiveFileUri();

		if (activeFile === undefined) {
			vscode.window.showErrorMessage('Unable to get Lua code!')
			return
		}

		generateMinifiedFiles([activeFile])
	})

	context.subscriptions.push(createMinifiedFile)

	/**
	 * Create a minified version (.min) of the Lua code files in current workspace
	 */
	let createMinifiedFileWorkspace = vscode.commands.registerCommand('vscode-lua-minify.createMinifiedFileWorkspace', async () => {
		const files = await getLuaFilesInWorkspace()

		if (files === undefined) {
			vscode.window.showErrorMessage('Unable to get Lua files!')
			return;
		}

		generateMinifiedFiles(files)
	})

	context.subscriptions.push(createMinifiedFileWorkspace)
}

export function deactivate() { }

function minifyWithWorkspaceSettings(code: string): string {
	const config = vscode.workspace.getConfiguration('vscode-lua-minify')
	return minifyCode(code, {
		flavour: config.get('flavour', 'luamin'),
		renameVariables: config.get('renameVariables', false),
		renameGlobals: config.get('renameGlobals', false),
		solveMath: config.get('solveMath', false)
	})
}

function getGeneratedOutput(file: vscode.Uri): MinifiedOutput {
	const config = vscode.workspace.getConfiguration('vscode-lua-minify', file)
	const outputDirectory = config.get<string>('outputDirectory', '')
	const setting = config.inspect<string>('outputDirectory')
	const workspaceSetting = [
		setting?.workspaceValue,
		setting?.workspaceFolderValue,
		setting?.workspaceLanguageValue,
		setting?.workspaceFolderLanguageValue
	].some(value => value !== undefined)
	const workspaceFolders = (vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri.fsPath)
	return resolveMinifiedOutput(file.fsPath, outputDirectory, workspaceFolders, workspaceSetting)
}

/** Resolve the entire batch before writing to detect colliding output paths. */
function generateMinifiedFiles(files: vscode.Uri[]): void {
	try {
		const outputs = files.map(file => ({ file, output: getGeneratedOutput(file) }))
		const destinations = new Set<string>()
		for (const { output } of outputs) {
			const key = process.platform === 'win32' || process.platform === 'darwin'
				? output.filePath.toLowerCase()
				: output.filePath
			if (destinations.has(key)) {
				throw new Error(`Multiple source files resolve to the same minified output: ${output.filePath}`)
			}
			destinations.add(key)
		}
		for (const { file, output } of outputs) {
			minifyFileAndSave(file, output)
		}
	} catch (error) {
		vscode.window.showErrorMessage('' + error)
	}
}

/** Minify a saved source file in place or write its generated copy. */
function minifyFileAndSave(file: vscode.Uri | undefined, generatedOutput?: MinifiedOutput): void {
	if (file === undefined || (file.scheme !== 'file' && file.scheme !== 'vscode-remote')) {
		vscode.window.showErrorMessage('Unable to get the file.')
		return
	}

	try {
		const workspaceFolder = vscode.workspace.getWorkspaceFolder(file)?.uri.fsPath
		const sourceRoot = generatedOutput?.sourceRoot ?? workspaceFolder ?? path.dirname(file.fsPath)
		const source = getSafeSourcePath(file.fsPath, sourceRoot)
		const fileContent = fs.readFileSync(source)
		let encoding = undefined
		try {
			encoding = jschardet.detect(fileContent)
		}
		catch { }

		const luaCodeMin = minifyWithWorkspaceSettings(fileContent.toString(encoding ? encoding.encoding : 'utf8'))
		const output = generatedOutput ?? {
			filePath: file.fsPath,
			outputRoot: path.dirname(file.fsPath),
			sourceRoot
		}
		writeMinifiedOutput(output, luaCodeMin)
	} catch (error) {
		vscode.window.showErrorMessage('' + error)
	}
}

/**
 * Replace currently selected text with its minified version
 * @returns 
 */
function minifySelectedTextAndSave(): Thenable<boolean> | undefined {
	let selection = getSelectedText()

	if (selection === undefined ||
		selection.editor === undefined ||
		selection.range === undefined ||
		selection.text === undefined) {
		vscode.window.showErrorMessage('Unable to get Lua code!')
		return
	}

	let luaCodeMin = '';

	try {
		luaCodeMin = minifyWithWorkspaceSettings(selection.text)
	} catch (error) {
		vscode.window.showErrorMessage('' + error)
		return
	}

	return replaceSelectedText(selection.editor, selection.range, luaCodeMin)
}

/**
 * Returns the active document Uri
 *
 * @returns {(Uri | undefined)}
 */
function getActiveFileUri(): vscode.Uri | undefined {
	let editor: vscode.TextEditor | undefined = vscode.window.activeTextEditor

	if (!editor) {
		return undefined
	}

	return editor.document.uri
}

async function getLuaFilesInWorkspace(): Promise<vscode.Uri[] | undefined> {
	const config = vscode.workspace.getConfiguration('vscode-lua-minify')
	const excludeGlobs = [...config.get<string[]>('excludeGlobs', []), '*.min.lua']

	try {
		const files = await vscode.workspace.findFiles('**/*.{lua,luau}', `**/{${excludeGlobs.join()}}`)
		return files.filter(file => vscode.workspace.getWorkspaceFolder(file) !== undefined)
	}
	catch {
		return undefined
	}
}

/**
 * Returns the requested document text
 *
 * @export
 * @returns {(string | undefined)}
 */
function getSelectedText(): { range: vscode.Range | undefined, editor: vscode.TextEditor, text: string | undefined } | undefined {
	const result = getSelectedRange()

	if (result === undefined) {
		vscode.window.showErrorMessage('Unable to get selected text range!')
		return undefined
	}

	return {
		editor: result.editor,
		range: result.range,
		text: result.editor.document.getText(result.range)
	}
}

/**
 * Returns the requested document text Range
 *
 * @returns {(vscode.Range | undefined)}
* @returns {(vscode.TextEditor | undefined)}
 */
function getSelectedRange(): { range: vscode.Range | undefined, editor: vscode.TextEditor } | undefined {
	let editor: vscode.TextEditor | undefined = vscode.window.activeTextEditor

	if (!editor) {
		return undefined
	}

	return {
		range: new vscode.Range(editor.selection.start, editor.selection.end),
		editor: editor
	}
}

/**
 * Replace current selection with new text
 * @param editor Currently active file editor
 * @param range Selected range
 * @param text Text to replace
 */
function replaceSelectedText(editor: vscode.TextEditor, range: vscode.Range, text: string) {
	return editor.edit((editBuilder: vscode.TextEditorEdit) => {
		editBuilder.replace(range as vscode.Range, text)
	})
}
