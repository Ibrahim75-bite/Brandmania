import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyCsrfOrigin } from './infrastructure/security/origins';
import { isAllowedHost } from './infrastructure/security/host-policy';
import { createCspNonce, buildContentSecurityPolicy } from './infrastructure/security/csp';

export async function middleware(request: NextRequest) {
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('host') || '';
  const hostname = host.split(':')[0].toLowerCase();
  const pathname = request.nextUrl.pathname;
  const isApiRoute = pathname.startsWith('/api/');
  const usesRequestNonce = isApiRoute || pathname === '/privacy/verify';
  const nonce = usesRequestNonce ? createCspNonce() : undefined;
  const cspHeader = nonce
    ? buildContentSecurityPolicy({
        isDevelopment: process.env.NODE_ENV === 'development',
        nonce,
      })
    : undefined;

  const buildPassThrough = () => {
    if (nonce && cspHeader) {
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-nonce', nonce);
      requestHeaders.set('Content-Security-Policy', cspHeader);
      const response = NextResponse.next({
        request: { headers: requestHeaders },
      });
      response.headers.set('Content-Security-Policy', cspHeader);
      return response;
    }
    return NextResponse.next();
  };

  if (
    process.env.NODE_ENV === 'production' &&
    hostname.endsWith('.vercel.app')
  ) {
    const response = buildPassThrough();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return response;
  }

  if (
    proto === 'http' &&
    !hostname.startsWith('localhost') &&
    !hostname.startsWith('127.0.0.1')
  ) {
    if (!isAllowedHost(host)) {
      return new NextResponse(null, { status: 400 });
    }
    const httpsUrl = new URL(request.url);
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 301);
  }

  const sensitivePathRegex = /^\/(\.git|\.env|\.agents|\.next\/server|supabase|docker|package\.json|tsconfig\.json)/i;
  const devRouteRegex = /^\/dev(\/|$)/i;
  const mapRegex = /\.map($|\?)/i;
  if (
    sensitivePathRegex.test(pathname) ||
    (process.env.NODE_ENV === 'production' && (devRouteRegex.test(pathname) || mapRegex.test(pathname) || mapRegex.test(request.url)))
  ) {
    return new NextResponse(null, { status: 404 });
  }

  const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method);
  const isWebhook = pathname.startsWith('/api/v1/webhooks');
  const isOneClickUnsubscribe = request.method === 'POST' && pathname === '/api/v1/communications/unsubscribe';

  if (isApiRoute && isStateChanging && !isWebhook && !isOneClickUnsubscribe) {
    const origin = request.headers.get('origin');
    const referer = request.headers.get('referer');

    const isValidCsrf = verifyCsrfOrigin(origin, referer);
    if (!isValidCsrf) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'CSRF_REJECTED',
            message: 'Cross-origin state-changing requests are strictly forbidden.',
          },
        },
        { status: 403 },
      );
    }
  }

  return buildPassThrough();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|_analytics|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif)$).*)',
  ],
};
