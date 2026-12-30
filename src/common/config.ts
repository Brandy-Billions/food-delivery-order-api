/** Fails at startup, with a clear message, instead of on the first request. */
export function validateEnv(env: Record<string, unknown>) {
  const problems: string[] = [];
  if (!env.MONGODB_URI) problems.push('MONGODB_URI is missing');
  if (typeof env.JWT_SECRET !== 'string' || env.JWT_SECRET.length < 32) {
    problems.push('JWT_SECRET must be at least 32 characters');
  }
  if (problems.length) throw new Error(`Bad configuration: ${problems.join('; ')}`);
  return env;
}
