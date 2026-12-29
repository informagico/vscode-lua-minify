import * as path from 'path'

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
export function getMinifiedFilePath(
	filePath: string,
	outputDirectory: string,
	workspaceFolders: string[] = []
): string {
	const parsed = path.parse(filePath)
	if (!outputDirectory || !outputDirectory.trim()) {
		return path.format({ ...parsed, base: '', ext: '.min.lua' })
	}

	const configured = outputDirectory.trim()
	const workspaceFolder = findContainingWorkspace(filePath, workspaceFolders)
	const baseDir = workspaceFolder ?? path.dirname(filePath)
	const outputRoot = path.isAbsolute(configured)
		? path.resolve(configured)
		: path.resolve(baseDir, configured)
	const relativeSource = workspaceFolder
		? path.relative(workspaceFolder, filePath)
		: parsed.base
	const relativeTarget = path.format({ ...path.parse(relativeSource), base: '', ext: '.min.lua' })

	return path.resolve(outputRoot, relativeTarget)
}

function findContainingWorkspace(filePath: string, workspaceFolders: string[]): string | undefined {
	const resolvedFile = path.resolve(filePath)
	let best: string | undefined

	for (const folder of workspaceFolders) {
		const resolvedFolder = path.resolve(folder)
		const relative = path.relative(resolvedFolder, resolvedFile)
		if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
			continue
		}
		if (best === undefined || resolvedFolder.length > path.resolve(best).length) {
			best = resolvedFolder
		}
	}

	return best
}
