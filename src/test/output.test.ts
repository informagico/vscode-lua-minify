import { strict as assert } from 'assert'
import * as path from 'path'
import { getMinifiedFilePath } from '../output'

const workspace = path.resolve('workspace')
const rootFile = path.join(workspace, 'main.lua')
const nestedFile = path.join(workspace, 'src', 'nested', 'helper.luau')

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
