import type { Metadata } from 'next';
import './globals.css';
import RegisterSW from './register-sw';
export const metadata: Metadata = {
  title: 'Ember & Table | Restaurant Website Demo',
  manifest: '/manifest.webmanifest',
  description: 'Fresh ingredients, open-fire cooking and warm hospitality. An interactive restaurant website demonstration.',
};
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}<RegisterSW/></body></html>;
}
