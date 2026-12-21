export default function PageSkeleton({ boot = false }) {
  if (boot) {
    return (
      <div className="rx-boot-screen" role="status" aria-live="polite">
        <div className="rx-boot-logo-wrap">
          <img src="/radhix-logo.png" alt="Radhix CRM" className="rx-boot-logo" />
          <div className="rx-boot-ring" />
        </div>
        <div className="rx-boot-title">Launching Radhix Workspace...</div>
        <div className="rx-boot-sub">Syncing your modules &amp; security session</div>
        <style>{`
          .rx-boot-screen {
            min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center;
            background: radial-gradient(circle at 20% 20%, #eef2ff 0%, #f8fafc 58%, #f1f5f9 100%);
            font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; gap: 10px;
          }
          .rx-boot-logo-wrap { position: relative; width: 72px; height: 72px; display: grid; place-items: center; margin-bottom: 6px; }
          .rx-boot-logo { width: 42px; height: 42px; object-fit: contain; border-radius: 10px; }
          .rx-boot-ring {
            position: absolute; inset: 0; border-radius: 999px;
            border: 3px solid rgba(79,70,229,0.16); border-top-color: #4f46e5;
            animation: rxSpin 0.8s linear infinite;
          }
          .rx-boot-title { font-size: 16px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
          .rx-boot-sub { font-size: 12.5px; color: #64748b; }
          [data-theme='dark'] .rx-boot-screen, .dark .rx-boot-screen { background: #020617; }
          [data-theme='dark'] .rx-boot-title, .dark .rx-boot-title { color: #f8fafc; }
          @keyframes rxSpin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    );
  }

  return (
    <div className="rx-skel-wrap" aria-label="Loading page content" role="status">
      <div className="rx-skel rx-skel-hero" />
      <div className="rx-skel-kpis">
        <div className="rx-skel rx-skel-kpi" />
        <div className="rx-skel rx-skel-kpi" />
        <div className="rx-skel rx-skel-kpi" />
        <div className="rx-skel rx-skel-kpi" />
      </div>
      <div className="rx-skel rx-skel-card" />
      <style>{`
        .rx-skel-wrap { padding: 20px 24px; max-width: 1400px; margin: 0 auto; }
        .rx-skel-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin: 18px 0; }
        .rx-skel {
          border-radius: 16px;
          background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
          background-size: 200% 100%;
          animation: rxShimmer 1.3s ease-in-out infinite;
        }
        .rx-skel-hero { height: 84px; }
        .rx-skel-kpi { height: 96px; }
        .rx-skel-card { height: 280px; }
        [data-theme='dark'] .rx-skel, .dark .rx-skel {
          background: linear-gradient(90deg, #0f172a 25%, #1e293b 50%, #0f172a 75%);
          background-size: 200% 100%;
        }
        @keyframes rxShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
      `}</style>
    </div>
  );
}
