import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import {
  Activity,
  Banknote,
  CalendarDays,
  ChevronDown,
  Scissors,
  UsersRound,
} from "lucide-react";
import { api } from "../../services/api";
import AppShell from "../../shared/layout/AppShell";
import { currency } from "../../shared/lib/currency";
import type { DashboardData } from "../../shared/types/salon";

export default function DashboardPage() {
  const [displayDate] = useState(() =>
    new Intl.DateTimeFormat("es-BO", {
      weekday: "long",
      day: "numeric",
      month: "long",
    })
      .format(new Date())
      .toUpperCase(),
  );
  const [data, setData] = useState<DashboardData>();
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .get("/admin/dashboard")
        .then((r) => {
          if (live) {
            setData(r.data.data as DashboardData);
            setProblem("");
          }
        })
        .catch(() => {
          if (live)
            setProblem("No fue posible conectar con el servidor local.");
        });
    void load();
    const token = localStorage.getItem("salon_token");
    const socket = io(window.location.origin, {
      path: "/socket.io",
      auth: { token },
    });
    socket.on("service:created", load);
    socket.on("service:cancelled", load);
    socket.on("settlement:created", load);
    socket.on("settlement:paid", load);
    socket.on("dashboard:updated", load);
    return () => {
      live = false;
      socket.disconnect();
    };
  }, []);
  return (
    <AppShell>
      <section className="page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">{displayDate}</p>
            <h1>Resumen del negocio</h1>
            <p className="muted">Esto es lo que ocurre hoy en tu salón.</p>
          </div>
          <button className="date-button">
            <CalendarDays size={17} /> Hoy <ChevronDown size={16} />
          </button>
        </div>
        {problem && (
          <div className="notice">
            {problem} Comprueba que backend y Wi-Fi estén activos.
          </div>
        )}
        <div className="stat-grid">
          <article className="stat-card">
            <div className="stat-top">
              <span>Ingresos de hoy</span>
              <span className="stat-icon blush">
                <Banknote size={19} />
              </span>
            </div>
            <strong>{currency(data?.today_revenue)}</strong>
            <small className="positive">Ingresos registrados hoy</small>
          </article>
          <article className="stat-card">
            <div className="stat-top">
              <span>Ingresos del mes</span>
              <span className="stat-icon lilac">
                <Activity size={19} />
              </span>
            </div>
            <strong>{currency(data?.month_revenue)}</strong>
            <small>Desde el primer día del mes</small>
          </article>
          <article className="stat-card">
            <div className="stat-top">
              <span>Comisiones generadas</span>
              <span className="stat-icon sand">
                <UsersRound size={19} />
              </span>
            </div>
            <strong>{currency(data?.commissions_total)}</strong>
            <small>Acumulado de operaciones activas</small>
          </article>
          <article className="stat-card">
            <div className="stat-top">
              <span>Servicios de hoy</span>
              <span className="stat-icon mint">
                <Scissors size={19} />
              </span>
            </div>
            <strong>{data?.services_today ?? "—"}</strong>
            <small>Atenciones completadas</small>
          </article>
        </div>
        <div className="dashboard-grid">
          <article className="panel revenue-panel">
            <div className="panel-heading">
              <div>
                <h2>Actividad de ingresos</h2>
                <p>Vista general de tus ingresos</p>
              </div>
              <button className="select-button">
                Esta semana <ChevronDown size={15} />
              </button>
            </div>
            <div className="chart-empty">
              <div className="chart-lines">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="chart-message">
                <span className="chart-symbol">
                  <Activity size={22} />
                </span>
                <b>Tu actividad aparecerá aquí</b>
                <p>Registra servicios para ver la evolución de ingresos.</p>
              </div>
            </div>
            <div className="chart-legend">
              <span>
                <i className="legend-dot rose" />
                Ingresos
              </span>
              <span>
                <i className="legend-dot lavender" />
                Comisiones
              </span>
            </div>
          </article>
          <article className="panel quick-panel">
            <div className="panel-heading">
              <div>
                <h2>Accesos rápidos</h2>
                <p>Atajos para tu jornada</p>
              </div>
            </div>
            <Link to="/records" className="quick-action">
              <span className="quick-icon pink">
                <CalendarDays size={18} />
              </span>
              <span>
                <b>Registrar servicio</b>
                <small>Agregar una atención realizada</small>
              </span>
              <span className="arrow">›</span>
            </Link>
            <Link to="/employees" className="quick-action">
              <span className="quick-icon purple">
                <UsersRound size={18} />
              </span>
              <span>
                <b>Nuevo trabajador</b>
                <small>Gestionar tu equipo</small>
              </span>
              <span className="arrow">›</span>
            </Link>
            <Link to="/services" className="quick-action">
              <span className="quick-icon yellow">
                <Scissors size={18} />
              </span>
              <span>
                <b>Administrar servicios</b>
                <small>Revisar tu catálogo</small>
              </span>
              <span className="arrow">›</span>
            </Link>
          </article>
        </div>
        <article className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h2>Actividad reciente</h2>
              <p>Últimos movimientos registrados</p>
            </div>
            <Link to="/records" className="text-link">
              Ver todos
            </Link>
          </div>
          <div className="empty-row">
            <span className="empty-icon">
              <Activity size={18} />
            </span>
            <span>
              <b>Aún no hay actividad</b>
              <small>Los servicios registrados aparecerán aquí.</small>
            </span>
          </div>
        </article>
      </section>
    </AppShell>
  );
}
