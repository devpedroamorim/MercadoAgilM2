import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Heading,
  Metric,
  Field,
  Feedback,
  LoadState,
  Empty,
} from '../components/UI'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { market, loadDashboard } from '../services/market'
import { money, number, dateTime, useAction, useResource } from '../utils/ui'
import type { CouponType } from '../types/market'
function Bars({
  rows,
  currency = true,
}: {
  rows: { name: string; value: number }[]
  currency?: boolean
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return rows.length ? (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar-row" key={r.name}>
          <div>
            <span>{r.name}</span>
            <strong>{currency ? money(r.value) : number(r.value)}</strong>
          </div>
          <div className="bar-track">
            <div style={{ width: `${Math.max(0, (r.value / max) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  ) : (
    <p className="muted">Sem vendas confirmadas.</p>
  )
}
export function Dashboard() {
  const source = useResource(loadDashboard)
  const d = source.data
  return (
    <>
      <Heading
        title="Visão geral"
        description="Acompanhe os resultados das vendas confirmadas."
      >
        <button className="btn secondary" onClick={source.reload}>
          Atualizar indicadores
        </button>
      </Heading>
      <LoadState {...source} />
      {d && (
        <>
          <div className="metric-grid">
            <Metric
              label="Faturamento"
              value={money(d.revenue.revenue)}
              caption="Pedidos confirmados"
            />
            <Metric
              label="Pedidos confirmados"
              value={number(d.revenue.order_count)}
            />
            <Metric
              label="Ticket médio"
              value={money(d.revenue.average_ticket)}
            />
            <Metric
              label="Repasses líquidos"
              value={money(d.payouts.reduce((sum, r) => sum + r.net_value, 0))}
              caption="Comissões já descontadas"
            />
          </div>
          <div className="dashboard-grid">
            <section className="panel">
              <h2>Vendas por categoria</h2>
              <p className="muted">Receita bruta antes dos descontos.</p>
              <Bars
                rows={d.categories.map((c) => ({
                  name: c.category_name,
                  value: c.revenue,
                }))}
              />
            </section>
            <section className="panel">
              <h2>Top 3 produtos</h2>
              <p className="muted">Quantidade vendida.</p>
              <Bars
                currency={false}
                rows={d.top.map((p) => ({
                  name: `${p.name} (#${p.product_id})`,
                  value: p.quantity_sold,
                }))}
              />
            </section>
          </div>
          <section className="panel table-wrap">
            <h2>Repasses aos vendedores</h2>
            {d.payouts.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Loja</th>
                    <th>Bruto</th>
                    <th>Comissão</th>
                    <th>Repasse líquido</th>
                  </tr>
                </thead>
                <tbody>
                  {d.payouts.map((r) => (
                    <tr key={r.seller_id}>
                      <td>{r.store_name}</td>
                      <td>{money(r.gross_value)}</td>
                      <td>{money(r.commission)}</td>
                      <td>
                        <strong>{money(r.net_value)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">Sem repasses calculados.</p>
            )}
          </section>
        </>
      )}
    </>
  )
}
const initial = {
  code: '',
  type: 'percentual' as CouponType,
  value: '',
  expires: '',
  minimum: '0',
  cumulative: false,
}
export function Coupons() {
  const source = useResource(market.coupons)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const next = source.data?.reduce((earliest, coupon) => {
      const expiry = Date.parse(coupon.expires_at)
      return expiry > now ? Math.min(earliest, expiry) : earliest
    }, Infinity)
    if (!next || !Number.isFinite(next)) return
    // Reavaliar apenas na próxima validade, respeitando o limite do temporizador.
    const delay = Math.max(0, Math.min(next - Date.now(), 2_147_483_647))
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [source.data, now])
  const action = useAction()
  const [draft, setDraft] = useState(initial)
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState<{ id: number; code: string } | null>(
    null,
  )
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const result = await action.run(async () => {
      const expires = new Date(draft.expires)
      if (
        !Number.isFinite(expires.getTime()) ||
        expires.getTime() <= Date.now()
      )
        throw new Error('Informe uma validade futura.')
      return market.createCoupon({
        code: draft.code.trim().toUpperCase(),
        type: draft.type,
        value: draft.type === 'frete' ? 0 : Number(draft.value),
        expires_at: expires.toISOString(),
        minimum_value: Number(draft.minimum),
        cumulative: draft.cumulative,
      })
    }, 'Cupom cadastrado.')
    if (result) {
      setDraft(initial)
      setOpen(false)
      source.reload()
    }
  }
  async function remove(id: number) {
    const result = await action.run(
      () => market.deleteCoupon(id),
      'Cupom excluído.',
    )
    if (result) source.reload()
  }
  return (
    <>
      <Heading
        title="Gerenciamento de cupons"
        description="Crie descontos e consulte os cupons cadastrados."
      >
        <button className="btn primary" onClick={() => setOpen(true)}>
          + Novo cupom
        </button>
      </Heading>
      <Feedback error={action.error} notice={action.notice} />
      {open && (
        <form className="panel form-stack" onSubmit={save}>
          <h2>Novo cupom</h2>
          <div className="form-grid">
            <Field label="Código">
              <input
                required
                minLength={3}
                maxLength={255}
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              />
            </Field>
            <Field label="Tipo">
              <select
                value={draft.type}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    type: e.target.value as CouponType,
                    value: '',
                  })
                }
              >
                <option value="percentual">Percentual</option>
                <option value="fixo">Fixo</option>
                <option value="frete">Frete grátis</option>
              </select>
            </Field>
            <Field
              label={
                draft.type === 'percentual' ? 'Desconto (%)' : 'Valor (R$)'
              }
            >
              <input
                required={draft.type !== 'frete'}
                disabled={draft.type === 'frete'}
                type="number"
                step="0.01"
                min="0"
                max={draft.type === 'percentual' ? 100 : 9999999999.99}
                value={draft.type === 'frete' ? '0' : draft.value}
                onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              />
            </Field>
            <Field label="Subtotal mínimo (R$)">
              <input
                required
                type="number"
                min="0"
                max="9999999999.99"
                step="0.01"
                value={draft.minimum}
                onChange={(e) =>
                  setDraft({ ...draft, minimum: e.target.value })
                }
              />
            </Field>
            <Field label="Validade (horário local)">
              <input
                required
                type="datetime-local"
                value={draft.expires}
                onChange={(e) =>
                  setDraft({ ...draft, expires: e.target.value })
                }
              />
            </Field>
            <label className="check-field">
              <input
                type="checkbox"
                checked={draft.cumulative}
                onChange={(e) =>
                  setDraft({ ...draft, cumulative: e.target.checked })
                }
              />{' '}
              Cumulativo
            </label>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={action.busy}>
              Cadastrar cupom
            </button>
            <button
              className="btn secondary"
              type="button"
              disabled={action.busy}
              onClick={() => setOpen(false)}
            >
              Fechar
            </button>
          </div>
        </form>
      )}
      <button className="btn secondary" onClick={source.reload}>
        Atualizar cupons
      </button>
      <LoadState {...source} />
      {source.data &&
        (source.data.length ? (
          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Desconto</th>
                  <th>Mínimo</th>
                  <th>Validade</th>
                  <th>Cumulativo</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {source.data.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.code}</strong>
                    </td>
                    <td>
                      {c.type === 'frete'
                        ? 'Frete grátis'
                        : c.type === 'percentual'
                          ? `${c.value}%`
                          : money(c.value)}
                    </td>
                    <td>{money(c.minimum_value)}</td>
                    <td>
                      {dateTime(c.expires_at)}
                      <small>
                        {new Date(c.expires_at).getTime() <= now
                          ? 'Expirado'
                          : 'Válido'}
                      </small>
                    </td>
                    <td>{c.cumulative ? 'Sim' : 'Não'}</td>
                    <td>
                      <button
                        className="btn danger small"
                        disabled={action.busy}
                        onClick={() => setRemoving({ id: c.id, code: c.code })}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Nenhum cupom cadastrado.</Empty>
        ))}
      {removing && (
        <ConfirmDialog
          title="Excluir cupom?"
          description={`O cupom ${removing.code} será removido se não estiver vinculado a pedidos.`}
          label="Excluir cupom"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={() => void remove(removing.id)}
        />
      )}
    </>
  )
}
