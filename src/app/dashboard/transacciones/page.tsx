'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardTitle } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Tooltip, { TOOLTIP_COMIENZO } from '@/components/ui/Tooltip';
import api, { extractData } from '@/lib/api';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import { useConfigPublica } from '@/hooks/useConfigPublica';
import {
  CreditCard,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Handshake,
  Send,
  X,
  RotateCcw,
} from 'lucide-react';
import type { HitoCuota, Transaccion } from '@/types';
import CancelarOperacionModal from '@/components/transacciones/CancelarOperacionModal';

const estadoColors: Record<string, string> = {
  pendiente: 'text-yellow-400 bg-yellow-400/10',
  en_proceso: 'text-blue-400 bg-blue-400/10',
  en_custodia: 'text-cyan-400 bg-cyan-400/10',
  completada: 'text-green-400 bg-green-400/10',
  cancelada: 'text-red-400 bg-red-400/10',
  en_disputa: 'text-orange-400 bg-orange-400/10',
  reembolsada: 'text-purple-400 bg-purple-400/10',
};

const estadoIcons: Record<string, typeof Clock> = {
  pendiente: Clock,
  en_proceso: AlertCircle,
  en_custodia: ShieldCheck,
  completada: CheckCircle,
  cancelada: XCircle,
  en_disputa: AlertCircle,
  reembolsada: XCircle,
};

const FILTROS = [
  'todas',
  'pendiente',
  'en_proceso',
  'en_custodia',
  'completada',
  'en_disputa',
  'cancelada',
];

type Modal = 'conformidad' | 'reembolso' | 'parcelar' | null;

const MODAL_COMIENZO_KEY = 'cd_modal_comienzo_visto';

const ESTADOS_CANCELABLES = ['pendiente', 'en_proceso', 'en_custodia'];

const cuotaCancelable = (t: Transaccion, h: HitoCuota) => {
  if (!ESTADOS_CANCELABLES.includes(t.estado)) return false;
  if (h.estado !== 'pendiente' || h.pagado) return false;
  if (h.fecha_limite && new Date(h.fecha_limite).getTime() <= Date.now()) return false;
  return true;
};

export default function TransaccionesPage() {
  const { comision_porcentaje, monto_maximo_pago_unico } = useConfigPublica();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [transacciones, setTransacciones] = useState<Transaccion[]>([]);
  const [filtro, setFiltro] = useState('todas');
  const [loading, setLoading] = useState(true);
  const [accionando, setAccionando] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [txModal, setTxModal] = useState<Transaccion | null>(null);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [modalComienzo, setModalComienzo] = useState(false);
  const [cancelarTx, setCancelarTx] = useState<Transaccion | null>(null);
  const [cancelarHito, setCancelarHito] = useState<{ transaccion: Transaccion; hito: HitoCuota } | null>(null);

  const [porcentaje, setPorcentaje] = useState('100');
  const [comentario, setComentario] = useState('');
  const [montoReembolso, setMontoReembolso] = useState('');
  const [motivoReembolso, setMotivoReembolso] = useState('');
  const [parcelarTx, setParcelarTx] = useState<Transaccion | null>(null);
  const [numeroCuotas, setNumeroCuotas] = useState('2');

  const fetchTransacciones = useCallback(async () => {
    try {
      const res = await api.get('/transacciones');
      const raw = extractData<Transaccion[] | { data: Transaccion[] } | null>(res);
      const lista = Array.isArray(raw) ? raw : raw?.data || [];
      setTransacciones(lista);
      try {
        if (
          lista.some((t) => t.estado === 'en_custodia') &&
          !localStorage.getItem(MODAL_COMIENZO_KEY)
        ) {
          setModalComienzo(true);
        }
      } catch {}
    } catch {
      setTransacciones([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const inicio = async () => {
      await fetchTransacciones();
    };
    void inicio();
  }, [fetchTransacciones]);

  useEffect(() => {
    if (loading) return;
    const hash = window.location.hash;
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [loading, transacciones]);

  const accion = async (
    id: string,
    metodo: 'post' | 'patch',
    url: string,
    body?: unknown,
    okMsg = 'Acción realizada',
  ) => {
    setAccionando(id + url);
    setMsg(null);
    try {
      if (metodo === 'post') await api.post(url, body);
      else await api.patch(url, body);
      setMsg({ tipo: 'ok', texto: okMsg });
      await fetchTransacciones();
    } catch (e) {
      const err = e as { response?: { data?: { message?: unknown } }; message?: string };
      const m =
        err?.response?.data?.message || err?.message || 'No se pudo completar la acción';
      setMsg({ tipo: 'error', texto: Array.isArray(m) ? m.join(', ') : String(m ?? 'No se pudo completar la acción') });
    } finally {
      setAccionando(null);
    }
  };

  const confirmarCancelarHito = async () => {
    if (!cancelarHito) return;
    const { transaccion, hito } = cancelarHito;
    await accion(
      transaccion.id_transaccion,
      'post',
      `/hitos/${hito.id_hito}/cancelar`,
      undefined,
      `Cuota #${hito.numero_hito} cancelada junto con las cuotas posteriores.`,
    );
    setCancelarHito(null);
  };

  const enviarConformidad = async () => {
    if (!txModal) return;
    const pct = parseInt(porcentaje, 10);
    if (!pct || pct < 1 || pct > 100) {
      setMsg({ tipo: 'error', texto: 'El porcentaje debe estar entre 1 y 100' });
      return;
    }
    await accion(
      txModal.id_transaccion,
      'post',
      `/transacciones/${txModal.id_transaccion}/conformidad`,
      { porcentaje: pct, comentario: comentario || undefined },
      pct >= 100
        ? 'Conformidad registrada. El pago se liberará en 24 horas hábiles.'
        : `Conformidad parcial del ${pct}% registrada. La parte aceptada se libera; el resto queda en disputa.`,
    );
    setModal(null);
    setTxModal(null);
    setComentario('');
    setPorcentaje('100');
  };

  const enviarReembolso = async () => {
    if (!txModal) return;
    const monto = parseFloat(montoReembolso);
    if (!monto || monto <= 0) {
      setMsg({ tipo: 'error', texto: 'Ingresá un monto válido' });
      return;
    }
    if (!motivoReembolso.trim()) {
      setMsg({ tipo: 'error', texto: 'Contanos el motivo del reembolso' });
      return;
    }
    await accion(
      txModal.id_transaccion,
      'post',
      '/reembolsos',
      {
        id_transaccion: txModal.id_transaccion,
        monto_solicitado: monto,
        motivo: motivoReembolso,
      },
      'Solicitud de reembolso enviada. Plazo máximo de resolución: 10 días hábiles.',
    );
    setModal(null);
    setTxModal(null);
    setMontoReembolso('');
    setMotivoReembolso('');
  };

  const enviarParcelar = async () => {
    if (!parcelarTx) return;
    const n = parseInt(numeroCuotas, 10);
    if (!n || n < 2 || n > 10) {
      setMsg({ tipo: 'error', texto: 'Seleccioná entre 2 y 10 cuotas' });
      return;
    }
    await accion(
      parcelarTx.id_transaccion,
      'post',
      `/transacciones/${parcelarTx.id_transaccion}/parcelar`,
      { numero_cuotas: n },
      `Operación parcelada en ${n} cuota${n > 1 ? 's' : ''}. Cada cuota tiene su propio pago y liberación.`,
    );
    setModal(null);
    setParcelarTx(null);
    setNumeroCuotas('2');
  };

  const confirmarCancelacion = async (motivos: string[], explicacion: string) => {
    if (!cancelarTx) return;
    await accion(
      cancelarTx.id_transaccion,
      'post',
      `/transacciones/${cancelarTx.id_transaccion}/cancelar-operacion`,
      { motivos, explicacion },
      'Operación cancelada. El contrato asociado quedó sin efecto y no se realizó ningún cobro.',
    );
    setCancelarTx(null);
  };

  const filtradas = transacciones.filter((t) => {
    if (filtro === 'todas') return true;
    return t.estado === filtro;
  });

  /** Servicios en custodia donde el usuario todavía no notificó el comienzo. */
  const pendientesInicio = transacciones.filter((t) => {
    if (
      t.estado !== 'en_custodia' ||
      t.fecha_fin_servicio ||
      t.fecha_inicio_servicio_at
    ) {
      return false;
    }
    if (user && t.id_cliente === user.id_usuario) {
      return !t.fecha_inicio_servicio_cliente;
    }
    if (user && t.id_proveedor === user.id_usuario) {
      return !t.fecha_inicio_servicio_proveedor;
    }
    return false;
  });

  const ocupado = (id: string) => accionando !== null && accionando.startsWith(id);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Mis Transacciones</h1>
        <p className="text-slate-400 mt-1">
          Ofertas, pagos en custodia y conformidad del servicio
        </p>
      </div>

      {pendientesInicio.length > 0 && (
        <Card className="mb-6 border-cyan-500/50 bg-gradient-to-r from-cyan-500/15 via-blue-500/10 to-transparent">
          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-500/20">
                <Handshake className="h-6 w-6 text-cyan-300" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">
                  ¿Comenzó el servicio?
                </h2>
                <p className="text-sm text-slate-300">
                  Notificá el inicio para activar el anticipo del 30%. Cuando
                  ambas partes lo notifiquen empieza el conteo de 72 horas.
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {pendientesInicio.map((t) => {
                const busy = ocupado(t.id_transaccion);
                return (
                  <div
                    key={t.id_transaccion}
                    className="flex flex-col gap-2 rounded-lg border border-slate-700/70 bg-slate-900/50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {t.servicio?.nombre || 'Servicio'}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatCurrency(t.monto_acordado)}
                        {t.hitos?.length
                          ? ` · ${t.hitos.length} cuotas`
                          : ''}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        accion(
                          t.id_transaccion,
                          'post',
                          `/transacciones/${t.id_transaccion}/inicio-servicio`,
                          undefined,
                          'Comenzó el Servicio notificado. Cuando ambas partes confirmen, inicia el conteo para la liberación anticipada del 30% (servicios mayores a 3 días).',
                        )
                      }
                      className="shrink-0 bg-gradient-to-r from-cyan-500 to-blue-600 font-bold text-white shadow-[0_0_16px_rgba(34,211,238,0.35)] hover:from-cyan-400 hover:to-blue-500"
                    >
                      {busy ? (
                        <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                      ) : (
                        <Handshake className="mr-1 h-4 w-4" />
                      )}
                      Comenzó el Servicio
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {transacciones.some((t) => t.estado === 'en_custodia') && (
        <Card className="mb-6">
          <div className="p-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              <strong className="text-white">
                ¿Cómo funciona el comienzo del servicio?
              </strong>{' '}
              Cliente y proveedor notifican cuando el trabajo empieza; el
              inicio efectivo es la <strong>segunda notificación</strong>. A
              las <strong>72 horas calendario</strong> desde ese inicio se
              libera automáticamente el <strong>30%</strong> al proveedor (en
              horario bancario hábil). El resto del pago se libera con la
              conformidad, como siempre.{' '}
              <Link
                href="/ayuda/comienzo-del-servicio"
                className="text-cyan-400 hover:text-cyan-300"
              >
                Saber más
              </Link>
            </p>
          </div>
        </Card>
      )}

      {msg && (
        <div
          className={`mb-4 px-4 py-3 rounded-lg text-sm ${
            msg.tipo === 'ok'
              ? 'bg-green-500/10 border border-green-500/30 text-green-400'
              : 'bg-red-500/10 border border-red-500/30 text-red-400'
          }`}
        >
          {msg.texto}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTROS.map((f) => (
          <button
            key={f}
            onClick={() => setFiltro(f)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filtro === f
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-white'
            }`}
          >
            {f === 'todas' ? 'Todas' : f.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-slate-800/50 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtradas.length === 0 ? (
        <Card>
          <div className="text-center py-12">
            <CreditCard className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">Sin transacciones</h2>
            <p className="text-slate-400">Tus transacciones aparecerán aquí cuando contrates un servicio.</p>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtradas.map((t) => {
            const Icon = estadoIcons[t.estado] || Clock;
            const esCliente = !!user && t.id_cliente === user.id_usuario;
            const esProveedor = !!user && t.id_proveedor === user.id_usuario;
            const busy = ocupado(t.id_transaccion);
            const puedeParcelar =
              esProveedor &&
              t.tipo_servicio === 'max' &&
              t.monto_acordado >= monto_maximo_pago_unico &&
              (!t.hitos || t.hitos.length === 0);
            const yaNotifiqueInicio =
              (esCliente && !!t.fecha_inicio_servicio_cliente) ||
              (esProveedor && !!t.fecha_inicio_servicio_proveedor);
            const inicioConfirmado = !!t.fecha_inicio_servicio_at;
            const inicioSinConfirmar =
              t.estado === 'en_custodia' &&
              !t.fecha_fin_servicio &&
              !inicioConfirmado &&
              (!!t.fecha_inicio_servicio_cliente ||
                !!t.fecha_inicio_servicio_proveedor);
            const liberacionAnticipadaEstimada = t.fecha_inicio_servicio_at
              ? new Date(
                  new Date(t.fecha_inicio_servicio_at).getTime() +
                    72 * 60 * 60 * 1000,
                )
              : null;
            const duracionSuperaTresDias =
              t.fecha_fin_estimada && liberacionAnticipadaEstimada
                ? new Date(t.fecha_fin_estimada) >
                  liberacionAnticipadaEstimada
                : false;

            const mostrarEstadoInicio =
              (t.estado === 'en_custodia' && !t.fecha_fin_servicio) ||
              !!t.fecha_inicio_servicio_cliente ||
              !!t.fecha_inicio_servicio_proveedor ||
              !!t.fecha_inicio_servicio_at;

            return (
              <Card
                key={t.id_transaccion}
                id={`tx-${t.id_transaccion}`}
                className="scroll-mt-24"
              >
                <div className="flex items-center gap-4">
                  <div className={`p-3 rounded-lg ${estadoColors[t.estado] || 'text-slate-400 bg-slate-700/50'}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-white">
                      {t.servicio?.nombre || 'Servicio'}
                    </h3>
                    <p className="text-sm text-slate-400">
                      {t.descripcion || `Transacción #${t.id_transaccion.slice(0, 8)}`}
                    </p>
                    <div className="flex flex-wrap gap-3 mt-1 text-xs text-slate-500">
                      <span>{esCliente ? 'Sos cliente' : esProveedor ? 'Sos proveedor' : ''}</span>
                      {t.fecha_limite_conformidad && !t.fecha_conformidad && (
                        <span className="text-yellow-500/80">
                          Conformidad hasta: {formatDate(t.fecha_limite_conformidad)}
                        </span>
                      )}
                      {t.fecha_liberacion_programada && !t.fecha_liberacion && (
                        <span className="text-cyan-400/80">
                          Liberación: {formatDate(t.fecha_liberacion_programada)}
                        </span>
                      )}
                      {t.fondos_retenidos && (
                        <span className="text-orange-400 font-medium">Fondos retenidos</span>
                      )}
                      {typeof t.conformidad_porcentaje === 'number' &&
                        t.conformidad_porcentaje < 100 && (
                          <span className="text-orange-400">
                            Conformidad parcial: {t.conformidad_porcentaje}%
                          </span>
                        )}
                      {t.fecha_inicio_servicio_at && (
                        <span className="text-cyan-400/80">
                          Inicio del servicio: {formatDate(t.fecha_inicio_servicio_at)}
                        </span>
                      )}
                      {t.fecha_liberacion_anticipada_at && (
                        <span className="text-green-400/80">
                          30% anticipado: {formatDate(t.fecha_liberacion_anticipada_at)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-white">{formatCurrency(t.monto_acordado)}</p>
                    <p className="text-xs text-slate-500">{formatDate(t.fecha_creacion)}</p>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${estadoColors[t.estado] || 'text-slate-400 bg-slate-700/50'}`}>
                    {t.estado.replace('_', ' ')}
                  </span>
                </div>

                {t.hitos && t.hitos.length > 0 && (
                  <div className="mt-4">
                    <div className="text-xs font-medium text-slate-300 mb-1">
                      Cuotas / Hitos ({t.hitos?.length})
                    </div>
                    <div className="overflow-x-auto">
                      <div
                        role="table"
                        aria-label="Cuotas e hitos"
                        className="grid min-w-[620px] grid-cols-6 gap-2 text-xs"
                      >
                        <div role="row" className="contents">
                          <div role="columnheader" className="bg-slate-700/40 px-2 py-1 rounded text-center">
                            <span className="text-slate-400">N°</span>
                          </div>
                          <div role="columnheader" className="bg-slate-700/40 px-2 py-1 rounded text-center">
                            <span className="text-slate-400">Vencimiento</span>
                          </div>
                          <div role="columnheader" className="bg-slate-700/40 px-2 py-1 rounded text-right">
                            <span className="text-slate-400">Valor</span>
                          </div>
                          <div role="columnheader" className="bg-slate-700/40 px-2 py-1 rounded text-center">
                            <span className="text-slate-400">Estado</span>
                          </div>
                          <div role="columnheader" className="bg-slate-700/40 px-2 py-1 rounded text-center">
                            <span className="text-slate-400">Cancelar</span>
                          </div>
                          <div role="columnheader" className="bg-slate-700/40 px-2 py-1 rounded text-center">
                            <span className="text-slate-400">Pagar</span>
                          </div>
                        </div>
                        {t.hitos?.map((h) => {
                          const puedeCancelar =
                            (esCliente || esProveedor) && cuotaCancelable(t, h);
                          const puedePagar =
                            h.estado === 'pendiente' && !h.pagado;
                          return (
                            <div key={h.id_hito} role="row" className="contents">
                              <div role="cell" className="bg-slate-800/50 border border-slate-700/50 px-2 py-1 rounded flex items-center justify-center">
                                <span className="text-cyan-400 text-center block">{h.numero_hito}</span>
                              </div>
                              <div
                                role="cell"
                                className={`bg-slate-800/50 border border-slate-700/50 px-2 py-1 rounded text-center flex items-center justify-center ${
                                  h.estado === 'pendiente' ? 'text-yellow-400' : 'text-slate-400'
                                }`}
                              >
                                {h.fecha_limite ? formatDate(h.fecha_limite) : '—'}
                              </div>
                              <div role="cell" className="bg-slate-800/50 border border-slate-700/50 px-2 py-1 rounded text-right flex items-center justify-end">
                                {formatCurrency(h.monto)}
                              </div>
                              <div
                                role="cell"
                                className={`bg-slate-800/50 border border-slate-700/50 px-2 py-1 rounded text-center flex items-center justify-center ${
                                  h.pagado
                                    ? 'text-cyan-400'
                                    : h.estado === 'cancelado'
                                      ? 'text-red-400'
                                      : h.estado === 'liberado'
                                        ? 'text-green-400'
                                        : h.estado === 'conformado'
                                          ? 'text-cyan-400'
                                          : h.estado === 'completado'
                                            ? 'text-blue-400'
                                            : 'text-slate-400'
                                }`}
                              >
                                {h.pagado ? 'pagado' : h.estado.replace('_', ' ')}
                              </div>
                              <div role="cell" className="bg-slate-800/50 border border-slate-700/50 px-2 py-1 rounded flex items-center justify-center">
                                {puedeCancelar && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!!accionando}
                                    title={`Cancelar cuota #${h.numero_hito}`}
                                    onClick={() => setCancelarHito({ transaccion: t, hito: h })}
                                    className="w-full whitespace-nowrap"
                                  >
                                    Cancelar
                                  </Button>
                                )}
                              </div>
                              <div role="cell" className="bg-slate-800/50 border border-slate-700/50 px-2 py-1 rounded flex items-center justify-center">
                                {puedePagar && (
                                  <Button
                                    size="sm"
                                    title={`Pagar cuota #${h.numero_hito}`}
                                    onClick={() =>
                                      router.push(
                                        `/checkout?id_transaccion=${t.id_transaccion}&id_hito=${h.id_hito}`,
                                      )
                                    }
                                    className="w-full whitespace-nowrap bg-cyan-500 font-semibold text-white hover:bg-cyan-400"
                                  >
                                    Pagar
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {mostrarEstadoInicio && (
                  <div className="mt-4 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">
                        Estado del inicio del servicio
                      </p>
                      {inicioConfirmado ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-green-400/30 bg-green-400/10 px-2 py-0.5 text-xs text-green-300">
                          <CheckCircle className="h-3.5 w-3.5" />
                          Inicio confirmado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2 py-0.5 text-xs text-yellow-300">
                          <Clock className="h-3.5 w-3.5" />
                          Esperando confirmación
                        </span>
                      )}
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="flex items-start gap-2 rounded-lg bg-slate-800/60 px-3 py-2">
                        {t.fecha_inicio_servicio_cliente ? (
                          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-400" />
                        ) : (
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-300">
                            Cliente
                          </p>
                          {t.fecha_inicio_servicio_cliente ? (
                            <>
                              <p className="text-sm text-white">
                                Confirmó el comienzo
                              </p>
                              <p className="text-xs text-slate-400">
                                {formatDateTime(
                                  t.fecha_inicio_servicio_cliente,
                                )}
                              </p>
                            </>
                          ) : (
                            <p className="text-sm text-slate-400">
                              Todavía no notificó
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-start gap-2 rounded-lg bg-slate-800/60 px-3 py-2">
                        {t.fecha_inicio_servicio_proveedor ? (
                          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-400" />
                        ) : (
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-300">
                            Proveedor
                          </p>
                          {t.fecha_inicio_servicio_proveedor ? (
                            <>
                              <p className="text-sm text-white">
                                Confirmó el comienzo
                              </p>
                              <p className="text-xs text-slate-400">
                                {formatDateTime(
                                  t.fecha_inicio_servicio_proveedor,
                                )}
                              </p>
                            </>
                          ) : (
                            <p className="text-sm text-slate-400">
                              Todavía no notificó
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    {inicioConfirmado && t.fecha_inicio_servicio_at && (
                      <p className="mt-3 text-xs text-cyan-300">
                        Inicio efectivo: {formatDateTime(t.fecha_inicio_servicio_at)}
                      </p>
                    )}
                    {t.estado === 'en_custodia' &&
                      !t.fecha_fin_servicio &&
                      !yaNotifiqueInicio &&
                      (esCliente || esProveedor) && (
                        <div className="mt-3">
                          <Tooltip texto={TOOLTIP_COMIENZO}>
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                accion(
                                  t.id_transaccion,
                                  'post',
                                  `/transacciones/${t.id_transaccion}/inicio-servicio`,
                                  undefined,
                                  'Comienzo notificado. Cuando ambas partes confirmen, inicia el conteo para la liberación anticipada del 30% (servicios mayores a 3 días).',
                                )
                              }
                            >
                              {busy ? (
                                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                              ) : (
                                <Handshake className="mr-1 h-4 w-4" />
                              )}
                              {inicioSinConfirmar
                                ? 'Confirmar comienzo del servicio'
                                : 'Notificar comienzo del servicio'}
                            </Button>
                          </Tooltip>
                        </div>
                      )}
                    {t.estado === 'en_custodia' &&
                      !t.fecha_fin_servicio &&
                      inicioSinConfirmar &&
                      yaNotifiqueInicio && (
                        <p className="mt-3 text-xs text-slate-400">
                          Comienzo notificado — esperando la confirmación de la
                          otra parte…
                        </p>
                      )}
                  </div>
                )}

                {/* Acciones según estado y rol */}
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-700/60">
                  {t.estado === 'pendiente' && esProveedor && (
                    <>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          accion(t.id_transaccion, 'post', `/transacciones/${t.id_transaccion}/aceptar`, undefined, 'Oferta aceptada. El cliente ya puede pagar.')
                        }
                      >
                        {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-1" />}
                        Aceptar oferta
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          accion(t.id_transaccion, 'post', `/transacciones/${t.id_transaccion}/rechazar`, undefined, 'Oferta rechazada.')
                        }
                      >
                        <XCircle className="w-4 h-4 mr-1" />
                        Rechazar
                      </Button>
                      {puedeParcelar && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            setParcelarTx(t);
                            setNumeroCuotas('2');
                            setModal('parcelar');
                          }}
                        >
                          <RotateCcw className="w-4 h-4 mr-1" />
                          Parcelar en cuotas
                        </Button>
                      )}
                    </>
                  )}

                  {t.estado === 'pendiente' && esCliente && (
                    <span className="text-xs text-slate-400 self-center">
                      Esperando la aceptación del proveedor…
                    </span>
                  )}

                  {t.estado === 'en_proceso' && esCliente && (
                    <>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          const cuota = t.hitos?.find(
                            (h) => !h.pagado && !h.fecha_liberacion,
                          );
                          router.push(
                            cuota
                              ? `/checkout?id_transaccion=${t.id_transaccion}&id_hito=${cuota.id_hito}`
                              : `/checkout?id_transaccion=${t.id_transaccion}`,
                          );
                        }}
                      >
                        <CreditCard className="w-4 h-4 mr-1" />
                        {t.hitos?.length ? 'Pagar cuota' : 'Pagar con custodia'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setCancelarTx(t)}
                      >
                        <XCircle className="w-4 h-4 mr-1" />
                        Cancelar operación
                      </Button>
                    </>
                  )}

                  {t.estado === 'en_proceso' && esProveedor && (
                    <>
                      <span className="text-xs text-slate-400 self-center">
                        Esperando el pago del cliente…
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setCancelarTx(t)}
                      >
                        <XCircle className="w-4 h-4 mr-1" />
                        Cancelar Operación
                      </Button>
                      {puedeParcelar && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            setParcelarTx(t);
                            setNumeroCuotas('2');
                            setModal('parcelar');
                          }}
                        >
                          <RotateCcw className="w-4 h-4 mr-1" />
                          Parcelar en cuotas
                        </Button>
                      )}
                    </>
                  )}

                  {t.estado === 'en_custodia' &&
                    inicioConfirmado &&
                    !t.fecha_liberacion_anticipada_at && (
                      <span className="text-xs text-slate-400 self-center">
                        Servicio iniciado el {formatDate(t.fecha_inicio_servicio_at!)}
                        {duracionSuperaTresDias && liberacionAnticipadaEstimada && (
                          <>
                            {' '}
                            — el 30% se liberará el{' '}
                            {formatDate(
                              liberacionAnticipadaEstimada.toISOString(),
                            )}{' '}
                            en horario bancario
                          </>
                        )}
                      </span>
                    )}

                  {t.estado === 'en_custodia' && !t.fecha_fin_servicio && esProveedor && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        accion(
                          t.id_transaccion,
                          'post',
                          `/transacciones/${t.id_transaccion}/completar-servicio`,
                          undefined,
                          'Servicio finalizado. El cliente tiene 72 horas hábiles para dar conformidad.',
                        )
                      }
                    >
                      {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Handshake className="w-4 h-4 mr-1" />}
                      Marcar servicio completado
                    </Button>
                  )}

                  {t.estado === 'en_custodia' && !t.fecha_fin_servicio && esCliente && (
                    <span className="text-xs text-slate-400 self-center">
                      Pago en custodia. Esperando que el proveedor finalice el servicio…
                    </span>
                  )}

                  {t.estado === 'en_custodia' &&
                    t.fecha_fin_servicio &&
                    !t.fecha_conformidad &&
                    esCliente && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setTxModal(t);
                          setPorcentaje('100');
                          setComentario('');
                          setModal('conformidad');
                        }}
                      >
                        <CheckCircle className="w-4 h-4 mr-1" />
                        Dar conformidad
                      </Button>
                    )}

                  {t.estado === 'en_custodia' && t.fecha_fin_servicio && !t.fecha_conformidad && esProveedor && (
                    <span className="text-xs text-slate-400 self-center">
                      Esperando la conformidad del cliente…
                    </span>
                  )}

                  {(t.estado === 'en_disputa' || t.estado === 'completada') && esCliente && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setTxModal(t);
                        setMontoReembolso(String(t.monto_acordado));
                        setMotivoReembolso('');
                        setModal('reembolso');
                      }}
                    >
                      <Send className="w-4 h-4 mr-1" />
                      Solicitar reembolso
                    </Button>
                  )}

                  {t.estado === 'completada' && t.fecha_liberacion && (
                    <span className="text-xs text-green-400/80 self-center">
                      Pago liberado el {formatDate(t.fecha_liberacion)}
                      {typeof t.monto_liberado === 'number' &&
                        ` — proveedor recibió ${formatCurrency(t.monto_liberado)}`}
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal bienvenida comienzo del servicio (una sola vez) */}
      {modalComienzo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <CardTitle>El nuevo flujo del comienzo del servicio ya está activo</CardTitle>
            </div>
            <div className="space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed">
                Cuando el trabajo empieza, ambas partes notifican desde su
                dashboard. El inicio efectivo es la{' '}
                <strong className="text-white">segunda notificación</strong>. A
                las <strong className="text-white">72 horas calendario</strong>{' '}
                desde ese inicio, el <strong className="text-white">30%</strong>{' '}
                del pago se libera automáticamente al proveedor (en horario
                bancario hábil). El resto del pago se libera con la
                conformidad, como siempre.
              </p>
              <Link
                href="/ayuda/comienzo-del-servicio"
                className="text-cyan-400 hover:text-cyan-300 text-sm"
              >
                Ver la ayuda completa
              </Link>
              <div className="flex justify-end">
                <Button
                  onClick={() => {
                    setModalComienzo(false);
                    try {
                      localStorage.setItem(MODAL_COMIENZO_KEY, '1');
                    } catch {}
                  }}
                >
                  Entendido
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Modal conformidad */}
      {modal === 'conformidad' && txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <CardTitle>Conformidad del servicio</CardTitle>
              <button onClick={() => setModal(null)} className="text-slate-400 hover:text-white" aria-label="Cerrar">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-400">
                Monto en custodia: <span className="text-white font-semibold">{formatCurrency(txModal.monto_acordado)}</span>.
                Al confirmar, el pago se libera al proveedor en 24 horas hábiles
                (se deduce la comisión del {comision_porcentaje}%). Si el proveedor conectó su cuenta de
                Mercado Pago, la acreditación es directa en esa cuenta; si no, queda
                disponible en la plataforma con los mismos plazos. Si el trabajo está
                incompleto, indicá un porcentaje menor a 100: esa parte queda
                retenida y se abre una disputa.
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1">Porcentaje conforme (1-100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={porcentaje}
                  onChange={(e) => setPorcentaje(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1">Comentario (opcional)</label>
                <textarea
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Contanos cómo quedó el trabajo…"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setModal(null)}>
                  Cancelar
                </Button>
                <Button className="flex-1" onClick={enviarConformidad} disabled={!!accionando}>
                  {accionando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                  Confirmar conformidad
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Modal reembolso */}
      {modal === 'reembolso' && txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <CardTitle>Solicitar reembolso</CardTitle>
              <button onClick={() => setModal(null)} className="text-slate-400 hover:text-white" aria-label="Cerrar">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-400">
                El reembolso se devuelve al medio de pago original dentro de los
                10 días hábiles de su aprobación.
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1">Monto a reembolsar ($)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={montoReembolso}
                  onChange={(e) => setMontoReembolso(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1">Motivo</label>
                <textarea
                  value={motivoReembolso}
                  onChange={(e) => setMotivoReembolso(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Explicá por qué solicitás el reembolso…"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setModal(null)}>
                  Cancelar
                </Button>
                <Button className="flex-1" onClick={enviarReembolso} disabled={!!accionando}>
                  {accionando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  Enviar solicitud
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      <CancelarOperacionModal
        open={!!cancelarTx}
        rol={
          cancelarTx && user && cancelarTx.id_proveedor === user.id_usuario
            ? 'proveedor'
            : 'cliente'
        }
        servicio={cancelarTx?.servicio?.nombre}
        loading={!!accionando}
        onClose={() => setCancelarTx(null)}
        onConfirm={confirmarCancelacion}
      />

      <ConfirmDialog
        open={!!cancelarHito}
        titulo={
          cancelarHito
            ? `Cancelar cuota #${cancelarHito.hito.numero_hito}`
            : 'Cancelar cuota'
        }
        mensaje={(() => {
          if (!cancelarHito) return '';
          const posteriores = (cancelarHito.transaccion.hitos ?? []).filter(
            (h) =>
              h.numero_hito > cancelarHito.hito.numero_hito && h.estado !== 'cancelado',
          );
          const detallePosteriores =
            posteriores.length > 0
              ? ` También se cancelarán las cuotas posteriores: ${posteriores
                  .map((h) => `#${h.numero_hito}`)
                  .join(', ')}.`
              : '';
          return `Se cancelará la cuota #${cancelarHito.hito.numero_hito} (${formatCurrency(
            cancelarHito.hito.monto,
          )})${detallePosteriores} Esta acción no se puede deshacer.`;
        })()}
        confirmLabel="Sí, cancelar cuota"
        cancelLabel="Volver"
        variant="danger"
        loading={!!accionando}
        onConfirm={() => {
          void confirmarCancelarHito();
        }}
        onCancel={() => setCancelarHito(null)}
      />

      {/* Modal parcelar en cuotas */}
      {modal === 'parcelar' && parcelarTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <CardTitle>Parcelar en cuotas</CardTitle>
              <button
                onClick={() => {
                  setModal(null);
                  setParcelarTx(null);
                }}
                className="text-slate-400 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-400">
                Monto total del contrato:{' '}
                <span className="text-white font-semibold">
                  {formatCurrency(parcelarTx.monto_acordado)}
                </span>{' '}
                <span className="text-xs text-slate-400">
                  {(`pago único obligatorio si < $${monto_maximo_pago_unico.toLocaleString('es-AR')}`)}
                </span>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1">
                  Cantidad de cuotas / hitos (2 a 10)
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setNumeroCuotas(String(Math.max(2, parseInt(numeroCuotas, 10) - 1 || 2)))
                    }
                  >
                    -
                  </Button>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={numeroCuotas}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      if (Number.isNaN(n)) {
                        setNumeroCuotas('2');
                        return;
                      }
                      setNumeroCuotas(String(Math.min(10, Math.max(2, n))));
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-center focus:outline-none focus:border-cyan-500"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setNumeroCuotas(String(Math.min(10, parseInt(numeroCuotas, 10) + 1 || 3)))
                    }
                  >
                    +
                  </Button>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Valor estimado por cuota:{' '}
                  {formatCurrency(
                    Math.round(
                      ((parcelarTx.monto_acordado as number) /
                        parseInt(numeroCuotas, 10)) *
                        100,
                    ) / 100,
                  )}
                </p>
              </div>

              <p className="text-xs text-slate-400">
                La cuota 1 vence el día de la creación del contrato; las
                siguientes vencen cada 30 días. Cada hito funciona como un pago
                de servicio único con su propia liberación de fondos.
              </p>

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setModal(null);
                    setParcelarTx(null);
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  className="flex-1"
                  onClick={enviarParcelar}
                  disabled={!!accionando}
                >
                  {accionando ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4 mr-2" />
                  )}
                  Confirmar parcelado
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
