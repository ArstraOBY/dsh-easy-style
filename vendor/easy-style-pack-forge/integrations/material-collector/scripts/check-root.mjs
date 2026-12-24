import { resolveConfigFile, rootErrorText, validateRootConfig } from '../index.js'

const configFile = resolveConfigFile()
const { rootDir, reason } = await validateRootConfig(configFile)

if (!rootDir) {
  console.error(`ERROR: ${rootErrorText(reason)}`)
  console.error(`Config file: ${configFile}`)
  console.error('Ask the user for an absolute writable directory and write:')
  console.error('{"rootDir":"<absolute path>"}')
  console.error('Do not collect any material until this check passes.')
  process.exit(1)
}

console.log(rootDir)
