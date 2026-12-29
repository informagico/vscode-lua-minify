import { strict as assert } from 'assert'
import { describe, it } from 'node:test'
import { minifyCode } from '../minify'

const local = 'local greeting = "hello" -- note\nreturn greeting'

for (const flavour of ['luamin', 'lua-format']) {
	describe(flavour, () => {
		it('drops comments without changing comment markers in strings', () => {
			assert.equal(minifyCode('print("a--b") -- ignored', { flavour }), 'print("a--b")')
		})

		it('preserves table keys and removes unnecessary whitespace', () => {
			assert.equal(minifyCode('return { id = 1, name = "abc" }', { flavour }), 'return{id=1,name="abc"}')
		})

		it('produces empty output for a comment-only file', () => {
			assert.equal(minifyCode('-- only a comment\n', { flavour }), '')
		})

		it('reports invalid Lua', () => {
			assert.throws(() => minifyCode('local = 1', { flavour }))
		})
	})
}

describe('workspace options', () => {
	const flavour = 'lua-format'

	it('uses luamin by default and for unrecognized settings', () => {
		assert.equal(minifyCode(local), 'local a="hello"return a')
		assert.equal(minifyCode(local, { flavour: 'other' }), minifyCode(local))
	})

	it('only renames local variables when requested', () => {
		assert.equal(minifyCode(local, { flavour }), 'local greeting="hello"return greeting')
		assert.equal(minifyCode(local, { flavour, renameVariables: true }), 'local a="hello"return a')
	})

	it('only renames globals when both rename settings are enabled', () => {
		const code = 'greet = 21\nreturn greet'
		assert.equal(minifyCode(code, { flavour, renameVariables: true }), 'greet=21;return greet')
		assert.equal(minifyCode(code, { flavour, renameGlobals: true }), 'greet=21;return greet')
		assert.equal(minifyCode(code, { flavour, renameVariables: true, renameGlobals: true }), 'a=21;return a')
	})

	it('respects operator precedence and resets settings between calls', () => {
		const code = 'return 2 + 3 * 4'
		assert.equal(minifyCode(code, { flavour, solveMath: true }), 'return 14')
		assert.equal(minifyCode(code, { flavour }), 'return 2+3*4')
	})
})

describe('Luau syntax', () => {
	it('preserves compound assignment in lua-format', () => {
		const code = 'local value = 1\nvalue += 2\nreturn value'
		assert.equal(minifyCode(code, { flavour: 'lua-format' }), 'local value=1;value+=2;return value')
		assert.throws(() => minifyCode(code, { flavour: 'luamin' }))
	})
})
