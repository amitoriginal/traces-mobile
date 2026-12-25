import Constants from 'expo-constants'
import from from '../web/commit.json'

/** The version of this app, and the newest day of the web app that it is up to date with. */
export const VERSION = Constants.expoConfig?.version ?? ''
export const WEB_APP = { commit: from.commit.slice(0, 7), date: from.date }
