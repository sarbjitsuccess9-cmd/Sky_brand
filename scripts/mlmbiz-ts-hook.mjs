// Lets plain Node (22.18+, which strips TypeScript types) import the pure MLM engine files, whose relative imports have no extension.
export async function resolve(specifier, context, next) {
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
    try {
      return await next(`${specifier}.ts`, context);
    } catch {
      /* fall through */
    }
  }
  return next(specifier, context);
}
