// A short browser label for feedback reports from the web version ("Safari (iPhone)", "Chrome"...).
// Order matters: Edge and iPhone Chrome also say "Safari" and "Chrome" in their user agent.
export function browserName(ua: string | undefined): string {
  if (!ua) return 'browser';
  const name = /Edg\//.test(ua) ? 'Edge'
    : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
      : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
        : /Safari\//.test(ua) ? 'Safari'
          : null;
  if (!name) return 'browser';
  return /iPhone|iPad/.test(ua) ? `${name} (iPhone)` : name;
}
