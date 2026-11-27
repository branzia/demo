// Loaded before the worker (see "worker" in package.json). The app's server modules start with
// `import "server-only"`, which refuses to load outside Next.js; in the worker it is an empty module.
import { registerHooks } from "node:module";

const EMPTY = new URL("./empty.cjs", import.meta.url).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: EMPTY, format: "commonjs", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
