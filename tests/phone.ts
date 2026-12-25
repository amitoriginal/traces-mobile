// The two parts of React Native that the collecting asks. Everything else of it draws, and no test does that.
export const Platform = { OS: 'ios' }
export const AppState = { addEventListener: () => ({ remove: () => {} }) }
