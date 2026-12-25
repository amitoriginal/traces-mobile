// What Expo has to learn to put the web app's rules into this app.
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)

// Text files, such as the list of cities, become a part of the app as text. The web app asks for that with ?raw at the end of
// a name.
config.resolver.sourceExts.push('txt')
config.resolver.resolveRequest = (context, name, platform) => context.resolveRequest(context, name.replace(/\?raw$/, ''), platform)
config.transformer.babelTransformerPath = require.resolve('./scripts/text-transformer.js')

module.exports = config
