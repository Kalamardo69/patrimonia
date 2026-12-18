'use client';

import { Dialog } from '@/components/ui/dialog';

/**
 * Confirmación dentro de la app. Sustituye a window.confirm porque iOS
 * lo ignora por completo cuando la PWA está instalada en la pantalla de
 * inicio (los botones parecían muertos: nunca pedían confirmación).
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={busy ? () => {} : onClose} title={title}>
      <p className="text-sm text-ink2 leading-relaxed">{message}</p>
      <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-2">
        <button
          className="btn btn-ghost"
          onClick={onClose}
          disabled={busy}
          type="button"
        >
          {cancelLabel}
        </button>
        <button
          className={danger ? 'btn btn-danger' : 'btn btn-primary'}
          onClick={onConfirm}
          disabled={busy}
          type="button"
        >
          {busy ? 'Trabajando…' : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
