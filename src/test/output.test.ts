import { strict as assert } from 'assert'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getSafeSourcePath, resolveMinifiedOutput, writeMinifiedOutput } from '../output'

const workspace = path.resolve('workspace')
const rootFile = path.join(workspace, 'main.lua')
const nestedFile = path.join(workspace, 'src', 'nested', 'helper.luau')

function getMinifiedFilePath(file: string, directory: string, folders: string[] = []): string {
	return resolveMinifiedOutput(file, directory, folders, false).filePath
}

describe('getMinifiedFilePath', () => {
	it('writes next to the source file when outputDirectory is empty', () => {
		assert.equal(getMinifiedFilePath(rootFile, ''), path.join(workspace, 'main.min.lua'))
		assert.equal(getMinifiedFilePath(nestedFile, '   '), path.join(workspace, 'src', 'nested', 'helper.min.lua'))
	})

	it('resolves relative outputDirectory against the workspace folder and preserves structure', () => {
		assert.equal(
			getMinifiedFilePath(rootFile, 'minified/', [workspace]),
			path.join(workspace, 'minified', 'main.min.lua')
		)
		assert.equal(
			getMinifiedFilePath(nestedFile, 'minified', [workspace]),
			path.join(workspace, 'minified', 'src', 'nested', 'helper.min.lua')
		)
		assert.equal(
			getMinifiedFilePath(nestedFile, './dist/minified', [workspace]),
			path.join(workspace, 'dist', 'minified', 'src', 'nested', 'helper.min.lua')
		)
	})

	it('accepts a parent-relative outputDirectory', () => {
		assert.equal(
			getMinifiedFilePath(nestedFile, '../build/minified', [workspace]),
			path.resolve(workspace, '..', 'build', 'minified', 'src', 'nested', 'helper.min.lua')
		)
	})

	it('uses absolute outputDirectory as-is', () => {
		const output = path.resolve('generated')
		assert.equal(
			getMinifiedFilePath(nestedFile, output, [workspace]),
			path.join(output, 'src', 'nested', 'helper.min.lua')
		)
		assert.equal(getMinifiedFilePath(nestedFile, output), path.join(output, 'helper.min.lua'))
	})

	it('resolves relative outputDirectory against the source directory without a workspace', () => {
		assert.equal(
			getMinifiedFilePath(nestedFile, 'minified'),
			path.join(workspace, 'src', 'nested', 'minified', 'helper.min.lua')
		)
	})

	it('selects the closest containing workspace folder', () => {
		const inner = path.join(workspace, 'packages', 'app')
		const file = path.join(inner, 'lib', 'main.lua')
		assert.equal(
			getMinifiedFilePath(file, 'minified', [workspace, inner]),
			path.join(inner, 'minified', 'lib', 'main.min.lua')
		)
		assert.equal(
			getMinifiedFilePath(rootFile, 'minified', [inner]),
			path.join(workspace, 'minified', 'main.min.lua')
		)
	})
})

describe('workspace output security', () => {
	it('rejects parent-relative and absolute destinations supplied by a workspace', () => {
		assert.throws(() => resolveMinifiedOutput(nestedFile, '../build', [workspace], true), /inside the source workspace/)
		assert.throws(() => resolveMinifiedOutput(nestedFile, path.resolve('generated'), [workspace], true), /inside the source workspace/)
		assert.throws(() => resolveMinifiedOutput(nestedFile, '../workspace-extra', [workspace], true), /inside the source workspace/)
	})

	it('allows workspace output directories within the source workspace', () => {
		const destination = resolveMinifiedOutput(nestedFile, path.join(workspace, 'minified'), [workspace], true)
		assert.equal(destination.filePath, path.join(workspace, 'minified', 'src', 'nested', 'helper.min.lua'))
	})
})

describe('filesystem output security', () => {
	let directory: string
	let sourceRoot: string
	let outside: string
	let source: string

	beforeEach(() => {
		directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lua-minify-output-'))
		sourceRoot = path.join(directory, 'workspace')
		outside = path.join(directory, 'outside')
		fs.mkdirSync(path.join(sourceRoot, 'src'), { recursive: true })
		fs.mkdirSync(outside)
		source = path.join(sourceRoot, 'src', 'main.lua')
		fs.writeFileSync(source, 'return   1')
	})

	afterEach(() => {
		fs.rmSync(directory, { recursive: true, force: true })
	})

	it('creates nested directories and replaces a regular generated file', () => {
		const output = resolveMinifiedOutput(source, 'minified', [sourceRoot], true)
		writeMinifiedOutput(output, 'return 1')
		writeMinifiedOutput(output, 'return 2')
		assert.equal(fs.readFileSync(output.filePath, 'utf8'), 'return 2')
		assert.equal(fs.readFileSync(source, 'utf8'), 'return   1')
		assert.deepEqual(fs.readdirSync(path.dirname(output.filePath)), ['main.min.lua'])
	})

	it('rejects an output directory link without changing the external target', () => {
		fs.mkdirSync(path.join(outside, 'src'))
		const protectedFile = path.join(outside, 'src', 'main.min.lua')
		fs.writeFileSync(protectedFile, 'protected')
		fs.symlinkSync(outside, path.join(sourceRoot, 'minified'), process.platform === 'win32' ? 'junction' : 'dir')

		const output = resolveMinifiedOutput(source, 'minified', [sourceRoot], true)
		assert.throws(() => writeMinifiedOutput(output, 'return 1'), /linked or non-directory/)
		assert.equal(fs.readFileSync(protectedFile, 'utf8'), 'protected')
	})

	it('rejects hard-linked destinations without modifying the linked file', () => {
		const protectedFile = path.join(outside, 'protected.lua')
		fs.writeFileSync(protectedFile, 'protected')
		const output = resolveMinifiedOutput(source, 'minified', [sourceRoot], true)
		fs.mkdirSync(path.dirname(output.filePath), { recursive: true })
		fs.linkSync(protectedFile, output.filePath)

		assert.throws(() => writeMinifiedOutput(output, 'return 1'), /linked or non-regular file/)
		assert.equal(fs.readFileSync(protectedFile, 'utf8'), 'protected')
	})

	it('rejects symbolic-link destinations without modifying the linked file', context => {
		const protectedFile = path.join(outside, 'protected.lua')
		fs.writeFileSync(protectedFile, 'protected')
		const output = resolveMinifiedOutput(source, 'minified', [sourceRoot], true)
		fs.mkdirSync(path.dirname(output.filePath), { recursive: true })
		try {
			fs.symlinkSync(protectedFile, output.filePath, 'file')
		} catch (error) {
			if (process.platform === 'win32' && (error as NodeJS.ErrnoException).code === 'EPERM') {
				context.skip('Creating file symbolic links requires Windows developer mode or elevated privileges.')
				return
			}
			throw error
		}

		assert.throws(() => writeMinifiedOutput(output, 'return 1'), /linked or non-regular file/)
		assert.equal(fs.readFileSync(protectedFile, 'utf8'), 'protected')
	})

	it('rejects source paths through a linked workspace directory', () => {
		fs.writeFileSync(path.join(outside, 'main.lua'), 'return 1')
		const linkedDirectory = path.join(sourceRoot, 'linked')
		fs.symlinkSync(outside, linkedDirectory, process.platform === 'win32' ? 'junction' : 'dir')
		assert.throws(() => getSafeSourcePath(path.join(linkedDirectory, 'main.lua'), sourceRoot), /linked or non-directory/)
	})
})
