// Module-resolution hook registered by register.mjs.
const FAKE = new URL("./client.mjs", import.meta.url).href;
const FAKE_AUTH = new URL("./auth.mjs", import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier === "@google-analytics/data") return { url: FAKE, shortCircuit: true };
  if (specifier === "google-auth-library") return { url: FAKE_AUTH, shortCircuit: true };
  return next(specifier, context);
}
