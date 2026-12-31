export function getAllowedFrontendOrigins(): string[] {
  const raw = process.env['FRONTEND_URL'] || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function corsOriginValidator(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void {
  const allowedOrigins = getAllowedFrontendOrigins();
  const normalizedOrigin = origin?.replace(/\/+$/, '');

  if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin)) {
    callback(null, true);
  } else {
    callback(new Error(`CORS origin not allowed: ${origin ?? 'unknown'}`));
  }
}
