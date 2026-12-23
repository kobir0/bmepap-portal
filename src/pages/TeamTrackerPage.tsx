import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { TEAM, toBnNum } from '../data/constants';

const TOOLTIP_STYLE = {
  background: 'var(--surface-solid)',
  border: '1px solid var(--border-strong)',
  borderRadius: 10,
  color: 'var(--text)',
  fontSize: 12,
};

export function TeamTrackerPage() {
  const records = useAppStore((s) => s.records);
  const teamTarget = useAppStore((s) => s.teamTarget);
  const presence = useAppStore((s) => s.presence);
  const perMemberTarget = Math.ceil(teamTarget / TEAM.length);

  const memberStats = useMemo(
    () =>
      TEAM.map((m) => {
        const stCount = records.filter((r) => r.type === 'student' && r.collectorMember === m).length;
        const tcCount = records.filter((r) => r.type === 'teacher' && r.collectorMember === m).length;
        const total = stCount + tcCount;
        const pct = Math.min(100, Math.round((total / Math.max(1, perMemberTarget)) * 100));
        const onInfo = presence.find((p) => p.user === m);
        return { name: m, শিক্ষার্থী: stCount, শিক্ষক: tcCount, total, pct, onInfo };
      }),
    [records, perMemberTarget, presence]
  );

  const totalCollected = records.length;
  const overallPct = Math.min(100, Math.round((totalCollected / Math.max(1, teamTarget)) * 100));

  return (
    <LayoutShell title="টিম ট্র্যাকার" subtitle={`৬ জন সদস্যের সংগ্রহ অগ্রগতি ও লাইভ প্রেজেন্স (লক্ষ্যমাত্রা: ${toBnNum(teamTarget)})`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Overall Summary Progress */}
        <div className="surface" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <div>
              <div className="xs muted">মোট টিম অগ্রগতি</div>
              <div className="mono" style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary)' }}>
                {toBnNum(totalCollected)} <span className="small muted">/ {toBnNum(teamTarget)}</span>
              </div>
            </div>
            <span className="badge badge-accent mono">{toBnNum(overallPct)}% সম্পন্ন</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${overallPct}%` }} />
          </div>
        </div>

        {/* 6 Clean Member Cards (original layout, without monospace S/T range clutter) */}
        <div className="grid-3">
          {memberStats.map((m) => (
            <div key={m.name} className="surface" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`dot ${m.onInfo ? (m.onInfo.state === 'idle' ? 'dot-idle' : 'dot-on') : 'dot-off'}`} />
                  <h3 className="heading-sm">{m.name}</h3>
                </div>
                <span className={`badge mono ${m.onInfo ? 'badge-primary' : ''}`}>
                  {m.onInfo ? (m.onInfo.state === 'idle' ? 'Idle' : 'Online') : 'Offline'}
                </span>
              </div>

              <div className="mono" style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--primary)' }}>
                {toBnNum(m.total)} <span className="xs muted">/ {toBnNum(perMemberTarget)}</span>
              </div>

              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${m.pct}%` }} />
              </div>

              <div className="xs muted" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>শিক্ষার্থী: <strong>{toBnNum(m.শিক্ষার্থী)}</strong></span>
                <span>শিক্ষক: <strong>{toBnNum(m.শিক্ষক)}</strong></span>
                <span>{toBnNum(m.pct)}% সম্পন্ন</span>
              </div>
            </div>
          ))}
        </div>

        {/* Stacked Bar Chart: Member Comparison */}
        <div className="surface" style={{ padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <h2 className="heading-sm">সদস্যভিত্তিক তুলনা: শিক্ষার্থী বনাম শিক্ষক</h2>
            <span className="xs muted">মোট ফরম সংখ্যা (Stacked)</span>
          </div>
          <div style={{ height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={memberStats} margin={{ top: 8, right: 12, left: -10, bottom: 8 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="শিক্ষার্থী" stackId="a" fill="#2DD4BF" radius={[0, 0, 0, 0]} />
                <Bar dataKey="শিক্ষক" stackId="a" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </LayoutShell>
  );
}
