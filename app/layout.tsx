import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'Ember & Table | Restaurant Website Demo',
  description: 'Fresh ingredients, open-fire cooking and warm hospitality. An interactive restaurant website demonstration.',
};
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}
