// The app's imports leave off ".ts"; teach node the same. Import this first, then the module with `await import`.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (e) {
      if (specifier.startsWith('.')) return next(specifier + '.ts', context)
      throw e
    }
  },
})
