import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../../services/api";
import AppShell from "../../shared/layout/AppShell";
import type {
  Employee,
  SalonService,
  ServiceRecord,
} from "../../shared/types/salon";
import ManagementForm from "./components/ManagementForm";
import ManagementTable from "./components/ManagementTable";

type ManagementKind = "employees" | "services" | "records";
type Props = { kind: ManagementKind };

export default function ManagementPage({ kind }: Props) {
  const [currentDateTime] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [rows, setRows] = useState<
    Array<Employee | SalonService | ServiceRecord>
  >([]);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [services, setServices] = useState<SalonService[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [price, setPrice] = useState("");
  const path =
    kind === "employees"
      ? "/admin/employees"
      : kind === "services"
        ? "/admin/services"
        : "/admin/service-records";
  const title =
    kind === "employees"
      ? "Trabajadores"
      : kind === "services"
        ? "Servicios"
        : "Servicios realizados";
  const load = useCallback(async () => {
    try {
      const result = await api.get(path);
      setRows(
        result.data.data as Array<Employee | SalonService | ServiceRecord>,
      );
    } catch {
      setError("No se pudo cargar la información desde el servidor local.");
    }
  }, [path]);

  useEffect(() => {
    void api
      .get(path)
      .then((result) =>
        setRows(
          result.data.data as Array<Employee | SalonService | ServiceRecord>,
        ),
      )
      .catch(() =>
        setError("No se pudo cargar la información desde el servidor local."),
      );
    if (kind === "records") {
      void api
        .get("/admin/employees")
        .then((result) => setEmployees(result.data.data as Employee[]));
      void api
        .get("/admin/services")
        .then((result) => setServices(result.data.data as SalonService[]));
    }
  }, [kind, path]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      if (kind === "employees")
        await api.post(path, {
          username: form.get("username"),
          password: form.get("password"),
          fullName: form.get("fullName"),
          phone: form.get("phone") || undefined,
          specialty: form.get("specialty") || undefined,
          commissionPercent: Number(form.get("commissionPercent")),
        });
      else if (kind === "services")
        await api.post(path, {
          name: form.get("name"),
          description: form.get("description") || undefined,
          suggestedPrice: form.get("suggestedPrice"),
        });
      else
        await api.post(path, {
          employeeId,
          serviceId,
          amountCharged: price,
          paymentMethod: form.get("paymentMethod"),
          performedAt: new Date(String(form.get("performedAt"))).toISOString(),
          notes: form.get("notes") || undefined,
        });
      setShowForm(false);
      await load();
    } catch {
      setError("No se pudo guardar. Revisa los datos e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  const action =
    kind === "records"
      ? "Registrar servicio"
      : `Agregar ${kind === "employees" ? "trabajador" : "servicio"}`;
  return (
    <AppShell>
      <section className="page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">GESTIÓN DEL SALÓN</p>
            <h1>{title}</h1>
            <p className="muted">Administra la información de tu negocio.</p>
          </div>
          <button
            className="primary"
            onClick={() => setShowForm((value) => !value)}
          >
            {showForm ? "Cerrar" : `+ ${action}`}
          </button>
        </div>
        {error && <div className="notice">{error}</div>}
        {showForm && (
          <ManagementForm
            kind={kind}
            currentDateTime={currentDateTime}
            busy={busy}
            employees={employees}
            services={services}
            employeeId={employeeId}
            serviceId={serviceId}
            price={price}
            onEmployeeChange={setEmployeeId}
            onServiceChange={(id) => {
              setServiceId(id);
              setPrice(
                services.find((service) => service.id === id)
                  ?.suggested_price ?? "",
              );
            }}
            onPriceChange={setPrice}
            onSubmit={submit}
            onClose={() => setShowForm(false)}
          />
        )}
        <ManagementTable kind={kind} rows={rows} />
      </section>
    </AppShell>
  );
}
