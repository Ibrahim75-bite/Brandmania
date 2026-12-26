function isPrivateIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return true;
  }
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function parseDottedIpv4(ip: string): [number, number, number, number] | null {
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return null;
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return null;
  return [parts[0], parts[1], parts[2], parts[3]];
}

export function isPrivateOrReservedIp(ip: string): boolean {
  if (!ip || typeof ip !== 'string') return false;
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!clean) return false;

  const v4 = parseDottedIpv4(clean);
  if (v4) {
    return isPrivateIpv4Octets(v4[0], v4[1], v4[2], v4[3]);
  }

  if (!clean.includes(':')) {
    return false;
  }

  if (clean === '::1' || clean === '::' || clean === '0:0:0:0:0:0:0:1' || clean === '0:0:0:0:0:0:0:0') {
    return true;
  }

  if (/^fe[89ab][0-9a-f]*:/i.test(clean)) return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(clean)) return true;
  if (/^ff[0-9a-f]{2}:/i.test(clean)) return true;
  if (/^2001:0?db8:/i.test(clean)) return true;

  const mappedDotted = /^(?:::ffff:|0:0:0:0:0:ffff:|::)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i.exec(clean);
  if (mappedDotted) {
    const mappedV4 = parseDottedIpv4(mappedDotted[1]);
    return mappedV4 ? isPrivateIpv4Octets(mappedV4[0], mappedV4[1], mappedV4[2], mappedV4[3]) : true;
  }

  const mappedHex = /^(?:::ffff:|0:0:0:0:0:ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(clean);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isPrivateIpv4Octets((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
  }

  return false;
}

export function isSafeExternalUrl(urlStr: string): boolean {
  if (!urlStr || typeof urlStr !== 'string' || urlStr.length > 2048) {
    return false;
  }

  try {
    const parsed = new URL(urlStr);

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    if (parsed.username || parsed.password) {
      return false;
    }

    const hostname = parsed.hostname.toLowerCase().trim();
    if (!hostname) {
      return false;
    }

    if (
      hostname === 'localhost' ||
      hostname === 'instance-data' ||
      hostname === 'metadata.google.internal' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname.endsWith('.lan') ||
      hostname.endsWith('.home') ||
      hostname.endsWith('.corp') ||
      hostname.endsWith('.intranet')
    ) {
      return false;
    }

    const unbracketed = hostname.replace(/^\[|\]$/g, '');
    if (isPrivateOrReservedIp(hostname) || isPrivateOrReservedIp(unbracketed)) {
      return false;
    }

    if (unbracketed.includes(':')) {
      return true;
    }

    return hostname.includes('.');
  } catch {
    return false;
  }
}
