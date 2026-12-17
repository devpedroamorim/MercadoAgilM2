import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

export function ConfirmDialog({ title, description, children, label, danger = false, onClose, onConfirm }: {
  title: string; description: string; children?: ReactNode; label: string; danger?: boolean; onClose: () => void; onConfirm: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId(); const descriptionId = useId()
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => { if (dialog?.open) dialog.close() } }, [])
  return <dialog ref={ref} className="confirm-dialog" aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="dialog-content">
      <span className={`dialog-icon ${danger ? 'destructive' : ''}`} aria-hidden="true">{danger ? '!' : '✓'}</span>
      <h2 id={titleId}>{title}</h2><p id={descriptionId}>{description}</p>
      {children}
      <div className="dialog-actions"><button type="button" className="btn secondary" autoFocus onClick={onClose}>Voltar</button><button type="button" className={`btn ${danger ? 'danger' : 'primary'}`} onClick={() => { onClose(); onConfirm() }}>{label}</button></div>
    </div>
  </dialog>
}
