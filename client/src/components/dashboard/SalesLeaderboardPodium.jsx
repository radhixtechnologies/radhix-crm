import { useState } from 'react';
import { FiAward, FiTrendingUp, FiTarget, FiZap } from 'react-icons/fi';
import { triggerConfetti } from '../../utils/confetti';
import { formatCurrency } from '../../utils/format';
import './SalesLeaderboardPodium.css';

const getInitials = (name = '') =>
  String(name || 'SR')
    .trim()
    .split(/\s+/)
    .map((part) => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'SR';

const SalesLeaderboardPodium = ({ leaders = [], teamTarget = 0 }) => {
  const [timeframe, setTimeframe] = useState('monthly'); // 'monthly' | 'quarterly'

  const safeLeaders = Array.isArray(leaders) ? leaders : [];
  const totalClosed = safeLeaders.reduce((sum, l) => sum + (Number(l.revenue) || 0), 0);
  const effectiveTarget = Number(teamTarget) > 0 ? Number(teamTarget) : totalClosed;
  const targetPercent = effectiveTarget > 0 ? Math.min(100, Math.round((totalClosed / effectiveTarget) * 100)) : 0;

  if (safeLeaders.length === 0) {
    return (
      <div className="leaderboard-podium-card card">
        <div className="lb-header">
          <div className="lb-title-group">
            <div className="lb-header-icon">
              <FiAward />
            </div>
            <div>
              <h3>Sales Leaderboard</h3>
              <p>Live closed-won deal revenue attribution for your sales team</p>
            </div>
          </div>
        </div>
        <div style={{ padding: '24px 16px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
          No closed-won deals attributed to sales team members yet.
        </div>
      </div>
    );
  }

  const top1 = safeLeaders.find(l => l.rank === 1) || safeLeaders[0];
  const top2 = safeLeaders.find(l => l.rank === 2) || safeLeaders[1];
  const top3 = safeLeaders.find(l => l.rank === 3) || safeLeaders[2];
  const runnersUp = safeLeaders.filter((l, idx) => (l.rank ? l.rank > 3 : idx >= 3));

  const handleCelebrate = () => {
    triggerConfetti({ particleCount: 150 });
  };

  return (
    <div className="leaderboard-podium-card card">
      {/* Header */}
      <div className="lb-header">
        <div className="lb-title-group">
          <div className="lb-header-icon">
            <FiAward />
          </div>
          <div>
            <h3>Sales Champions &amp; Gamification Leaderboard</h3>
            <p>Live revenue performance, quota velocity, and top closer rankings</p>
          </div>
        </div>

        <div className="lb-header-actions">
          <div className="lb-time-pills">
            <button
              className={`time-pill ${timeframe === 'monthly' ? 'active' : ''}`}
              onClick={() => setTimeframe('monthly')}
            >
              This Month
            </button>
            <button
              className={`time-pill ${timeframe === 'quarterly' ? 'active' : ''}`}
              onClick={() => setTimeframe('quarterly')}
            >
              This Quarter
            </button>
          </div>
          <button className="btn-celebrate-cheer" onClick={handleCelebrate} title="Blast celebratory confetti!">
            🎉 Celebrate
          </button>
        </div>
      </div>

      <div className="lb-grid-layout">
        {/* LEFT: 3D-STYLE PODIUM DISPLAY */}
        <div className="lb-podium-section">
          <div className="podium-container">
            {/* Rank 2 (Silver) */}
            {top2 && (
              <div className="podium-pillar-col rank-2">
                <div className="podium-avatar-wrapper silver">
                  <span className="medal-badge">🥈</span>
                  <div className="avatar-disc">
                    {getInitials(top2.name)}
                  </div>
                </div>
                <div className="podium-name">{top2.name}</div>
                <div className="podium-metric">{formatCurrency(top2.revenue, 'INR')}</div>
                <div className="podium-deals">{top2.dealsClosed} deals</div>
                <div className="podium-pillar pillar-2">
                  <span className="pillar-rank-num">2</span>
                </div>
              </div>
            )}

            {/* Rank 1 (Gold) - Elevated in Center */}
            {top1 && (
              <div className="podium-pillar-col rank-1">
                <div className="crown-icon">👑</div>
                <div className="podium-avatar-wrapper gold">
                  <span className="medal-badge">🥇</span>
                  <div className="avatar-disc">
                    {getInitials(top1.name)}
                  </div>
                </div>
                <div className="podium-name winner">{top1.name}</div>
                <div className="podium-metric gold-text">{formatCurrency(top1.revenue, 'INR')}</div>
                <div className="podium-deals gold-deals">{top1.dealsClosed} deals{top1.targetAchievement ? ` • ${top1.targetAchievement}%` : ''}</div>
                <div className="podium-pillar pillar-1">
                  <span className="pillar-rank-num">1</span>
                </div>
              </div>
            )}

            {/* Rank 3 (Bronze) */}
            {top3 && (
              <div className="podium-pillar-col rank-3">
                <div className="podium-avatar-wrapper bronze">
                  <span className="medal-badge">🥉</span>
                  <div className="avatar-disc">
                    {getInitials(top3.name)}
                  </div>
                </div>
                <div className="podium-name">{top3.name}</div>
                <div className="podium-metric">{formatCurrency(top3.revenue, 'INR')}</div>
                <div className="podium-deals">{top3.dealsClosed} deals</div>
                <div className="podium-pillar pillar-3">
                  <span className="pillar-rank-num">3</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: TEAM TARGET RING + RUNNERS UP */}
        <div className="lb-metrics-section">
          {/* Circular Target Progress */}
          <div className="team-quota-box">
            <div className="quota-ring-wrapper">
              <svg viewBox="0 0 100 100" className="circular-chart">
                <path
                  className="circle-bg"
                  d="M18 2.0845
                    a 15.9155 15.9155 0 0 1 0 31.831
                    a 15.9155 15.9155 0 0 1 0 -31.831"
                  strokeWidth="3.5"
                  stroke="#e2e8f0"
                  fill="none"
                />
                <path
                  className="circle-fill"
                  strokeDasharray={`${targetPercent}, 100`}
                  d="M18 2.0845
                    a 15.9155 15.9155 0 0 1 0 31.831
                    a 15.9155 15.9155 0 0 1 0 -31.831"
                  strokeWidth="3.5"
                  stroke="var(--primary-color, #6366f1)"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
              <div className="quota-percent-center">
                <strong>{targetPercent}%</strong>
                <small>{Number(teamTarget) > 0 ? 'Quota' : 'Closed'}</small>
              </div>
            </div>

            <div className="quota-details">
              <div className="quota-label">
                <FiTarget /> {Number(teamTarget) > 0 ? 'Team Monthly Target' : 'Team Closed Revenue'}
              </div>
              <div className="quota-val-row">
                <span className="current-achieved">{formatCurrency(totalClosed, 'INR')}</span>
                {Number(teamTarget) > 0 && (
                  <span className="target-goal">/ {formatCurrency(teamTarget, 'INR')}</span>
                )}
              </div>
              <div className="quota-status-msg">
                <FiZap color="#10b981" /> {safeLeaders.length} active {safeLeaders.length === 1 ? 'closer' : 'closers'} with won deals
              </div>
            </div>
          </div>

          {/* Runners-up List */}
          {runnersUp.length > 0 && (
            <div className="runners-up-card">
              <h5>Top Contenders</h5>
              <div className="runners-list">
                {runnersUp.map((rep, idx) => (
                  <div key={rep.rank || idx} className="runner-row">
                    <div className="runner-left">
                      <span className="runner-rank">#{rep.rank || idx + 4}</span>
                      <div className="runner-avatar-sm">
                        {getInitials(rep.name)}
                      </div>
                      <div>
                        <div className="runner-name">{rep.name}</div>
                        <div className="runner-sub">{rep.dealsClosed} deals</div>
                      </div>
                    </div>
                    <div className="runner-right">
                      <strong>{formatCurrency(rep.revenue, 'INR')}</strong>
                      {rep.targetAchievement ? (
                        <span className="runner-target-badge">{rep.targetAchievement}%</span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SalesLeaderboardPodium;
