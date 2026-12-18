'use client';

import { useState } from 'react';
import {
  Download,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { usePortfolio } from '@/components/portfolio-context';
import { useToast } from '@/components/ui/toast';
import { ConfirmDialog } from '@/components/ui/confirm';
import { apiFetch, clearToken } from '@/lib/client-auth';

export default function AjustesPage() {
  const { user, assets, refresh } = usePortfolio();
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo cambiar la contraseña');
        return;
      }
      toast.success('Contraseña actualizada. Otras sesiones cerradas.');
      setCurrentPassword('');
      setNewPassword('');
    } catch {
      toast.error('Error de red');
    } finally {
      setSavingPw(false);
    }
  };

  const exportData = async () => {
    try {
      const [assetsRes, txRes] = await Promise.all([
        apiFetch('/api/assets'),
        apiFetch('/api/transactions?limit=500'),
      ]);
      const assetsData = await assetsRes.json();
      const txData = await txRes.json();
      const payload = {
        exportado: new Date().toISOString(),
        app: 'Patrimonia',
        usuario: user.email,
        activos: assetsData.assets?.map((a: Record<string, unknown>) => ({
          tipo: a.type,
          simbolo: a.symbol,
          nombre: a.name,
          cantidad: a.quantity,
          precioMedioEur: a.avgPrice,
          valorActualEur: a.valueEur,
        })),
        movimientos: txData.transactions,
      };
      const filename = `patrimonia-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([JSON.stringify(payload, null, 2)], filename, {
        type: 'application/json',
      });

      // En iPhone (PWA instalada) la descarga directa no funciona: usar
      // la hoja de compartir del sistema, que permite guardar en Archivos.
      if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Patrimonia · Tus datos' });
          toast.success('Datos compartidos');
          return;
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          // cualquier otro error → descarga clásica
        }
      }

      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Datos exportados');
    } catch {
      toast.error('No se pudieron exportar los datos');
    }
  };

  const clearPortfolio = async () => {
    setClearing(true);
    try {
      const res = await apiFetch('/api/assets/demo', { method: 'DELETE' });
      if (!res.ok) throw new Error();
      await refresh();
      toast.success('Todos los datos de cartera eliminados');
    } catch {
      toast.error('No se pudo completar');
    } finally {
      setClearing(false);
      setConfirmClear(false);
    }
  };

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    clearToken();
    window.location.assign('/');
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <header>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink">
          Ajustes
        </h1>
        <p className="text-sm text-ink3 mt-1">Cuenta, seguridad y datos</p>
      </header>

      {/* Cuenta */}
      <section className="card p-5 md:p-6 anim-in">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink mb-4">
          <UserRound size={16} className="text-ink2" />
          Cuenta
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <div className="text-xs text-ink3">Nombre</div>
            <div className="text-sm text-ink mt-0.5">{user.name}</div>
          </div>
          <div>
            <div className="text-xs text-ink3">Email</div>
            <div className="text-sm text-ink mt-0.5">{user.email}</div>
          </div>
          <div>
            <div className="text-xs text-ink3">Posiciones</div>
            <div className="text-sm text-ink mt-0.5">{assets.length} activos</div>
          </div>
        </div>
      </section>

      {/* Seguridad */}
      <section className="card p-5 md:p-6 anim-in">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink mb-4">
          <ShieldCheck size={16} className="text-up" />
          Seguridad
        </h2>

        <ul className="space-y-2.5 mb-6">
          {[
            'Contraseñas cifradas con scrypt (salt único por usuario, comparación de tiempo constante)',
            'Sesiones con token aleatorio de 256 bits, cookie httpOnly y caducidad a 30 días',
            'Protección contra fuerza bruta: 5 intentos de acceso, luego 15 minutos de bloqueo',
            'Verificación de origen en cada operación (protección CSRF) y validación estricta de datos',
            'Cambio de contraseña cierra automáticamente el resto de sesiones abiertas',
          ].map((s) => (
            <li key={s} className="flex gap-2.5 text-sm text-ink2 leading-relaxed">
              <Lock size={14} className="text-up shrink-0 mt-1" />
              {s}
            </li>
          ))}
        </ul>

        <form onSubmit={changePassword} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="input-label">Contraseña actual</label>
              <input
                type="password"
                className="input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <div>
              <label className="input-label">Nueva contraseña</label>
              <input
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingPw} className="btn btn-primary">
              <KeyRound size={15} />
              {savingPw ? 'Guardando…' : 'Cambiar contraseña'}
            </button>
          </div>
        </form>
      </section>

      {/* Datos */}
      <section className="card p-5 md:p-6 anim-in">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink mb-4">
          <Download size={16} className="text-ink2" />
          Tus datos
        </h2>
        <p className="text-sm text-ink2 leading-relaxed mb-4">
          Tus datos viven en tu propia instancia y nunca se comparten con terceros.
          Los precios se consultan en Yahoo Finance sin vincularlos a tu identidad.
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportData} className="btn btn-ghost">
            <Download size={15} />
            Exportar (JSON)
          </button>
          <button onClick={() => setConfirmClear(true)} disabled={clearing} className="btn btn-danger">
            <Trash2 size={15} />
            {clearing ? 'Eliminando…' : 'Borrar todos mis datos'}
          </button>
          <button onClick={logout} className="btn btn-ghost">
            <LogOut size={15} />
            Cerrar sesión
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="Borrar todos mis datos"
        message="¿Eliminar todas tus posiciones y movimientos? Esta acción no se puede deshacer."
        confirmLabel="Sí, borrar todo"
        danger
        busy={clearing}
        onConfirm={clearPortfolio}
        onClose={() => setConfirmClear(false)}
      />

      <p className="text-xs text-ink3">
        Patrimonia · Seguimiento personal de inversiones · Datos de mercado: Yahoo Finance
      </p>
    </div>
  );
}
