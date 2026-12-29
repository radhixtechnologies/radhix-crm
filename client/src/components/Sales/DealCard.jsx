import '../../styles/sales/deal-card.css';

const formatWholeINR = (val) => {
  const n = Math.round(Number(val) || 0);
  return `\u20B9${n.toLocaleString('en-IN')}`;
};

const DealCard = ({ deal, stage, stages = [], onStageChange, onClick }) => {
  const handleDragStart = (e) => {
    e.dataTransfer.setData('dealId', deal._id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const ownerName = deal.assignedTo?.user?.name || deal.owner?.name || 'Unassigned';
  const initials =
    ownerName === 'Unassigned'
      ? 'U'
      : ownerName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);

  const probability = Math.min(100, Math.max(0, Number(deal.probability) || 0));
  const currentStage = deal.stage || stage?.id || 'new-deal';
  const accentColor = stage?.color || '#6366f1';

  return (
    <div
      className="deal-card"
      onClick={onClick}
      draggable
      onDragStart={handleDragStart}
      style={{ '--card-accent': accentColor }}
    >
      <h4 className="deal-card-title">{deal.title || deal.name || 'Untitled Deal'}</h4>

      {deal.client?.name && (
        <div className="deal-card-company">{deal.client.name}</div>
      )}

      <div className="deal-card-amount-row">
        <span className="deal-card-value">{formatWholeINR(deal.value)}</span>
        <span className="probability-percentage">{probability}%</span>
      </div>

      <div className="probability-bar">
        <div
          className="probability-fill"
          style={{ width: `${probability}%`, background: accentColor }}
        />
      </div>

      <div className="deal-card-footer">
        <div className="deal-card-owner" title={ownerName}>
          <div className="owner-avatar">{initials}</div>
          <span className="owner-name">{ownerName}</span>
        </div>

        {stages.length > 0 && onStageChange && (
          <select
            className="deal-stage-select"
            aria-label="Move deal stage"
            value={currentStage}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onStageChange(e.target.value, deal._id);
            }}
          >
            {stages.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
};

export default DealCard;
