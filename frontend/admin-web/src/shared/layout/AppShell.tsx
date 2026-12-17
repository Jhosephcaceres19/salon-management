import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Banknote,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Search,
  Scissors,
  Settings,
  UsersRound,
} from "lucide-react";
import { api } from "../../services/api";

export default function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const links = [
    ["/", "Resumen", LayoutDashboard],
    ["/employees", "Trabajadores", UsersRound],
    ["/services", "Servicios", Scissors],
    ["/records", "Servicios realizados", CalendarDays],
    ["/settlements", "Liquidaciones", Banknote],
  ] as const;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <div className="brand-mark">
            <Scissors size={20} />
          </div>
          <div>
            <strong>Salonera</strong>
            <small>GESTIÓN LOCAL</small>
          </div>
        </div>
        <div className="business-pill">
          <span className="salon-avatar">B</span>
          <span>
            <b>Mi salón</b>
            <small>Plan local</small>
          </span>
          <ChevronDown size={16} />
        </div>
        <p className="nav-label">MENÚ PRINCIPAL</p>
        <nav>
          {links.map(([path, label, Icon]) => (
            <Link
              key={path}
              to={path}
              className={`nav-link ${location.pathname === path ? "selected" : ""}`}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/settings" className="nav-link">
            <Settings size={18} />
            Configuración
          </Link>
          <button
            className="nav-link"
            onClick={() => {
              const refreshToken = localStorage.getItem("salon_refresh");
              if (refreshToken) void api.post("/auth/logout", { refreshToken });
              localStorage.removeItem("salon_token");
              localStorage.removeItem("salon_refresh");
              navigate("/login");
            }}
          >
            <LogOut size={18} />
            Cerrar sesión
          </button>
          <div className="help-card">
            <CircleHelp size={19} />
            <div>
              <b>¿Necesitas ayuda?</b>
              <small>Consulta la guía del sistema</small>
            </div>
          </div>
          <div className="local-status">
            <span className="online-dot" /> Operando en red local
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Panel <span>/</span>{" "}
            {links.find(([path]) => path === location.pathname)?.[1] ??
              "Configuración"}
          </div>
          <div className="top-actions">
            <button className="icon-button">
              <Search size={19} />
            </button>
            <button className="profile-button">
              <span className="profile-avatar">AD</span>
              <span>
                <b>Administradora</b>
                <small>Propietaria</small>
              </span>
              <ChevronDown size={16} />
            </button>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
