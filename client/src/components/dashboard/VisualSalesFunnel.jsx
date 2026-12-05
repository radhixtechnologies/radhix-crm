import { useState } from 'react';
import {
  FiFilter,
  FiTrendingUp,
  FiClock,
  FiArrowDown,
  FiDollarSign,
  FiCheckCircle,
} from 'react-icons/fi';
import { formatCurrency } from '../../utils/format';
import './VisualSalesFunnel.css';

const DEFAULT_STAGES = [
  {
    id: 'stage-1',
    name: '1. Lead Inquiries (Top of Funnel)',
    count: 480,
    value: 14500000,
    conversionRate: 100,
    dropRate: 0,
    avgDays: '0.5 Days',
    colorGradient: 'linear-gradient(90deg, #6366f1 0%, #818cf8 100%)',
    widthPercent: 100,
  },
  {
    id: 'stage-2',
    name: '2. Contacted & Engaged',
    count: 384,
    value: 11600000,
    conversionRate: 80,
    dropRate: 20,
    avgDays: '1.4 Days',
    colorGradient: 'linear-gradient(90deg, #4f46e5 0%, #6366f1 100%)',
    widthPercent: 82,
  },
  {
    id: 'stage-3',
    name: '3. Qualified Opportunities',
    count: 220,
    value: 7800000,
    conversionRate: 46,
    dropRate: 34,
    avgDays: '3.1 Days',
    colorGradient: 'linear-gradient(90deg, #7c3aed 0%, #a855f7 100%)',
    widthPercent: 62,
  },
  {
    id: 'stage-4',
    name: '4. Proposal & Quotation Presented',
    count: 118,
    value: 4800000,
    conversionRate: 25,
    dropRate: 21,
    avgDays: '4.6 Days',
    colorGradient: 'linear-gradient(90deg, #0d9488 0%, #14b8a6 100%)',
    widthPercent: 44,
  },
  {
    id: 'stage-5',
    name: '5. Deals Closed - Won Revenue',
    count: 72,
    value: 3250000,
    conversionRate: 15,
    dropRate: 10,
    avgDays: '12.8 Days Total',
    colorGradient: 'linear-gradient(90deg, #059669 0%, #10b981 100%)',
    widthPercent: 28,
  },
];

const VisualSalesFunnel = ({
  stages = [],
  avgCycleDays = 0,
  overallWinRateProp = null,
  bookedRevenueProp = null,
}) => {
  const [selectedStage, setSelectedStage] = useState(null);
  const activeStages = Array.isArray(stages) ? stages : [];
  const totalDealsInFunnel = activeStages.reduce((sum, stg) => sum + (stg.count || 0), 0);
  const lastStage = activeStages[activeStages.length - 1];
  const totalWonValue = bookedRevenueProp ?? lastStage?.value ?? 0;
  const overallWinRate = overallWinRateProp ?? lastStage?.conversionRate ?? 0;
  const fastestActiveStage = activeStages.find((s) => (s.count || 0) > 0);
  const largestDropStage = activeStages.reduce(
    (best, stg) => ((stg.dropRate || 0) > (best?.dropRate || 0) ? stg : best),
    null
  );

  return (
    <div className="sales-funnel-card card">
      {/* Header */}
      <div className="funnel-header">
        <div className="funnel-title-group">
          <div className="funnel-icon-box">
            <FiFilter />
          </div>
          <div>
            <h3>Interactive Sales Pipeline Funnel</h3>
            <p>Stage conversion velocity, drop-off analytics &amp; revenue forecast</p>
          </div>
        </div>

        <div className="funnel-header-kpis">
          <div className="funnel-kpi-pill">
            <FiCheckCircle color="#10b981" />
            <span>Overall Win Rate: <strong>{overallWinRate}%</strong></span>
          </div>
          <div className="funnel-kpi-pill">
            <FiDollarSign color="#6366f1" />
            <span>Booked Revenue: <strong>{formatCurrency(totalWonValue, 'INR')}</strong></span>
          </div>
          <div className="funnel-kpi-pill">
            <FiClock color="#f59e0b" />
            <span>Avg Cycle: <strong>{avgCycleDays > 0 ? `${avgCycleDays} Days` : '—'}</strong></span>
          </div>
        </div>
      </div>

      {/* 3D TAPERED FUNNEL VISUALIZATION */}
      <div className="funnel-stages-container">
        {totalDealsInFunnel === 0 ? (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
            No pipeline deals found for this view yet. Create deals or move deals through stages to view funnel metrics.
          </div>
        ) : (
          activeStages.map((stg) => {
          const isSelected = selectedStage?.id === stg.id;
          return (
            <div
              key={stg.id}
              className={`funnel-stage-row ${isSelected ? 'active' : ''}`}
              onMouseEnter={() => setSelectedStage(stg)}
              onMouseLeave={() => setSelectedStage(null)}
            >
              {/* Tapered Funnel Bar */}
              <div className="funnel-bar-track">
                <div
                  className="funnel-bar-fill"
                  style={{
                    width: `${stg.widthPercent}%`,
                    background: stg.colorGradient,
                  }}
                >
                  <div className="bar-glow-highlight"></div>
                  <div className="bar-content">
                    <span className="stage-name-text">{stg.name}</span>
                    <span className="stage-count-badge">{stg.count} Deals</span>
                  </div>
                </div>
              </div>

              {/* Stage Metrics Info */}
              <div className="stage-meta-strip">
                <div className="meta-val-box">
                  <span className="meta-num">{formatCurrency(stg.value, 'INR')}</span>
                  <span className="meta-label">Pipeline Value</span>
                </div>

                <div className="meta-val-box">
                  <span className="meta-num conversion">{stg.conversionRate}%</span>
                  <span className="meta-label">Conversion Rate</span>
                </div>

                {stg.dropRate > 0 && (
                  <div className="meta-val-box drop">
                    <span className="meta-num drop-text">
                      <FiArrowDown size={12} /> {stg.dropRate}%
                    </span>
                    <span className="meta-label">Stage Drop-off</span>
                  </div>
                )}

                <div className="meta-val-box">
                  <span className="meta-num"><FiClock size={12} /> {stg.avgDays}</span>
                  <span className="meta-label">Velocity</span>
                </div>
              </div>
            </div>
          );
        })
        )}
      </div>

      {/* Funnel Footnote & Insights */}
      <div className="funnel-insights-bar">
        <div className="insight-item">
          <FiTrendingUp color="#10b981" />
          <span>
            <strong>Leading Active Stage:</strong>{' '}
            {fastestActiveStage ? `${fastestActiveStage.name} (${fastestActiveStage.count} Deals)` : 'No active deals yet'}
          </span>
        </div>
        <div className="insight-item">
          <FiFilter color="#f59e0b" />
          <span>
            <strong>Stage Conversion:</strong>{' '}
            {largestDropStage && largestDropStage.dropRate > 0
              ? `${largestDropStage.dropRate}% drop before ${largestDropStage.name}`
              : 'Move deals across pipeline stages to track conversion drop-off'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default VisualSalesFunnel;

