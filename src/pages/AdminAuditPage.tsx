import { useState } from 'react';
import { Search } from 'lucide-react';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';

export function AdminAuditPage() {
  const audit = useAppStore((s) => s.audit);
  const [query, setQuery] = useState('');
  const filtered = query.trim()
    ? audit.filter((a) => `${a.action} ${a.actorName} ${a.detail}`.toLowerCase().includes(query.trim().toLowerCase()))
    : audit;

  return (
    <LayoutShell title="সিকিউরিটি ও ডাটা অডিট লগ" subtitle="সকল সাইন-ইন, ফরম তৈরি/আপডেট/মুছা, রোল পরিবর্তন ও সিঙ্ক ইতিহাস">
      <div className="surface" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="search-wrap" style={{ maxWidth: 420 }}>
          <Search size={15} className="search-icon" />
          <input className="input" placeholder="অডিট ইভেন্ট বা ইউজার খুঁজুন…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>সময়</th>
                <th>অ্যাকশন</th>
                <th>ব্যবহারকারী</th>
                <th>বিস্তারিত</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ev) => (
                <tr key={ev.id}>
                  <td className="mono xs">{new Date(ev.at).toLocaleString('en-GB')}</td>
                  <td><span className="badge badge-accent mono">{ev.action}</span></td>
                  <td><strong>{ev.actorName}</strong> <span className="xs muted">({ev.actorRole})</span></td>
                  <td className="small">{ev.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </LayoutShell>
  );
}
