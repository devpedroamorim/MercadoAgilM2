import type { ReactNode } from 'react'
export function Brand() { return <span className="brand"><span className="brand-mark" aria-hidden="true">M<span>·</span></span><span>Mercado<span className="brand-accent">Ágil</span></span></span> }
export function Heading({ title, description, children }: { title: string; description: string; children?: ReactNode }) { return <header className="page-heading"><div><span className="eyebrow">MERCADOÁGIL / M2</span><h1>{title}</h1><p>{description}</p></div>{children}</header> }
export function Feedback({ error, notice }: { error?: string; notice?: string }) { return <>{error && <div className="alert error" role="alert">{error}</div>}{notice && <div className="alert success" role="status">{notice}</div>}</> }
export function LoadState({ loading, error, reload }: { loading: boolean; error: string; reload: () => void }) { return <>{loading && <div role="status" className="panel empty">Carregando dados da API…</div>}{error && <div className="panel"><Feedback error={error}/><button className="btn secondary" onClick={reload}>Tentar novamente</button></div>}</> }
export function Empty({ children }: { children: ReactNode }) { return <div className="empty panel">{children}</div> }
export function Status({ status }: { status: string }) { return <span className={`status ${status}`}>{status.charAt(0).toUpperCase() + status.slice(1)}</span> }
export function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}</label> }
export function Metric({ label, value, caption }: { label: string; value: ReactNode; caption?: string }) { return <div className="metric panel"><span>{label}</span><strong>{value}</strong>{caption && <small>{caption}</small>}</div> }
