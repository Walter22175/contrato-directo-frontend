'use client';

import { useState, useEffect, useCallback } from 'react';
import type { FormEvent } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import api, { extractData } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useAuthStore } from '@/store/auth';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import {
  FileText,
  Download,
  Pen,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  MessageSquare,
  Send,
  Loader2,
  Handshake,
} from 'lucide-react';
import type { Contrato, FirmaDigital } from '@/types';

interface MensajeContrato {
  id_mensaje: number;
  id_canal: number;
  id_emisor: string;
  emisor?: { nombre?: string; apellido?: string };
  contenido: string;
  leido: boolean;
  fecha_envio: string;
}

const estadoColors: Record<string, string> = {
  borrador: 'text-slate-400 bg-slate-700/50',
  pendiente_firma: 'text-yellow-400 bg-yellow-400/10',
  firmado: 'text-green-400 bg-green-400/10',
  cancelado: 'text-red-400 bg-red-400/10',
};

const MENSAJE_EVIDENCIA =
  'Al confirmar, se registrará tu firma electrónica con evidencia: hash SHA-256 del documento, fecha, IP y usuario autenticado. Recibirás un email con el comprobante de la firma.';

function mensajeDeError(e: unknown, fallback: string): string {
  const err = e as { response?: { data?: { message?: string | string[]; error?: string } } };
  const msg = err?.response?.data?.message ?? err?.response?.data?.error;
  if (Array.isArray(msg)) return msg[0] || fallback;
  return msg || fallback;
}

export default function ContratoDetallePage() {
  const params = useParams<{ id: string }>();
  const contratoId = params?.id;
  const user = useAuthStore((s) => s.user);

  const [contrato, setContrato] = useState<Contrato | null>(null);
  const [cargando, setCargando] = useState(true);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [firmando, setFirmando] = useState(false);
  const [abriendoPdf, setAbriendoPdf] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [firmaRegistrada, setFirmaRegistrada] = useState<FirmaDigital | null>(null);
  const [canalId, setCanalId] = useState<number | null>(null);
  const [mensajes, setMensajes] = useState<MensajeContrato[]>([]);
  const [nuevoMensaje, setNuevoMensaje] = useState('');
  const [cargandoMensajes, setCargandoMensajes] = useState(false);
  const [enviandoMensaje, setEnviandoMensaje] = useState(false);
  const [iniciandoServicio, setIniciandoServicio] = useState<string | null>(null);
  const [errorMensajes, setErrorMensajes] = useState<string | null>(null);

  const notificarInicioServicio = async () => {
    if (!contrato?.id_transaccion) return;
    setIniciandoServicio(contrato.id_transaccion);
    setError(null);
    try {
      await api.post(`/transacciones/${contrato.id_transaccion}/inicio-servicio`);
      await cargarContrato();
    } catch (e: unknown) {
      setError(mensajeDeError(e, 'No se pudo notificar el comienzo del servicio.'));
    } finally {
      setIniciandoServicio(null);
    }
  };

  const cargarContrato = useCallback(async () => {
    if (!contratoId) return;
    try {
      const res = await api.get(`/contratos/${contratoId}`);
      setContrato(extractData<Contrato>(res));
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar el contrato.'));
    } finally {
      setCargando(false);
    }
  }, [contratoId]);

  useEffect(() => {
    cargarContrato();
  }, [cargarContrato]);

  const esParte =
    !!user?.id_usuario &&
    (contrato?.transaccion?.id_cliente === user.id_usuario ||
      contrato?.transaccion?.id_proveedor === user.id_usuario);

  useEffect(() => {
    if (!contrato?.id_transaccion || !esParte) {
      setCanalId(null);
      setMensajes([]);
      return;
    }

    let activo = true;
    const cargarMensajes = async () => {
      setCargandoMensajes(true);
      setErrorMensajes(null);
      try {
        const canalRes = await api.post('/mensajeria/canales', {
          id_transaccion: contrato.id_transaccion,
        });
        const canal = extractData<{ id_canal: number }>(canalRes);
        if (!activo) return;

        setCanalId(canal.id_canal);
        const mensajesRes = await api.get(
          `/mensajeria/canales/${canal.id_canal}/mensajes`,
        );
        if (!activo) return;

        const data = extractData<
          { data?: MensajeContrato[] } | MensajeContrato[] | null
        >(mensajesRes);
        setMensajes(Array.isArray(data) ? data : (data?.data ?? []));
      } catch (e) {
        if (activo) {
          setErrorMensajes(
            mensajeDeError(e, 'No se pudieron cargar los mensajes del contrato.'),
          );
        }
      } finally {
        if (activo) setCargandoMensajes(false);
      }
    };

    void cargarMensajes();
    return () => {
      activo = false;
    };
  }, [contrato?.id_transaccion, esParte]);

  const enviarMensaje = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const contenido = nuevoMensaje.trim();
    if (!canalId || !contenido || enviandoMensaje) return;

    setEnviandoMensaje(true);
    setErrorMensajes(null);
    try {
      const res = await api.post(`/mensajeria/canales/${canalId}/mensajes`, {
        contenido,
      });
      const creado = extractData<MensajeContrato>(res);
      setMensajes((prev) => [
        ...prev,
        {
          ...creado,
          emisor: creado.emisor ?? {
            nombre: user?.nombre,
            apellido: user?.apellido,
          },
        },
      ]);
      setNuevoMensaje('');
    } catch (e) {
      setErrorMensajes(mensajeDeError(e, 'No se pudo enviar el mensaje.'));
    } finally {
      setEnviandoMensaje(false);
    }
  };

  const firmar = async () => {
    if (!contratoId) return;
    setFirmando(true);
    setError(null);
    try {
      const res = await api.post(`/contratos/${contratoId}/firmar`, {
        proveedor_firma: 'docusign',
      });
      setFirmaRegistrada(extractData<FirmaDigital>(res));
      await cargarContrato();
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo firmar el contrato. Intentá nuevamente.'));
    } finally {
      setFirmando(false);
      setDialogoAbierto(false);
    }
  };

  const verPdfAcuerdo = async () => {
    if (!contratoId || abriendoPdf) return;
    setAbriendoPdf(true);
    setError(null);
    try {
      const res = await api.get(`/contratos/${contratoId}/pdf-borrador`, {
        responseType: 'blob',
      });
      if (typeof URL.createObjectURL !== 'function') return;
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo abrir el PDF del acuerdo.'));
    } finally {
      setAbriendoPdf(false);
    }
  };

  const descargarPdf = async (tipo: 'borrador' | 'firmado') => {
    if (!contratoId || descargandoPdf) return;
    setDescargandoPdf(true);
    setError(null);
    try {
      const res = await api.get(`/contratos/${contratoId}/pdf-${tipo}`, {
        responseType: 'blob',
      });
      if (typeof URL.createObjectURL !== 'function') return;
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `contrato-${tipo}-${contratoId}.pdf`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo descargar el PDF del acuerdo.'));
    } finally {
      setDescargandoPdf(false);
    }
  };

  if (cargando) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="h-80 bg-slate-800/50 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!contrato) {
    return (
      <div className="max-w-2xl mx-auto">
        <Card>
          <div className="text-center py-10">
            <FileText className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">{error || 'Contrato no encontrado'}</p>
            <Link
              href="/dashboard/contratos"
              className="text-cyan-400 text-sm mt-4 inline-block"
            >
              Volver a Mis Contratos
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const yaFirmo =
    !!firmaRegistrada ||
    (contrato.firmas ?? []).some(
      (f) => f.id_usuario === user?.id_usuario && f.estado === 'exitosa',
    );
  const puedeFirmar =
    contrato.estado === 'pendiente_firma' && !yaFirmo && !firmaRegistrada;

  const transaccionContrato = contrato.transaccion;
  const esClienteContrato =
    !!user?.id_usuario &&
    transaccionContrato?.id_cliente === user.id_usuario;
  const esProveedorContrato =
    !!user?.id_usuario &&
    transaccionContrato?.id_proveedor === user.id_usuario;
  const yaNotifiqueInicioContrato = esProveedorContrato
    ? !!transaccionContrato?.fecha_inicio_servicio_proveedor
    : esClienteContrato
      ? !!transaccionContrato?.fecha_inicio_servicio_cliente
      : false;
  const otroNotificoInicioContrato = esProveedorContrato
    ? !!transaccionContrato?.fecha_inicio_servicio_cliente
    : esClienteContrato
      ? !!transaccionContrato?.fecha_inicio_servicio_proveedor
      : false;
  const puedeNotificarInicioContrato =
    transaccionContrato?.estado === 'en_custodia' &&
    !transaccionContrato?.fecha_fin_servicio &&
    !transaccionContrato?.fecha_inicio_servicio_at &&
    !yaNotifiqueInicioContrato &&
    (esClienteContrato || esProveedorContrato);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <Link
          href="/dashboard/contratos"
          className="text-cyan-400 text-sm inline-flex items-center gap-1 mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          Mis Contratos
        </Link>
        <div className="text-center">
          <ShieldCheck className="w-10 h-10 text-cyan-400 mx-auto mb-2" />
          <h1 className="text-2xl font-bold text-white">
            Contrato #{contrato.id_contrato.slice(0, 8)}
          </h1>
        </div>
      </div>

      {firmaRegistrada && (
        <div className="px-4 py-3 bg-green-500/10 border border-green-500/30 rounded-xl space-y-1">
          <div className="flex items-center gap-2 text-green-400 font-semibold">
            <CheckCircle2 className="w-5 h-5" />
            Contrato firmado correctamente
          </div>
          <p className="text-sm text-slate-300">
            Se registró tu firma electrónica y se envió un email con la evidencia
            (hash, fecha, IP, usuario).
          </p>
          <p className="text-xs text-slate-400">
            Hash: <span className="font-mono break-all">{firmaRegistrada.hash_documento || contrato.hash_documento}</span>
          </p>
          {firmaRegistrada.fecha_firma && (
            <p className="text-xs text-slate-400">
              Fecha: {formatDateTime(firmaRegistrada.fecha_firma)}
              {firmaRegistrada.ip_firma ? ` | IP: ${firmaRegistrada.ip_firma}` : ''}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
          {error}
        </div>
      )}

      <Card>
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-300">Detalle del contrato</h2>
            <span
              className={`ml-auto px-2 py-0.5 rounded text-xs font-medium ${estadoColors[contrato.estado] || 'text-slate-400'}`}
            >
              {contrato.estado.replace('_', ' ')}
            </span>
          </div>

          {puedeNotificarInicioContrato && (
            <div className="rounded-xl border border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 via-blue-500/10 to-transparent p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-500/20">
                    <Handshake className="h-5 w-5 text-cyan-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">
                      ¿Comenzó el servicio?
                    </p>
                    <p className="text-xs text-slate-300">
                      {otroNotificoInicioContrato
                        ? 'La otra parte ya notificó el inicio. Confirmalo para activar el conteo de 72 horas del anticipo del 30% (servicios mayores a 3 días).'
                        : 'Notificá el inicio del servicio. Cuando ambas partes lo confirmen empieza el conteo de 72 horas para la liberación anticipada del 30% (servicios mayores a 3 días).'}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={iniciandoServicio === contrato.id_transaccion}
                  onClick={notificarInicioServicio}
                  className="shrink-0 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                >
                  {iniciandoServicio === contrato.id_transaccion ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Handshake className="w-4 h-4" />
                  )}
                  {otroNotificoInicioContrato
                    ? 'Confirmar comienzo de servicio'
                    : 'Notificar comienzo de servicio'}
                </Button>
              </div>
            </div>
          )}

          <div className="text-sm text-slate-400 space-y-1">
            <p>
              <span className="text-slate-300">Tipo de servicio:</span>{' '}
              {contrato.transaccion?.servicio?.nombre || contrato.tipo_contrato}
            </p>
            <p>
              <span className="text-slate-300">Generado:</span>{' '}
              {formatDate(contrato.fecha_generacion)}
            </p>
            {contrato.transaccion?.hitos?.length && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-slate-300 mb-1">
                  Cronograma de cuotas ({contrato.transaccion.hitos.length})
                </p>
                <table className="w-full text-xs border-collapse mb-2">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="px-2 pb-1 text-center">N° Cuota</th>
                      <th className="px-2 pb-1 text-center">Valor</th>
                      <th className="px-2 pb-1 text-center">Vencimiento</th>
                      <th className="px-2 pb-1 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contrato.transaccion.hitos.map((h) => (
                      <tr
                        key={h.id_hito}
                        className="border-t border-slate-700/40"
                      >
                        <td className="px-2 py-1 text-center text-slate-300">
                          {h.numero_hito}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1 text-center text-white">
                          {formatCurrency(h.monto)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1 text-center text-slate-300">
                          {h.fecha_limite ? formatDate(h.fecha_limite) : '—'}
                        </td>
                        <td className="px-2 py-1 text-center text-slate-300">
                          {h.estado.replace('_', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {contrato.fecha_firma_cliente && (
              <p className="text-green-400">
                Firmado por cliente el {formatDateTime(contrato.fecha_firma_cliente)}
              </p>
            )}
            {contrato.fecha_firma_proveedor && (
              <p className="text-green-400">
                Firmado por proveedor el {formatDateTime(contrato.fecha_firma_proveedor)}
              </p>
            )}
          </div>

          {contrato.hash_documento && (
            <div className="text-xs text-slate-400">
              <p className="text-slate-300 mb-1">Hash SHA-256 del documento</p>
              <p className="font-mono break-all bg-slate-800/60 rounded p-2">
                {contrato.hash_documento}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-700/50">
            {contrato.estado !== 'firmado' && (
              <Button variant="outline" size="sm" onClick={verPdfAcuerdo} disabled={abriendoPdf}>
                {abriendoPdf ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4 mr-1" />
                )}
                Ver PDF del acuerdo
              </Button>
            )}
            {contrato.estado !== 'firmado' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => descargarPdf('borrador')}
                disabled={descargandoPdf}
              >
                {descargandoPdf ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-1" />
                )}
                Descargar PDF borrador
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => descargarPdf('firmado')}
                disabled={descargandoPdf}
              >
                {descargandoPdf ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-1" />
                )}
                Descargar PDF firmado
              </Button>
            )}
            {puedeFirmar && (
              <Button size="sm" onClick={() => setDialogoAbierto(true)}>
                <Pen className="w-4 h-4 mr-1" />
                Firmar electrónicamente
              </Button>
            )}
            {contrato.estado === 'pendiente_firma' && yaFirmo && (
              <p className="text-sm text-slate-400 self-center">
                Ya firmaste este contrato. Esperamos la firma de la otra parte.
              </p>
            )}
            {contrato.estado === 'firmado' && (
              <p className="text-sm text-green-400 self-center">
                Este contrato fue firmado por ambas partes.
              </p>
            )}
          </div>
        </div>
      </Card>

      {esParte && (
        <Card>
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-slate-300">
                Mensajes del contrato
              </h2>
            </div>

            {errorMensajes && (
              <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
                {errorMensajes}
              </div>
            )}

            {cargandoMensajes ? (
              <p className="text-sm text-slate-400">Cargando mensajes...</p>
            ) : (
              <>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {mensajes.length === 0 && (
                    <p className="text-sm text-slate-400">
                      Todavía no hay mensajes en este contrato.
                    </p>
                  )}
                  {mensajes.map((mensaje) => {
                    const propio = mensaje.id_emisor === user?.id_usuario;
                    const nombreEmisor = [
                      mensaje.emisor?.nombre,
                      mensaje.emisor?.apellido,
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <div
                        key={mensaje.id_mensaje}
                        className={`rounded-lg px-3 py-2 text-sm ${
                          propio
                            ? 'bg-cyan-500/10 border border-cyan-500/20 ml-6'
                            : 'bg-slate-800/60 border border-slate-700/50 mr-6'
                        }`}
                      >
                        <p className="text-xs text-slate-400 mb-1">
                          {propio ? 'Vos' : nombreEmisor || 'La otra parte'} ·{' '}
                          {formatDate(mensaje.fecha_envio)}
                        </p>
                        <p className="text-slate-200 whitespace-pre-wrap break-words">
                          {mensaje.contenido}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={enviarMensaje} className="flex gap-2">
                  <input
                    value={nuevoMensaje}
                    onChange={(e) => setNuevoMensaje(e.target.value)}
                    maxLength={1000}
                    placeholder="Escribí un mensaje..."
                    className="flex-1 bg-slate-800/60 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    isLoading={enviandoMensaje}
                    disabled={!canalId || !nuevoMensaje.trim()}
                  >
                    <Send className="w-4 h-4" />
                    Enviar
                  </Button>
                </form>
              </>
            )}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={dialogoAbierto}
        titulo="Confirmar firma"
        mensaje={MENSAJE_EVIDENCIA}
        confirmLabel="Confirmar firma"
        loading={firmando}
        onConfirm={firmar}
        onCancel={() => setDialogoAbierto(false)}
      />
    </div>
  );
}
