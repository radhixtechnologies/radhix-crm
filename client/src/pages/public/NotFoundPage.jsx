import { Link } from 'react-router-dom';
import { FiArrowLeft, FiCompass } from 'react-icons/fi';

export default function NotFoundPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'radial-gradient(circle at 20% 20%, #eef2ff, #f8fafc 55%)', fontFamily: 'Plus Jakarta Sans, Inter, sans-serif' }}>
      <div style={{ maxWidth: 460, textAlign: 'center', background: '#fff', padding: 32, borderRadius: 22, border: '1px solid #e2e8f0', boxShadow: '0 20px 44px rgba(15,23,42,0.06)' }}>
        <FiCompass size={44} color="#4f46e5" />
        <div style={{ fontSize: 54, fontWeight: 900, color: '#0f172a', lineHeight: 1.1, marginTop: 10 }}>404</div>
        <h2 style={{ margin: '6px 0 10px', fontSize: 20 }}>Page Not Found</h2>
        <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: 14 }}>
          The page you are looking for moved or does not exist.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 18px', borderRadius: 10, background: '#4f46e5', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>
            <FiArrowLeft /> Back to Dashboard
          </Link>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 18px', borderRadius: 10, border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: 700, textDecoration: 'none' }}>
            Home Page
          </Link>
        </div>
      </div>
    </div>
  );
}
