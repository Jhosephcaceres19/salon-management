import { Activity, Search } from "lucide-react";
import { currency } from "../../../shared/lib/currency";
import type {
  Employee,
  SalonService,
  ServiceRecord,
} from "../../../shared/types/salon";

type ManagementKind = "employees" | "services" | "records";
type Props = {
  kind: ManagementKind;
  rows: Array<Employee | SalonService | ServiceRecord>;
};

export default function ManagementTable({ kind, rows }: Props) {
  return (
    <div className="panel table-panel">
      <div className="table-toolbar">
        <span>{rows.length} registros</span>
        <button className="select-button">
          <Search size={15} /> Buscar
        </button>
      </div>
      {rows.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">
            <Activity size={22} />
          </span>
          <b>No hay registros para mostrar</b>
          <p>Cuando agregues información, aparecerá en esta lista.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {kind === "employees" && (
                  <>
                    <th>TRABAJADOR</th>
                    <th>ESPECIALIDAD</th>
                    <th>COMISIÓN</th>
                    <th>ESTADO</th>
                  </>
                )}
                {kind === "services" && (
                  <>
                    <th>SERVICIO</th>
                    <th>DESCRIPCIÓN</th>
                    <th>PRECIO SUGERIDO</th>
                    <th>ESTADO</th>
                  </>
                )}
                {kind === "records" && (
                  <>
                    <th>TRABAJADOR</th>
                    <th>SERVICIO</th>
                    <th>FECHA</th>
                    <th>IMPORTE</th>
                    <th>COMISIÓN</th>
                    <th>ESTADO</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                if (kind === "employees") {
                  const employee = row as Employee;
                  return (
                    <tr key={employee.id}>
                      <td>
                        <b>{employee.full_name}</b>
                        <small>{employee.phone ?? "—"}</small>
                      </td>
                      <td>{employee.specialty ?? "—"}</td>
                      <td>{employee.commission_percent ?? "—"}%</td>
                      <td>
                        <span
                          className={`status ${employee.is_active ? "active" : ""}`}
                        >
                          {employee.is_active ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                    </tr>
                  );
                }
                if (kind === "services") {
                  const service = row as SalonService;
                  return (
                    <tr key={service.id}>
                      <td>
                        <b>{service.name}</b>
                      </td>
                      <td>{service.description ?? "—"}</td>
                      <td>{currency(service.suggested_price)}</td>
                      <td>
                        <span
                          className={`status ${service.is_active ? "active" : ""}`}
                        >
                          {service.is_active ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                    </tr>
                  );
                }
                const record = row as ServiceRecord;
                return (
                  <tr key={record.id ?? index}>
                    <td>{record.full_name}</td>
                    <td>{record.service_name_snapshot}</td>
                    <td>
                      {new Date(record.performed_at).toLocaleDateString(
                        "es-BO",
                      )}
                    </td>
                    <td>{currency(record.amount_charged)}</td>
                    <td>{currency(record.worker_commission)}</td>
                    <td>{record.status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
