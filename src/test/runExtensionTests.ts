import * as fs from 'fs'
import * as path from 'path'
import { runTests } from '@vscode/test-electron'

async function main(): Promise<void> {
	const extensionDevelopmentPath = path.resolve(__dirname, '../..')
	const testRoot = path.join(extensionDevelopmentPath, '.vscode-test')
	fs.mkdirSync(testRoot, { recursive: true })
	const workspace = fs.mkdtempSync(path.join(testRoot, 'workspace-'))

	try {
		await runTests({
			version: '1.94.2',
			extensionDevelopmentPath,
			extensionTestsPath: path.join(__dirname, 'suite'),
			launchArgs: [workspace, '--disable-extensions']
		})
	} finally {
		await fs.promises.rm(workspace, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
