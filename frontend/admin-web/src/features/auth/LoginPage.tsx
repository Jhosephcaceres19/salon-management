import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Scissors } from "lucide-react";
import { api } from "../../services/api";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api.post("/auth/login", { username, password });
      localStorage.setItem("salon_token", r.data.data.accessToken);
      localStorage.setItem("salon_refresh", r.data.data.refreshToken);
      navigate("/");
    } catch {
      setError(
        "No se pudo iniciar sesión. Revisa tus credenciales y la conexión local.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark">
          <Scissors size={23} />
        </div>
        <p className="eyebrow">SALÓN · ADMINISTRACIÓN</p>
        <h1>Bienvenida de nuevo</h1>
        <p className="muted">Ingresa a tu espacio de gestión.</p>
        <label>
          Usuario
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary wide" disabled={busy}>
          {busy ? "Ingresando…" : "Iniciar sesión"}
        </button>
        <p className="login-foot">
          <span className="online-dot" /> Sistema local listo
        </p>
      </form>
    </main>
  );
}
