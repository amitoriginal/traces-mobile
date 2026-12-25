// What Expo has to learn to put the web app's rules into this app.
const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)

// Text files, such as the list of cities, become a part of the app as text. The web app asks for that with ?raw at the end of
// a name.
config.resolver.sourceExts.push('txt')
// The outlines of the countries stay a file, because the map reads them from one.
config.resolver.assetExts.push('geojson')
config.transformer.babelTransformerPath = require.resolve('./scripts/text-transformer.js')

// Expo UI asks whether this library is there and goes on without it. It comes along with the router, but its native part isn't in
// this app (see `autolinking` in package.json), so its other part must not be found either.
const LEFT_OUT = 'react-native-worklets'
config.resolver.resolveRequest = (context, name, platform) =>
  context.resolveRequest(context, name === LEFT_OUT ? path.resolve(__dirname, 'scripts/left-out.js') : name.replace(/\?raw$/, ''), platform)

module.exports = config
