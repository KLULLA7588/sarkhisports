import './globals.css';
import type { Metadata } from 'next';
import { Inter, Share_Tech_Mono, Barlow } from 'next/font/google';
import { DialogProvider } from '@/components/dialog-provider';
import { PwaRegister } from '@/components/pwa-register';
import { MobileFixes } from '@/components/mobile-fixes';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = Share_Tech_Mono({ subsets: ['latin'], weight: '400', variable: '--font-mono-tech' });
const barlow = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-barlow' });

export const metadata: Metadata = {
  title: 'Sarthi Sports Wear',
  description: 'Order, billing and production management for Sarthi Sports Wear, Nagpur',
  manifest: '/manifest.webmanifest',
  themeColor: '#09090b',
  viewport:
    'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${mono.variable} ${barlow.variable}`}>
        <DialogProvider>{children}</DialogProvider>
        <PwaRegister />
        <MobileFixes />
      </body>
    </html>
  );
}