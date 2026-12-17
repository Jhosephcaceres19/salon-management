import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import AppShell from "../../shared/layout/AppShell";
import { api } from "../../services/api";
import { currency } from "../../shared/lib/currency";
import type { Employee, Settlement } from "../../shared/types/salon";

export default function SettlementsPage() {
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<Settlement[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () =>
    api
      .get("/admin/settlements")
      .then((r) => setRows(r.data.data as Settlement[]))
      .catch(() => setError("No se pudieron cargar las liquidaciones."));
  useEffect(() => {
    void load();
    void api
      .get("/admin/employees")
      .then((r) => setEmployees(r.data.data as Employee[]));
  }, []);
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/admin/settlements", {
        employeeId,
        periodStart: start,
        periodEnd: end,
      });
      await load();
    } catch {
      setError(
        "No hay comisiones pendientes en ese período o los datos son inválidos.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function pay(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await api.post(`/admin/settlements/${id}/payments`, {
        amount: f.get("amount"),
        paymentMethod: f.get("paymentMethod"),
      });
      setPaying("");
      await load();
    } catch {
      setError("No se pudo registrar el pago. Verifica el saldo pendiente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppShell>
      <section className="page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">PAGOS Y COMISIONES</p>
            <h1>Liquidaciones</h1>
            <p className="muted">
              Crea períodos de pago y registra los abonos al equipo.
            </p>
          </div>
        </div>
        {error && <div className="notice">{error}</div>}
        <form className="panel settlement-form" onSubmit={create}>
          <label>
            Trabajador
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              required
            >
              <option value="">Selecciona trabajador</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Desde
            <input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            Crear liquidación
          </button>
        </form>
        <div className="settlement-list">
          {rows.map((row) => (
            <article className="panel settlement-card" key={row.id}>
              <div>
                <b>{row.full_name}</b>
                <small>
                  {row.period_start} — {row.period_end}
                </small>
                <span
                  className={`status ${row.status === "PAID" ? "active" : ""}`}
                >
                  {row.status === "PAID"
                    ? "Pagada"
                    : row.status === "PARTIAL"
                      ? "Parcial"
                      : "Pendiente"}
                </span>
              </div>
              <div>
                <small>Comisión acumulada</small>
                <b>{currency(row.commission_total)}</b>
              </div>
              <div>
                <small>Pagado</small>
                <b>{currency(row.amount_paid)}</b>
              </div>
              {row.status !== "PAID" && (
                <button
                  className="select-button"
                  onClick={() => setPaying(paying === row.id ? "" : row.id)}
                >
                  Registrar pago
                </button>
              )}
              {paying === row.id && (
                <form
                  className="pay-form"
                  onSubmit={(e) => void pay(e, row.id)}
                >
                  <input
                    name="amount"
                    inputMode="decimal"
                    pattern="[0-9]+(\.[0-9]{1,2})?"
                    placeholder="Monto"
                    required
                  />
                  <select name="paymentMethod">
                    <option value="CASH">Efectivo</option>
                    <option value="TRANSFER">Transferencia</option>
                    <option value="OTHER">Otro</option>
                  </select>
                  <button className="primary" disabled={busy}>
                    Guardar pago
                  </button>
                </form>
              )}
            </article>
          ))}
          {rows.length === 0 && (
            <div className="panel empty-state">
              <b>Aún no hay liquidaciones</b>
              <p>Crea una liquidación para registrar el período de pago.</p>
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
