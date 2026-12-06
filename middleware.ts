import { NextResponse, type NextRequest } from 'next/server';

// files the browser must read to offer "Install" (they contain no data)
const OPEN = ['/manifest.webmanifest', '/sw.js', '/icon-192.png', '/icon-512.png'];

// asks for a username and password before any page or data can be reached
export function middleware(req: NextRequest) {
  if (OPEN.includes(req.nextUrl.pathname)) return NextResponse.next();
  const user = process.env.SITE_USER;
  const pass = process.env.SITE_PASSWORD;
  if (!user || !pass) {
    // open on your own computer, locked online until both are set
    if (process.env.NODE_ENV === 'development') return NextResponse.next();
    return new NextResponse('Site login is not set up', { status: 503 });
  }
  if (req.headers.get('authorization') === `Basic ${btoa(`${user}:${pass}`)}`) {
    return NextResponse.next();
  }
  return new NextResponse('Login required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Sarthi Sports Wear"' },
  });
}