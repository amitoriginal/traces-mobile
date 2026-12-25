// Turns a text file into a module with its text, and leaves every other file to Expo.
const expo = require.resolve('expo/package.json')
const { transform, ...rest } = require(require.resolve('@expo/metro-config/babel-transformer', { paths: [expo] }))

module.exports = {
  ...rest,
  transform: file => transform(file.filename.endsWith('.txt') ? { ...file, src: `export default ${JSON.stringify(file.src)}` } : file),
}
