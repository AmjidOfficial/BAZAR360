type RuntimeBindings = Record<string, unknown>;

export function getRuntimeEnv(name: string): string | undefined {
  const workerBindings = (globalThis as typeof globalThis & { __BAZAR360_ENV?: RuntimeBindings }).__BAZAR360_ENV;
  const workerValue = workerBindings?.[name];
  if (typeof workerValue === "string") return workerValue;

  if (typeof process !== "undefined" && process.env) {
    return process.env[name];
  }
  return undefined;
}
