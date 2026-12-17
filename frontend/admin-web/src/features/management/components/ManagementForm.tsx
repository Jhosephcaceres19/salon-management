import type { FormEvent } from "react";
import type { Employee, SalonService } from "../../../shared/types/salon";

type ManagementKind = "employees" | "services" | "records";
type Props = {
  kind: ManagementKind;
  currentDateTime: string;
  busy: boolean;
  employees: Employee[];
  services: SalonService[];
  employeeId: string;
  serviceId: string;
  price: string;
  onEmployeeChange: (id: string) => void;
  onServiceChange: (id: string) => void;
  onPriceChange: (price: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

export default function ManagementForm({
  kind,
  currentDateTime,
  busy,
  employees,
  services,
  employeeId,
  serviceId,
  price,
  onEmployeeChange,
  onServiceChange,
  onPriceChange,
  onSubmit,
  onClose,
}: Props) {
  const title =
    kind === "employees"
      ? "Nuevo trabajador"
      : kind === "services"
        ? "Nuevo servicio"
        : "Registrar servicio realizado";

  return (
    <form className="panel data-form" onSubmit={onSubmit}>
      <h2>{title}</h2>
      <div className="form-grid">
        {kind === "employees" && (
          <>
            <label>
              Nombre completo
              <input name="fullName" required />
            </label>
            <label>
              Usuario
              <input name="username" minLength={3} required />
            </label>
            <label>
              Contraseña inicial
              <input type="password" name="password" minLength={10} required />
            </label>
            <label>
              Teléfono
              <input name="phone" />
            </label>
            <label>
              Especialidad
              <input name="specialty" />
            </label>
            <label>
              Comisión (%)
              <input
                name="commissionPercent"
                type="number"
                min="0"
                max="100"
                step="0.01"
                required
              />
            </label>
          </>
        )}
        {kind === "services" && (
          <>
            <label>
              Nombre del servicio
              <input name="name" required />
            </label>
            <label>
              Precio sugerido (BOB)
              <input
                name="suggestedPrice"
                inputMode="decimal"
                pattern="[0-9]+(\.[0-9]{1,2})?"
                required
              />
            </label>
            <label className="full-field">
              Descripción
              <input name="description" />
            </label>
          </>
        )}
        {kind === "records" && (
          <>
            <label>
              Trabajador
              <select
                value={employeeId}
                onChange={(event) => onEmployeeChange(event.target.value)}
                required
              >
                <option value="">Selecciona</option>
                {employees
                  .filter((employee) => employee.is_active)
                  .map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.full_name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Servicio
              <select
                value={serviceId}
                onChange={(event) => onServiceChange(event.target.value)}
                required
              >
                <option value="">Selecciona</option>
                {services
                  .filter((service) => service.is_active)
                  .map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Precio cobrado (BOB)
              <input
                value={price}
                onChange={(event) => onPriceChange(event.target.value)}
                inputMode="decimal"
                pattern="[0-9]+(\.[0-9]{1,2})?"
                required
              />
            </label>
            <label>
              Fecha y hora
              <input
                name="performedAt"
                type="datetime-local"
                defaultValue={currentDateTime}
                required
              />
            </label>
            <label>
              Forma de pago
              <select name="paymentMethod">
                <option value="CASH">Efectivo</option>
                <option value="TRANSFER">Transferencia</option>
                <option value="OTHER">Otro</option>
              </select>
            </label>
            <label>
              Observaciones
              <input name="notes" />
            </label>
          </>
        )}
      </div>
      <div className="form-actions">
        <button type="button" className="select-button" onClick={onClose}>
          Cancelar
        </button>
        <button className="primary" disabled={busy}>
          {busy ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
