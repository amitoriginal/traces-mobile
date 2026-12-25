/** A file as its text, see metro.config.js. */
declare module '*?raw' {
  const text: string
  export default text
}

/** A file that stays one, as a number that Expo finds it by. */
declare module '*.geojson' {
  const asset: number
  export default asset
}
declare module '*.png' {
  const asset: number
  export default asset
}
