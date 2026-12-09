'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import api, { extractData } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/utils';
import { FileText, Download, Pen, Loader2, Eye } from 'lucide-react';
import type { Contrato } from '@/types';

const estadoColors: Record<string, string> = {
  borrador: 'text-slate-400 bg-slate-700/50',
  pendiente_firma: 'text-yellow-400 bg-yellow-400/10',
  firmado: 'text-green-400 bg-green-400/10',
  cancelado: 'text-red-400 bg-red-400/10',
};

const MENSAJE_EVIDENCIA =
  'Al confirmar, se registrará tu firma electrónica con evidencia: hash SHA-256 del documento, fecha, IP y usuario autenticado. Recibirás un email con el comprobante de la firma.';

export default function ContratosPage() {
  const router = useRouter();
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [loading, setLoading] = useState(true);
  const [firmandoId, setFirmandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [contratoAFirmar, setContratoAFirmar] = useState<string | null>(null);

  const fetchContratos = useCallback(async () => {
    try {
      const res = await api.get('/contratos');
      const raw = extractData<Contrato[] | { data?: Contrato[] } | null>(res);
      setContratos(Array.isArray(raw) ? raw : raw?.data || []);
    } catch {
      setContratos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContratos();
  }, [fetchContratos]);

  const firmar = async (idContrato: string) => {
    setFirmandoId(idContrato);
    setError(null);
    try {
      await api.post(`/contratos/${idContrato}/firmar`, {
        proveedor_firma: 'docusign',
      });
      await fetchContratos();
    } catch (e) {
      const err = e as { response?: { data?: { message?: string | string[]; error?: string } } };
      const msg = err?.response?.data?.message ?? err?.response?.data?.error;
      if (Array.isArray(msg)) {
        setError(msg[0] || 'No se pudo firmar el contrato.');
      } else {
        setError(msg || 'No se pudo firmar el contrato. Intentá nuevamente.');
      }
    } finally {
      setFirmandoId(null);
      setDialogoAbierto(false);
      setContratoAFirmar(null);
    }
  };

  const abrirPdf = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Mis Contratos</h1>
        <p className="text-slate-400 mt-1">Gestioná y firmá tus contratos digitales</p>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-slate-800/50 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : contratos.length === 0 ? (
        <Card>
          <div className="text-center py-12">
            <FileText className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">Sin contratos</h2>
            <p className="text-slate-400">Tus contratos aparecerán aquí cuando inicies una transacción.</p>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {contratos.map((c) => (
            <Card key={c.id_contrato}>
              <div className="flex items-start gap-4">
                <div className="p-3 bg-slate-700/50 rounded-lg">
                  <FileText className="w-6 h-6 text-cyan-400" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-white">
                      Contrato #{c.id_contrato.slice(0, 8)}
                    </h3>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${estadoColors[c.estado] || 'text-slate-400'}`}>
                      {c.estado.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400">
                    Tipo: {c.tipo_contrato} | Generado: {formatDate(c.fecha_generacion)}
                  </p>
                  {c.fecha_firma_cliente && (
                    <p className="text-xs text-green-400 mt-1">
                      Firmado por cliente el {formatDateTime(c.fecha_firma_cliente)}
                    </p>
                  )}
                  {c.fecha_firma_proveedor && (
                    <p className="text-xs text-green-400 mt-1">
                      Firmado por proveedor el {formatDateTime(c.fecha_firma_proveedor)}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/dashboard/contratos/${c.id_contrato}`)}
                  >
                    <Eye className="w-4 h-4 mr-1" />
                    Ver detalle
                  </Button>
                  {(c.url_pdf_firmado || c.url_pdf_borrador) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => abrirPdf(c.url_pdf_firmado || c.url_pdf_borrador!)}
                    >
                      <Download className="w-4 h-4 mr-1" />
                      PDF
                    </Button>
                  )}
                  {c.estado === 'pendiente_firma' && (
                    <Button
                      size="sm"
                      disabled={firmandoId === c.id_contrato}
                      onClick={() => {
                        setContratoAFirmar(c.id_contrato);
                        setDialogoAbierto(true);
                      }}
                    >
                      {firmandoId === c.id_contrato ? (
                        <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                      ) : (
                        <Pen className="w-4 h-4 mr-1" />
                      )}
                      {firmandoId === c.id_contrato ? 'Firmando...' : 'Firmar'}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={dialogoAbierto}
        titulo="Confirmar firma"
        mensaje={MENSAJE_EVIDENCIA}
        confirmLabel="Confirmar firma"
        loading={firmandoId !== null}
        onConfirm={() => contratoAFirmar && firmar(contratoAFirmar)}
        onCancel={() => {
          setDialogoAbierto(false);
          setContratoAFirmar(null);
        }}
      />
    </div>
  );
}
