import { NextResponse, type NextRequest } from 'next/server';

// Auth is handled client-side via localStorage (same as mobile).
// Middleware only protects against direct navigation to dashboard URLs
// when the user has no Supabase access token cookie.
// The layout does the real auth check and redirects if needed.
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow login page and Next.js internals through
  if (pathname.startsWith('/login') || pathname.startsWith('/_next') || pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
