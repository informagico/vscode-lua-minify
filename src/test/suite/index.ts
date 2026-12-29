import * as path from 'path'
import Mocha = require('mocha')

export function run(): Promise<void> {
	const mocha = new Mocha({ color: true, timeout: 10000 })
	mocha.addFile(path.join(__dirname, 'commands.test.js'))

	return new Promise((resolve, reject) => {
		mocha.run(failures => {
			if (failures > 0) {
				reject(new Error(`${failures} extension test(s) failed`))
			} else {
				resolve()
			}
		})
	})
}
