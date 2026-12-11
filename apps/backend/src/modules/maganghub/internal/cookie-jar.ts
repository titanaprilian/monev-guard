export class CookieJar {
  private readonly cookies = new Map<string, Map<string, string>>();

  capture(headers: Headers, requestUrl: string): void {
    const hostname = new URL(requestUrl).hostname;
    const hostCookies = this.cookies.get(hostname) ?? new Map<string, string>();
    const rawSetCookies = readSetCookieHeaders(headers);
    for (const rawCookie of rawSetCookies) {
      const [nameValue] = rawCookie.split(';', 1);
      if (!nameValue) {
        continue;
      }
      const separatorIndex = nameValue.indexOf('=');
      if (separatorIndex <= 0) {
        continue;
      }
      const name = nameValue.slice(0, separatorIndex).trim();
      const value = nameValue.slice(separatorIndex + 1).trim();
      if (name) {
        hostCookies.set(name, value);
      }
    }
    this.cookies.set(hostname, hostCookies);
  }

  toHeader(requestUrl: string): string {
    const hostname = new URL(requestUrl).hostname;
    const hostCookies = this.cookies.get(hostname);
    if (!hostCookies) {
      return '';
    }
    return Array.from(hostCookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }
}

function readSetCookieHeaders(headers: Headers): string[] {
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const combined = headers.get('set-cookie');
  if (!combined) {
    return [];
  }
  return combined.split(/,\s*(?=[^;=,\s]+=)/);
}
