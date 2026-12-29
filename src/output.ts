import * as fs from 'fs'
import * as path from 'path'
import { randomUUID } from 'crypto'

export interface MinifiedOutput {
	filePath: string
	outputRoot: string
	sourceRoot: string
}

/**
 * Resolve the destination path for a generated `.min.lua` file.
 *
 * With an empty `outputDirectory`, the copy is placed next to the source file.
 * Otherwise `outputDirectory` defines the root output folder:
 * - A relative value is resolved against the workspace folder containing the
 *   source file (or the source file's directory when no workspace folder
 *   contains it).
 * - An absolute value is used as-is.
 *
 * The source path relative to its workspace folder is preserved below the
 * output root, so files with the same name in different folders do not collide.
 */
export function resolveMinifiedOutput(
	filePath: string,
	outputDirectory: string,
	workspaceFolders: string[] = [],
	workspaceSetting = true
): MinifiedOutput {
	if (typeof outputDirectory !== 'string') {
		throw new Error('Lua Minify outputDirectory must be a string.')
	}

	const sourceFile = path.resolve(filePath)
	const workspaceFolder = findContainingWorkspace(sourceFile, workspaceFolders)
	const sourceRoot = workspaceFolder ?? path.dirname(sourceFile)
	const configured = outputDirectory.trim()
	const outputRoot = configured ? path.resolve(sourceRoot, configured) : path.dirname(sourceFile)
	if (workspaceSetting && !isWithin(sourceRoot, outputRoot)) {
		throw new Error('Lua Minify workspace outputDirectory must stay inside the source workspace. Use User Settings for an external output directory.')
	}

	const relativeSource = configured && workspaceFolder
		? path.relative(workspaceFolder, sourceFile)
		: path.basename(sourceFile)
	const relativeTarget = path.format({ ...path.parse(relativeSource), base: '', ext: '.min.lua' })

	return { filePath: path.resolve(outputRoot, relativeTarget), outputRoot, sourceRoot }
}

function findContainingWorkspace(filePath: string, workspaceFolders: string[]): string | undefined {
	const resolvedFile = path.resolve(filePath)
	let best: string | undefined

	for (const folder of workspaceFolders) {
		const resolvedFolder = path.resolve(folder)
		const relative = path.relative(resolvedFolder, resolvedFile)
		if (!relative || !isWithin(resolvedFolder, resolvedFile)) {
			continue
		}
		if (best === undefined || resolvedFolder.length > best.length) {
			best = resolvedFolder
		}
	}

	return best
}

function isWithin(root: string, target: string): boolean {
	const relative = path.relative(root, target)
	return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

function lstatIfPresent(file: string): fs.Stats | undefined {
	try {
		return fs.lstatSync(file)
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			return undefined
		}
		throw error
	}
}

/** Walk below an explicitly trusted root without following directory links. */
function safeDirectory(root: string, directory: string, create: boolean): string {
	if (!isWithin(root, directory)) {
		throw new Error(`Lua Minify cannot access a directory outside its root: ${directory}`)
	}

	const canonicalRoot = fs.realpathSync(root)
	let current = canonicalRoot
	if (!fs.statSync(canonicalRoot).isDirectory()) {
		throw new Error(`Lua Minify cannot use a non-directory root: ${root}`)
	}
	const relative = path.relative(root, directory)
	for (const part of relative.split(path.sep).filter(Boolean)) {
		current = path.join(current, part)
		let stats = lstatIfPresent(current)
		if (!stats && create) {
			fs.mkdirSync(current)
			stats = fs.lstatSync(current)
		}
		if (!stats?.isDirectory() || stats.isSymbolicLink()) {
			throw new Error(`Lua Minify cannot use a missing, linked or non-directory path: ${current}`)
		}
		current = fs.realpathSync(current)
		if (!isWithin(canonicalRoot, current)) {
			throw new Error(`Lua Minify cannot use a directory outside its root: ${current}`)
		}
	}
	return current
}

function checkRegularFile(file: string, stats: fs.Stats): void {
	if (!stats.isFile() || stats.isSymbolicLink() || stats.nlink > 1) {
		throw new Error(`Lua Minify cannot use a linked or non-regular file: ${file}`)
	}
}

export function getSafeSourcePath(filePath: string, sourceRoot: string): string {
	const directory = safeDirectory(sourceRoot, path.dirname(filePath), false)
	const source = path.join(directory, path.basename(filePath))
	checkRegularFile(source, fs.lstatSync(source))
	return source
}

export function writeMinifiedOutput(output: MinifiedOutput, contents: string): void {
	if (!isWithin(output.outputRoot, output.filePath)) {
		throw new Error(`Lua Minify cannot write outside the output directory: ${output.filePath}`)
	}
	const insideSourceRoot = isWithin(output.sourceRoot, output.outputRoot)
	const trustedRoot = insideSourceRoot ? output.sourceRoot : output.outputRoot
	if (!insideSourceRoot) {
		// External roots can only originate from the user's own settings.
		fs.mkdirSync(trustedRoot, { recursive: true })
	}

	const directory = safeDirectory(trustedRoot, path.dirname(output.filePath), true)
	const target = path.join(directory, path.basename(output.filePath))
	const existing = lstatIfPresent(target)
	if (existing) {
		checkRegularFile(target, existing)
		fs.accessSync(target, fs.constants.W_OK)
	}

	// Write exclusively to a new temporary file, then replace the destination.
	// Renaming does not write through an existing filesystem link.
	const temporary = path.join(directory, `.lua-minify-${randomUUID()}.tmp`)
	const descriptor = fs.openSync(temporary, 'wx', existing ? existing.mode & 0o777 : 0o666)
	try {
		try {
			fs.writeFileSync(descriptor, contents, 'utf8')
		} finally {
			fs.closeSync(descriptor)
		}
		fs.renameSync(temporary, target)
	} finally {
		fs.rmSync(temporary, { force: true })
	}
}
