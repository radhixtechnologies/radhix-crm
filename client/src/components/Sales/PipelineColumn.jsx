import { useState } from 'react';
import DealCard from './DealCard';
import '../../styles/sales/pipeline.css';

// Indian compact currency format (K / L / Cr) — no US M/B mixing
const formatCompactINR = (num) => {
  const n = Number(num) || 0;
  if (n >= 10000000) return `${(n / 10000000).toFixed(n >= 100000000 ? 0 : 1).replace(/\.0$/, '')}Cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(n >= 1000000 ? 1 : 1).replace(/\.0$/, '')}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toFixed(0);
};

const PipelineColumn = ({
  stage,
  stages = [],
  deals = [],
  onDragOver,
  onDrop,
  onStageChange,
  onDealClick,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
    e.dataTransfer.dropEffect = 'move';
    if (onDragOver) onDragOver(e);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const dealId = e.dataTransfer.getData('dealId');
    if (dealId && onDrop) {
      onDrop(e, dealId);
    }
  };

  const totalValue = deals.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0);

  return (
    <div
      className={`pipeline-column ${isDragging ? 'drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ '--stage-color': stage.color || '#6366f1' }}
    >
      <div className="column-header">
        <div className="column-header-top">
          <div className="column-title-wrap">
            <span className="column-stage-dot" aria-hidden="true" />
            <h3 className="column-title">{stage.name}</h3>
          </div>
          <span className="deal-count-badge">{deals.length}</span>
        </div>
        <div className="column-total">
          {'\u20B9'}{formatCompactINR(totalValue)}
        </div>
      </div>

      <div className="deals-container">
        {deals.length > 0 ? (
          deals.map((deal) => (
            <DealCard
              key={deal._id}
              deal={deal}
              stage={stage}
              stages={stages}
              onStageChange={onStageChange}
              onClick={() => onDealClick(deal._id)}
            />
          ))
        ) : (
          <div className="empty-column">
            <div className="empty-title">No deals</div>
            <div className="empty-subtitle">Drop card here or use Move</div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PipelineColumn;
