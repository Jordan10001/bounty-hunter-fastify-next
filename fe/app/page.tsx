'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const API_ORIGIN = API.replace(/\/api\/?$/, '');
type User = { id: number; name: string; email: string; reward: string | number; role: { name: string } };
type Bounty = { id: number; user_id: number; title: string; image: string; name: string; age: number; no_hp: string; email: string; address: string; reason: string; price: string | number; is_claimed: boolean; user?: { name: string } };
type Claim = { id: number; status: string; bounty: Bounty; hunter: { name: string; email: string } };
type Withdrawal = { id: number; amount: string | number; tax: string | number; net_amount: string | number; status: string; created_at: string };
type Tab = 'market' | 'mine' | 'claims' | 'verify' | 'admin-bounties' | 'profile' | 'withdraw';

async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API}${path}`, { ...init, headers, credentials: 'include' });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status === false) throw new Error(payload.message ?? 'Permintaan gagal');
  return payload.data as T;
}
const rupiah = (v: string | number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(v));
const imageUrl = (p: string) => p?.startsWith('http') ? p : `${API_ORIGIN}/uploads/${String(p ?? '').replace(/^\/+/, '')}`;

const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: 'market', label: 'Jelajahi bounty', icon: '⌕' }, { id: 'mine', label: 'Bounty saya', icon: '▤' },
  { id: 'claims', label: 'Klaim saya', icon: '✓' }, { id: 'verify', label: 'Verifikasi klaim', icon: '◉' },
  { id: 'admin-bounties', label: 'Semua bounty', icon: '▦' }, { id: 'profile', label: 'Profil', icon: '○' },
  { id: 'withdraw', label: 'Saldo & penarikan', icon: '↗' },
];

const tabPaths: Record<Tab, string> = {
  market: '/bounties', mine: '/my-bounties', claims: '/claims', verify: '/admin/claims',
  'admin-bounties': '/admin/bounties', profile: '/profile', withdraw: '/withdrawals',
};
const pathTabs: Record<string, Tab> = Object.fromEntries(Object.entries(tabPaths).map(([tab, path]) => [path, tab])) as Record<string, Tab>;

export default function Home({ initialTab = 'market' }: { initialTab?: Tab }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [home, setHome] = useState<any>(null);
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [myBounties, setMyBounties] = useState<Bounty[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [adminClaims, setAdminClaims] = useState<Claim[]>([]);
  const [adminBounties, setAdminBounties] = useState<Bounty[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [search, setSearch] = useState('');
  const [claimFilter, setClaimFilter] = useState('all');
  const [editing, setEditing] = useState<Bounty | null>(null);
  const [details, setDetails] = useState<Bounty | null>(null);

  const navigateToTab = (nextTab: Tab) => {
    setTab(nextTab);
    setEditing(null);
    router.push(tabPaths[nextTab]);
  };

  useEffect(() => {
    const pathTab = pathTabs[pathname];
    if (pathname === '/') setTab('market');
    else if (pathTab) setTab(pathTab);
  }, [pathname]);

  const refresh = useCallback(async (activeTab: Tab = tab, currentUser = user) => {
    if (!currentUser) return;
    const admin = currentUser.role?.name === 'admin';
    const jobs: Promise<any>[] = [api('/profile').then((u) => setUser(u)), api('/home').then(setHome)];
    if (activeTab === 'market') jobs.push(api(`/bounties?search=${encodeURIComponent(search)}`).then((p: any) => setBounties(p.data ?? [])));
    if (activeTab === 'mine') jobs.push(api('/my/bounties').then(setMyBounties));
    if (activeTab === 'claims') jobs.push(api('/claims').then(setClaims));
    if (activeTab === 'verify' && admin) jobs.push(api(`/admin/claims?status=${claimFilter}`).then((p: any) => setAdminClaims(p.data ?? [])));
    if (activeTab === 'admin-bounties' && admin) jobs.push(api(`/admin/bounties?search=${encodeURIComponent(search)}`).then((p: any) => setAdminBounties(p.data ?? [])));
    if (activeTab === 'withdraw') jobs.push(api('/withdrawals').then(setWithdrawals));
    await Promise.all(jobs);
  }, [tab, user, search, claimFilter]);

  useEffect(() => {
    api('/profile').then((u: User) => { setUser(u); }).catch(() => {}).finally(() => setLoading(false));
    api('/home').then(setHome).catch(() => {});
  }, []);
  useEffect(() => { if (user) refresh(tab, user).catch((e) => setError(e.message)); }, [tab, user?.id, search, claimFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (user && user.role?.name !== 'admin' && (tab === 'verify' || tab === 'admin-bounties')) router.replace('/bounties');
  }, [user, tab, router]);

  async function perform(action: () => Promise<any>, success: string) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Terjadi kesalahan'); }
    finally { setBusy(false); }
  }
  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(true); setError('');
    try {
      const userData = await api<{ user: User }>(mode === 'login' ? '/login' : '/register', { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
      const signedIn = (userData as any).user ?? userData; setUser(signedIn); navigateToTab('market'); setMessage(mode === 'login' ? 'Berhasil masuk.' : 'Pendaftaran berhasil.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Tidak dapat masuk'); }
    finally { setBusy(false); }
  }
  async function submitBounty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const isEdit = Boolean(editing);
    await perform(async () => { await api(isEdit ? `/bounties/${editing!.id}` : '/bounties', { method: isEdit ? 'PATCH' : 'POST', body: form }); setEditing(null); }, isEdit ? 'Bounty diperbarui.' : 'Bounty berhasil dibuat.');
  }
  async function logout() { await perform(() => api('/logout', { method: 'POST' }), ''); setUser(null); setMode('login'); }

  if (loading) return <main className="loading-screen"><span className="brand-mark">W</span><p>Menyiapkan workspace…</p></main>;
  if (!user) return <main className="landing">
    <header className="topbar"><a className="brand" href="#top"><span className="brand-mark">W</span> WFD<span className="brand-dot">.</span></a><a className="nav-link" href="#how">Cara kerja <span>↗</span></a></header>
    <section className="hero" id="top">
      <div className="hero-copy"><span className="eyebrow"><i /> KOMUNITAS BOUNTY HUNTER</span><h1>Temukan jejak.<br/><em>Dapatkan reward.</em></h1><p>Platform kolaborasi untuk membantu menemukan target, memverifikasi hasil, dan mengelola reward dengan transparan.</p><div className="hero-stats"><div><b>{home?.stats?.active_bounties ?? '—'}</b><span>Bounty aktif</span></div><div><b>{home?.stats?.total_hunters ?? '—'}</b><span>Hunter berhasil</span></div><div><b>{rupiah(10000)}</b><span>Reward mulai dari</span></div></div></div>
      <div className="auth-card"><div className="card-kicker">{mode === 'login' ? 'SELAMAT DATANG KEMBALI' : 'GABUNG SEKARANG'}</div><h2>{mode === 'login' ? 'Masuk ke akun' : 'Buat akun hunter'}</h2><p className="muted">{mode === 'login' ? 'Lanjutkan misi dan pantau reward kamu.' : 'Daftar gratis dan mulai jelajahi bounty.'}</p>
        {error && <div className="alert error">{error}</div>}{message && <div className="alert success">{message}</div>}
        <form onSubmit={submitAuth} className="stack-form">{mode === 'register' && <label>Nama pengguna<input name="name" required minLength={3} autoComplete="username" placeholder="Nama pengguna"/></label>}<label>{mode === 'login' ? 'Email atau nama pengguna' : 'Email'}<input name={mode === 'login' ? 'login' : 'email'} required autoComplete={mode === 'login' ? 'username' : 'email'} placeholder={mode === 'login' ? 'email atau username' : 'nama@email.com'}/></label><label>Password<input name="password" type="password" required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="••••••••"/></label><button className="button primary full" disabled={busy}>{busy ? 'Memproses…' : mode === 'login' ? 'Masuk ke workspace' : 'Buat akun'}</button></form>
        <div className="switch-auth">{mode === 'login' ? 'Belum punya akun?' : 'Sudah terdaftar?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Daftar' : 'Masuk'}</button></div>
      </div>
    </section>
    <section className="below-hero" id="how"><div><span className="eyebrow">MISI YANG TERUKUR</span><h2>Semua proses, satu ruang.</h2><p>Cari target, kirim klaim, dan ikuti status verifikasi langsung dari dashboard.</p></div><div className="preview-list">{(home?.latest_bounties ?? []).map((b: Bounty, i: number) => <article className="mini-bounty" key={b.id}><span className="mini-index">0{i + 1}</span><div><b>{b.title}</b><small>{b.user?.name ?? 'Komunitas'} · Reward {rupiah(b.price)}</small></div><span className="arrow">↗</span></article>)}</div></section>
    <footer className="footer"><span>© WFD Project</span><span>Bergerak bersama, hasil lebih berarti.</span></footer>
  </main>;

  const admin = user.role?.name === 'admin';
  const visibleTabs = tabs.filter((t) => !((t.id === 'verify' || t.id === 'admin-bounties') && !admin) && !(t.id === 'withdraw' && admin));
  const list = tab === 'mine' ? myBounties : tab === 'admin-bounties' ? adminBounties : bounties;
  return <main className="workspace">
    <aside className="sidebar"><a className="brand side-brand" href="/bounties"><span className="brand-mark">W</span> WFD<span className="brand-dot">.</span></a><div className="side-label">WORKSPACE</div><nav>{visibleTabs.map((t) => <button key={t.id} className={`nav-item ${tab === t.id ? 'active' : ''}`} onClick={() => navigateToTab(t.id)}><span className="nav-icon">{t.icon}</span>{t.label}{t.id === 'verify' && home?.stats?.pending_claims > 0 && <i className="nav-count">{home.stats.pending_claims}</i>}</button>)}</nav><div className="side-bottom"><div className="user-chip"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><div><b>{user.name}</b><small>{admin ? 'Administrator' : 'Hunter'}</small></div></div><button className="logout" onClick={logout}>Keluar <span>↗</span></button></div></aside>
    <section className="main-area"><header className="workspace-head"><div><span className="breadcrumb">WFD / <b>{visibleTabs.find((t) => t.id === tab)?.label ?? 'Workspace'}</b></span><h1>{tab === 'market' ? 'Jelajahi bounty' : visibleTabs.find((t) => t.id === tab)?.label}</h1></div><div className="head-right"><div className="balance-pill"><span>Saldo reward</span><b>{rupiah(user.reward)}</b></div><span className="avatar head-avatar">{user.name.slice(0, 1).toUpperCase()}</span></div></header>
      {(error || message) && <div className={`alert inline-alert ${error ? 'error' : 'success'}`}>{error || message}<button onClick={() => { setError(''); setMessage(''); }}>×</button></div>}
      {tab === 'market' && <><div className="page-intro"><div><span className="eyebrow">TEMUKAN MISI BERIKUTNYA</span><p>Jelajahi target dan bounty dari komunitas hunter.</p></div><button className="button primary" onClick={() => { navigateToTab('mine'); setEditing({} as Bounty); }}>＋ Buat bounty</button></div><div className="toolbar"><div className="searchbox"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari judul atau nama target…"/></div><span className="results-count">{bounties.length} bounty tersedia</span></div><BountyGrid items={bounties} actionLabel="Lihat detail" onAction={(b) => setDetails(b)} onClaim={(b) => perform(() => api(`/bounties/${b.id}/claim`, { method: 'POST' }), 'Bounty berhasil diklaim. Tunggu verifikasi admin.')} /></>}
      {tab === 'mine' && <><div className="page-intro"><div><span className="eyebrow">KONTEN YANG KAMU KELOLA</span><p>Buat bounty baru atau perbarui bounty yang sudah terbit.</p></div><button className="button primary" onClick={() => setEditing({} as Bounty)}>＋ Buat bounty</button></div>{editing && <BountyForm bounty={editing.id ? editing : null} onSubmit={submitBounty} onCancel={() => setEditing(null)} busy={busy}/>}<BountyGrid items={myBounties} actionLabel="Detail" onAction={setDetails} onEdit={setEditing} onDelete={(b) => perform(() => api(`/bounties/${b.id}`, { method: 'DELETE' }), 'Bounty dihapus.')} /></>}
      {tab === 'claims' && <><div className="page-intro"><div><span className="eyebrow">PERJALANAN HUNTER</span><p>Pantau perkembangan klaim yang sudah kamu kirim.</p></div></div><ClaimList items={claims}/></>}
      {tab === 'verify' && <><div className="page-intro"><div><span className="eyebrow">PANEL ADMIN</span><p>Periksa klaim dan tentukan hasil verifikasi.</p></div><select className="select" value={claimFilter} onChange={(e) => setClaimFilter(e.target.value)}><option value="all">Semua status</option><option value="pending">Pending</option><option value="success">Success</option><option value="failed">Failed</option></select></div><ClaimList items={adminClaims} admin onApprove={(c) => perform(() => api(`/admin/claims/${c.id}/approve`, { method: 'POST' }), 'Klaim disetujui. Reward sudah ditambahkan.')} onReject={(c) => perform(() => api(`/admin/claims/${c.id}/reject`, { method: 'POST' }), 'Klaim ditolak dan bounty tersedia lagi.')}/></>}
      {tab === 'admin-bounties' && <><div className="page-intro"><div><span className="eyebrow">PANEL ADMIN</span><p>Kelola semua bounty yang dipublikasikan.</p></div></div><div className="toolbar"><div className="searchbox"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari judul atau target…"/></div><span className="results-count">{adminBounties.length} hasil</span></div><BountyGrid items={list} actionLabel="Detail" onAction={setDetails} onDelete={(b) => perform(() => api(`/admin/bounties/${b.id}`, { method: 'DELETE' }), 'Bounty dihapus permanen.')}/></>}
      {tab === 'profile' && <ProfilePanel user={user} onUpdate={(data) => perform(() => api('/profile', { method: 'PATCH', body: JSON.stringify(data) }).then(setUser), 'Profil diperbarui.')} onPassword={(data) => perform(() => api('/profile/password', { method: 'PUT', body: JSON.stringify(data) }), 'Password berhasil diperbarui.')}/>} 
      {tab === 'withdraw' && <WithdrawalPanel user={user} rows={withdrawals} onWithdraw={(amount) => perform(() => api('/withdrawals', { method: 'POST', body: JSON.stringify({ amount }) }), 'Permintaan penarikan berhasil dikirim.')}/>} 
    </section>
    {details && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setDetails(null); }}><article className="detail-modal"><button className="modal-close" onClick={() => setDetails(null)}>×</button><img src={imageUrl(details.image)} alt=""/><div className="detail-body"><span className="eyebrow">BOUNTY #{details.id}</span><h2>{details.title}</h2><p className="reward-large">{rupiah(details.price)}</p><p>{details.reason}</p><dl><div><dt>Nama target</dt><dd>{details.name}</dd></div><div><dt>Umur</dt><dd>{details.age} tahun</dd></div><div><dt>Lokasi</dt><dd>{details.address}</dd></div><div><dt>Kontak</dt><dd>{details.email} · {details.no_hp}</dd></div><div><dt>Diposting oleh</dt><dd>{details.user?.name ?? 'Hunter'}</dd></div></dl>{!admin && <button className="button primary full" onClick={() => { const current = details; setDetails(null); void perform(() => api(`/bounties/${current.id}/claim`, { method: 'POST' }), 'Bounty berhasil diklaim.'); }}>Klaim bounty →</button>}</div></article></div>}
  </main>;
}

function BountyGrid({ items, actionLabel, onAction, onClaim, onEdit, onDelete }: { items: Bounty[]; actionLabel?: string; onAction: (b: Bounty) => void; onClaim?: (b: Bounty) => void; onEdit?: (b: Bounty) => void; onDelete?: (b: Bounty) => void }) {
  if (!items.length) return <div className="empty-state"><span>⌕</span><h3>Belum ada bounty di sini</h3><p>Coba ubah pencarian atau kembali lagi nanti.</p></div>;
  return <div className="bounty-grid">{items.map((b) => <article className="bounty-card" key={b.id}><div className="bounty-image"><img src={imageUrl(b.image)} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'https://placehold.co/600x400/e9eeeb/31564a?text=WFD+Bounty'; }}/><span className={`status-chip ${b.is_claimed ? 'claimed' : 'open'}`}>{b.is_claimed ? 'Dalam proses' : 'Terbuka'}</span><span className="image-reward">{rupiah(b.price)}</span></div><div className="bounty-info"><div className="meta-line"><span>#{String(b.id).padStart(4, '0')}</span><span>oleh {b.user?.name ?? 'Kamu'}</span></div><h3>{b.title}</h3><p>{b.reason}</p><div className="target-line"><span className="target-icon">◉</span><span><small>Target</small><b>{b.name}</b></span></div><div className="card-actions">{onEdit && <button className="button secondary" onClick={() => onEdit(b)}>Edit</button>}{onDelete && <button className="button text-danger" onClick={() => onDelete(b)}>Hapus</button>}{onAction && <button className="button secondary" onClick={() => onAction(b)}>{actionLabel ?? 'Detail'} ↗</button>}{onClaim && !b.is_claimed && <button className="button primary" onClick={() => onClaim(b)}>Klaim bounty</button>}</div></div></article>)}</div>;
}
function BountyForm({ bounty, onSubmit, onCancel, busy }: { bounty: Bounty | null; onSubmit: (e: FormEvent<HTMLFormElement>) => void; onCancel: () => void; busy: boolean }) {
  return <form className="bounty-form" onSubmit={onSubmit} encType="multipart/form-data"><div className="form-head"><div><span className="eyebrow">FORM BOUNTY</span><h3>{bounty ? 'Perbarui bounty' : 'Publikasikan bounty baru'}</h3></div><button type="button" className="icon-button" onClick={onCancel}>×</button></div><div className="form-grid"><label>Judul bounty<input name="title" required defaultValue={bounty?.title}/></label><label>Nama target<input name="name" required defaultValue={bounty?.name}/></label><label>Umur<input name="age" type="number" min="1" max="120" required defaultValue={bounty?.age}/></label><label>Nomor telepon<input name="no_hp" required defaultValue={bounty?.no_hp}/></label><label>Email target<input name="email" type="email" required defaultValue={bounty?.email}/></label><label>Reward (Rp)<input name="price" type="number" min="10000" step="1000" required defaultValue={bounty?.price}/></label><label className="span-2">Alamat / lokasi<input name="address" required defaultValue={bounty?.address}/></label><label className="span-2">Deskripsi kasus<textarea name="reason" required rows={3} defaultValue={bounty?.reason}/></label><label className="span-2 file-label">Foto target<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required={!bounty} /></label></div><div className="form-actions"><button type="button" className="button secondary" onClick={onCancel}>Batal</button><button className="button primary" disabled={busy}>{busy ? 'Menyimpan…' : bounty ? 'Simpan perubahan' : 'Terbitkan bounty'}</button></div></form>;
}
function ClaimList({ items, admin = false, onApprove, onReject }: { items: Claim[]; admin?: boolean; onApprove?: (c: Claim) => void; onReject?: (c: Claim) => void }) {
  if (!items.length) return <div className="empty-state"><span>✓</span><h3>Tidak ada klaim</h3><p>Klaim akan muncul di sini saat tersedia.</p></div>;
  return <div className="claim-list">{items.map((c) => <article className="claim-row" key={c.id}><div className="claim-symbol">{c.status === 'success' ? '✓' : c.status === 'failed' ? '×' : '◷'}</div><div className="claim-main"><div className="claim-title"><b>{c.bounty?.title ?? 'Bounty sudah dihapus'}</b><span className={`pill ${c.status}`}>{c.status}</span></div><p>{admin ? `Hunter ${c.hunter?.name ?? ''} · ` : ''}Target {c.bounty?.name ?? '—'} · Reward {rupiah(c.bounty?.price ?? 0)}</p><small>#{c.id} · {admin ? c.hunter?.email : 'Klaim kamu'}</small></div>{admin && c.status === 'pending' && <div className="claim-actions"><button className="button approve" onClick={() => onApprove?.(c)}>Setujui</button><button className="button reject" onClick={() => onReject?.(c)}>Tolak</button></div>}</article>)}</div>;
}
function ProfilePanel({ user, onUpdate, onPassword }: { user: User; onUpdate: (d: any) => void; onPassword: (d: any) => void }) {
  const [profileForm, setProfileForm] = useState({ name: user.name, email: user.email });
  return <div className="panel-grid"><form className="settings-card" onSubmit={(e) => { e.preventDefault(); onUpdate(profileForm); }}><span className="eyebrow">AKUN</span><h2>Informasi profil</h2><p>Kelola nama dan email yang terhubung ke akun.</p><label>Nama pengguna<input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} required/></label><label>Email<input type="email" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} required/></label><div className="role-display"><span>Jenis akun</span><b>{user.role?.name === 'admin' ? 'Administrator' : 'Hunter'}</b></div><button className="button primary">Simpan profil</button></form><PasswordForm onSubmit={onPassword}/></div>;
}
function PasswordForm({ onSubmit }: { onSubmit: (d: any) => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState('');
  return <form className="settings-card" onSubmit={(e) => { e.preventDefault(); onSubmit({ current_password: current, new_password: next }); setCurrent(''); setNext(''); }}><span className="eyebrow">KEAMANAN</span><h2>Ubah password</h2><p>Gunakan minimal 8 karakter untuk password baru.</p><label>Password saat ini<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required/></label><label>Password baru<input type="password" minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required/></label><button className="button secondary">Perbarui password</button></form>;
}
function WithdrawalPanel({ user, rows, onWithdraw }: { user: User; rows: Withdrawal[]; onWithdraw: (amount: number) => void }) {
  const [amount, setAmount] = useState(''); const n = Number(amount || 0), tax = Math.round(n * 0.1), available = Number(user.reward) || 0;
  return <div className="withdraw-layout"><div className="withdraw-left"><div className="wallet-card"><span className="eyebrow">SALDO TERSEDIA</span><b>{rupiah(available)}</b><p>Reward dari bounty yang berhasil diverifikasi.</p></div><form className="settings-card" onSubmit={(e) => { e.preventDefault(); onWithdraw(n); setAmount(''); }}><span className="eyebrow">PENARIKAN DANA</span><h2>Ajukan penarikan</h2><p>Minimum penarikan Rp10.000. Biaya layanan 10%.</p><label>Jumlah penarikan (Rp)<input type="number" min="10000" max={available} step="1000" value={amount} onChange={(e) => setAmount(e.target.value)} required disabled={available < 10000}/></label>{n >= 10000 && <div className="withdraw-preview"><span>Jumlah penarikan <b>{rupiah(n)}</b></span><span>Pajak layanan 10% <b>− {rupiah(tax)}</b></span><span>Total diterima <b>{rupiah(n - tax)}</b></span></div>}<button className="button primary" disabled={n < 10000 || n > available}>Kirim permintaan →</button></form></div><div className="settings-card history-card"><span className="eyebrow">RIWAYAT</span><h2>Permintaan sebelumnya</h2>{rows.length ? rows.map((r) => <div className="withdraw-row" key={r.id}><div><b>{rupiah(r.amount)}</b><small>{new Date(r.created_at).toLocaleDateString('id-ID')}</small></div><span className={`pill ${r.status}`}>{r.status}</span><strong>{rupiah(r.net_amount)}</strong></div>) : <p className="muted">Belum ada permintaan penarikan.</p>}</div></div>;
}
