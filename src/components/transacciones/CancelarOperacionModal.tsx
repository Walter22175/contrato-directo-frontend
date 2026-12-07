'use client';

import { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Card, CardTitle } from '@/components/ui/Card';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export const MOTIVOS_CANCELACION = {
  cliente: [
    'Ya no necesito el servicio',
    'El precio no es el acordado',
    'El proveedor no responde',
    'Elegí otro proveedor',
    'Otro motivo',
  ],
  proveedor: [
    'No puedo realizar el servicio',
    'No tengo disponibilidad',
    'El cliente no responde',
    'Los datos del servicio son incorrectos',
    'Otro motivo',
  ],
} as const;

type RolCancelacion = keyof typeof MOTIVOS_CANCELACION;

interface CancelarOperacionModalProps {
  open: boolean;
  rol: RolCancelacion;
  servicio?: string;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (motivos: string[], explicacion: string) => void;
}

export default function CancelarOperacionModal({
  open,
  rol,
  servicio,
  loading = false,
  onClose,
  onConfirm,
}: CancelarOperacionModalProps) {
  const [motivosSeleccionados, setMotivosSeleccionados] = useState<string[]>([]);
  const [explicacion, setExplicacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    if (open) {
      setMotivosSeleccionados([]);
      setExplicacion('');
      setError(null);
      setConfirmando(false);
    }
  }, [open]);

  if (!open) return null;

  const alternarMotivo = (motivo: string) => {
    setError(null);
    setMotivosSeleccionados((actuales) =>
      actuales.includes(motivo)
        ? actuales.filter((m) => m !== motivo)
        : [...actuales, motivo],
    );
  };

  const continuar = () => {
    if (motivosSeleccionados.length === 0) {
      setError('Seleccioná al menos un motivo.');
      return;
    }
    if (explicacion.trim().length < 10) {
      setError('La explicación debe tener al menos 10 caracteres.');
      return;
    }
    setError(null);
    setConfirmando(true);
  };

  if (confirmando) {
    return (
      <ConfirmDialog
        open
        titulo="¿Estás seguro de cancelar la operación?"
        mensaje={
          servicio
            ? `La operación de "${servicio}" quedará sin efecto y el contrato asociado se dará de baja. No se realizará ningún cobro.`
            : 'La operación quedará sin efecto y el contrato asociado se dará de baja. No se realizará ningún cobro.'
        }
        confirmLabel="Sí, cancelar operación"
        cancelLabel="Volver"
        variant="danger"
        loading={loading}
        onConfirm={() =>
          onConfirm(motivosSeleccionados, explicacion.trim())
        }
        onCancel={() => setConfirmando(false)}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cancelar operación"
    >
      <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <CardTitle>Cancelar operación</CardTitle>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-slate-400 hover:text-white disabled:opacity-40"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-sm text-red-300">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p>
              Esta acción da de baja el contrato{servicio ? ` de "${servicio}"` : ''} y
              deja sin efecto la operación. No se realizará ningún cobro.
            </p>
          </div>

          <div>
            <p className="text-sm text-slate-300 mb-2">
              Motivos de la cancelación <span className="text-red-400">*</span>
            </p>
            <div className="space-y-2">
              {MOTIVOS_CANCELACION[rol].map((motivo) => (
                <label
                  key={motivo}
                  className="flex items-center gap-3 bg-slate-800/60 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-300 cursor-pointer hover:border-slate-600"
                >
                  <input
                    type="checkbox"
                    checked={motivosSeleccionados.includes(motivo)}
                    onChange={() => alternarMotivo(motivo)}
                    className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500"
                  />
                  {motivo}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1" htmlFor="explicacion-cancelacion">
              Explicación <span className="text-red-400">*</span>
            </label>
            <textarea
              id="explicacion-cancelacion"
              value={explicacion}
              onChange={(event) => {
                setError(null);
                setExplicacion(event.target.value);
              }}
              rows={4}
              maxLength={1000}
              placeholder="Contanos brevemente por qué cancelás la operación…"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
            />
            <p className="text-xs text-slate-500 mt-1">
              Mínimo 10 caracteres. La contraparte recibirá este motivo.
            </p>
          </div>

          {error && (
            <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={onClose}
              disabled={loading}
            >
              Volver
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={continuar}
              disabled={loading}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Continuar
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
