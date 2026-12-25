/**
 * The rules write dates, times and numbers the way each device does. The lines in `expected` are written as in the United States,
 * where the iPhone simulator and Android's emulator are too, so a laptop from anywhere has to write like that as well. This comes
 * before the rules, because some of them make the names of the months at once.
 */
const ENGLISH = 'en-US'
const { DateTimeFormat } = Intl
const { toLocaleString: writeNumber } = Number.prototype
const { toLocaleString: writeMoment, toLocaleTimeString: writeTime, toLocaleDateString: writeDate } = Date.prototype

Intl.DateTimeFormat = new Proxy(DateTimeFormat, {
  construct: (Format, [language, options]: [string?, Intl.DateTimeFormatOptions?]) => new Format(language ?? ENGLISH, options),
})
Number.prototype.toLocaleString = function (language, options) { return writeNumber.call(this, language ?? ENGLISH, options) }
Date.prototype.toLocaleString = function (language?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) { return writeMoment.call(this, language ?? ENGLISH, options) }
Date.prototype.toLocaleTimeString = function (language?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) { return writeTime.call(this, language ?? ENGLISH, options) }
Date.prototype.toLocaleDateString = function (language?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) { return writeDate.call(this, language ?? ENGLISH, options) }
