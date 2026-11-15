import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WFD | Bounty Hunter',
  description: 'Temukan bounty, bantu komunitas, dan dapatkan reward.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
