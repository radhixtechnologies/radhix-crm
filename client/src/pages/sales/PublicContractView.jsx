import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiCheckCircle, FiEdit3, FiPrinter, FiShield, FiXCircle } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import { formatCurrency, formatDate } from '../../utils/format';
import './PublicClientPortal.css';

const PublicContractView = () => {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState(null);
  const [signedByName, setSignedByName] = useState('');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await enterpriseService.getPublicContract(token);
      if (res.data?.success) setPayload(res.data.data);
      else setError('Contract unavailable.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Contract link invalid or expired.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const getPos = (e) => {
    const c = canvasRef.current;
    const r = c.getBoundingClientRect();
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: ((x - r.left) * c.width) / r.width, y: ((y - r.top) * c.height) / r.height };
  };

  const startDraw = (e) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    drawingRef.current = true;
    setHasDrawn(true);
  };

  const moveDraw = (e) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    setHasDrawn(false);
  };

  const handleRespond = async (action) => {
    if (action === 'signed' && !signedByName.trim()) {
      setStatusMsg('Please enter your full name to sign.');
      return;
    }
    try {
      setSubmitting(true);
      const signatureDataUrl = action === 'signed' && hasDrawn && canvasRef.current
        ? canvasRef.current.toDataURL('image/png')
        : '';
      const res = await enterpriseService.signPublicContract(token, {
        action,
        signedByName: signedByName.trim(),
        signatureDataUrl,
        feedback: feedback.trim(),
      });
      setStatusMsg(res.data?.message || 'Response recorded.');
      await load();
    } catch (err) {
      setStatusMsg(err?.response?.data?.message || 'Failed to submit signature.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="pcp-shell"><div className="pcp-container"><div className="pcp-card" style={{ padding: '48px', textAlign: 'center' }}>Loading agreement...</div></div></div>;
  if (error || !payload) return <div className="pcp-shell"><div className="pcp-container"><div className="pcp-card" style={{ padding: '48px', textAlign: 'center', color: '#b91c1c' }}><h2>Agreement Unavailable</h2><p>{error}</p></div></div></div>;

  const { contract, company } = payload;
  const brand = company?.branding?.companyDisplayName || company?.name || 'Provider';

  return (
    <div className="pcp-shell">
      <div className="pcp-container" style={{ maxWidth: '880px' }}>
        <header className="pcp-hero">
          <div>
            <div style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.09em', color: '#93c5fd', fontWeight: 700 }}><FiShield /> Official Digital Agreement</div>
            <h1>{contract.title}</h1>
            <div style={{ fontSize: '13px', color: '#cbd5e1' }}>#{contract.contractNumber} • {brand} • {formatCurrency(contract.value || 0, contract.currency || 'INR')}</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}><FiPrinter /> Print</button>
        </header>

        {statusMsg && <div className="pcp-card" style={{ background: '#ecfdf5', borderColor: '#86efac', color: '#047857', fontWeight: 700 }}>{statusMsg}</div>}

        <section className="pcp-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px', fontSize: '13px', color: '#475569' }}>
            <div><strong>Client:</strong> {contract.client?.company || contract.client?.name || contract.customClientName || 'Client'}</div>
            <div><strong>Start:</strong> {contract.startDate ? formatDate(contract.startDate) : '—'}</div>
            <div><strong>End:</strong> {contract.endDate ? formatDate(contract.endDate) : 'Open / Ongoing'}</div>
            <div><strong>Status:</strong> <span className={`pcp-badge ${contract.status === 'signed' ? 'ok' : 'warn'}`}>{contract.status}</span></div>
          </div>
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75, fontSize: '14px', color: '#1e293b', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '22px' }}>
            {contract.content || 'No contract clauses provided.'}
          </div>
        </section>

        {contract.status === 'signed' ? (
          <section className="pcp-card" style={{ background: '#f0fdf4', borderColor: '#86efac' }}>
            <h2 style={{ color: '#15803d', display: 'flex', alignItems: 'center', gap: '8px' }}><FiCheckCircle /> Digitally Signed &amp; Accepted</h2>
            <p>Signed by <strong>{contract.clientSignature?.signedByName}</strong> on {contract.clientSignature?.signedAt ? new Date(contract.clientSignature.signedAt).toLocaleString('en-IN') : ''}</p>
            {contract.clientSignature?.signatureDataUrl && (
              <img src={contract.clientSignature.signatureDataUrl} alt="Client signature" style={{ maxHeight: '90px', background: '#fff', padding: '6px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            )}
          </section>
        ) : (
          <section className="pcp-card">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FiEdit3 color="#2563eb" /> Review &amp; Sign Digitally</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '520px' }}>
              <input className="pcp-input" placeholder="Authorized Signatory Full Name *" value={signedByName} onChange={(e) => setSignedByName(e.target.value)} />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                  <strong>Draw Signature (Optional)</strong>
                  <button type="button" style={{ border: 'none', background: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer' }} onClick={clearCanvas}>Clear</button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={480}
                  height={140}
                  style={{ width: '100%', border: '1.5px dashed #94a3b8', borderRadius: '10px', background: '#fff', touchAction: 'none' }}
                  onMouseDown={startDraw}
                  onMouseMove={moveDraw}
                  onMouseUp={() => { drawingRef.current = false; }}
                  onMouseLeave={() => { drawingRef.current = false; }}
                  onTouchStart={startDraw}
                  onTouchMove={moveDraw}
                  onTouchEnd={() => { drawingRef.current = false; }}
                />
              </div>
              <textarea className="pcp-textarea" rows={2} placeholder="Comments or requested changes (optional)" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" disabled={submitting} onClick={() => handleRespond('signed')}><FiCheckCircle /> {submitting ? 'Signing...' : 'Accept & Sign Agreement'}</button>
                <button type="button" className="btn btn-outline" disabled={submitting} onClick={() => handleRespond('declined')}><FiXCircle /> Request Revision</button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default PublicContractView;
