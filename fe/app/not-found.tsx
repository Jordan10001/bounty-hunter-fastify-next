import Link from 'next/link';
import './not-found.css';

export default function NotFound() {
  return (
    <main className="not-found">
      <span className="not-found-code">404</span>
      <h1>Halaman tidak ditemukan</h1>
      <p>Alamat yang kamu buka tidak terdaftar di WFD.</p>
      <Link href="/">Kembali ke halaman utama</Link>
    </main>
  );
}
