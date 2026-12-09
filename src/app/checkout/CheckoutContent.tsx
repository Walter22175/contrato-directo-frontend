'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Card, CardTitle } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api, { extractData, mensajeError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { iconoServicio } from '@/lib/iconos';
import { CreditCard, Banknote, Shield, AlertCircle, Loader2, CheckCircle, ArrowLeft, XCircle } from 'lucide-react';
import type { Transaccion, HitoCuota } from '@/types';
import { useStepTimer } from '@/hooks/useStepTimer';
import { StepTimerCard } from '@/components/checkout/TimerDisplay';
import { useFunnelAnalytics } from '@/hooks/useFunnelAnalytics';
import CancelarOperacionModal from '@/components/transacciones/CancelarOperacionModal';

const mpPublicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY || 'TEST-xxxxxxxxxxxxxxxx';

interface MercadoPagoCheckoutEvent {
  message?: string;
}

interface MercadoPagoBrick {
  on(event: string, callback: (payload?: MercadoPagoCheckoutEvent) => void): void;
}

interface MercadoPagoInstance {
  checkout(options: {
    preference: { id: string };
    render: { containerId: string; label: string };
    autoOpen: boolean;
  }): MercadoPagoBrick;
}

interface MercadoPagoSDK {
  new (publicKey: string, options: { locale: string }): MercadoPagoInstance;
}

declare global {
  interface Window {
    MercadoPago?: MercadoPagoSDK;
  }
}

interface PreferenciaCheckout {
  id?: string;
  preference_id?: string;
  init_point?: string;
  sandbox_init_point?: string;
  modo_simulacion?: boolean;
  transferencia?: { cbu?: string; alias?: string };
  id_transaccion?: string;
  id_hito?: number;
  numero_hito?: number;
  monto_total?: number;
  comision_porcentaje?: number;
  comision_monto?: number;
  neto_proveedor?: number;
}

export function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idTransaccion = searchParams.get('id_transaccion') || searchParams.get('id');
  const idHitoParam = searchParams.get('id_hito');
  const idHito = idHitoParam ? Number(idHitoParam) : undefined;

  const [transaccion, setTransaccion] = useState<Transaccion | null>(null);
  const [hito, setHito] = useState<HitoCuota | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metodoPago, setMetodoPago] = useState<'tarjeta' | 'transferencia'>('tarjeta');
  const [mpInstance, setMpInstance] = useState<MercadoPagoInstance | null>(null);
  const [checkoutRendered, setCheckoutRendered] = useState(false);
  const [preferencia, setPreferencia] = useState<PreferenciaCheckout | null>(null);
  const [cancelarOpen, setCancelarOpen] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const checkoutContainerRef = useRef<HTMLDivElement>(null);
  
  // Timer automático con tracking de pasos
  const {
    tiempoActual,
    pasoActual,
    obtenerTiempoTotal,
  } = useStepTimer({
    pasoInicial: 3,
    autoStart: true,
    onPasoChange: async (paso, duracion) => {
      if (idTransaccion) {
        await api.post('/metricas/paso', { id_transaccion: idTransaccion, paso: paso });
        await api.post('/metricas/tiempo', { id_transaccion: idTransaccion, tiempo_total_segundos: duracion });
      }
    },
  });
  
  // Funnel Analytics
  const { trackPasoCompletado, trackError } = useFunnelAnalytics(idTransaccion);

  useEffect(() => {
    if (!idTransaccion) {
      setError('ID de transacción no encontrado');
      setLoading(false);
      return;
    }

    const fetchTransaccion = async () => {
      try {
        const [resTx, resHito] = await Promise.all([
          api.get(`/transacciones/${idTransaccion}`),
          idHito ? api.get(`/hitos/${idHito}`) : Promise.resolve(null),
        ]);
        const data = extractData<Transaccion>(resTx);
        setTransaccion(data);
        if (resHito) {
          const dataHito = extractData<HitoCuota>(resHito);
          if (dataHito.id_transaccion && dataHito.id_transaccion !== idTransaccion) {
            setError('La cuota seleccionada no pertenece a esta transacción');
          }
          setHito(dataHito);
        } else if (data.hitos && data.hitos.length > 0) {
          // Operación parcelada sin cuota en la URL: se toma la primera
          // cuota pendiente (la 1ª es el pago inicial del servicio).
          const cuotaPendiente = data.hitos.find(
            (h) => !h.pagado && !h.fecha_liberacion,
          );
          if (cuotaPendiente) {
            router.replace(
              `/checkout?id_transaccion=${idTransaccion}&id_hito=${cuotaPendiente.id_hito}`,
            );
            return;
          }
        }
        await api.post('/metricas/paso', { id_transaccion: idTransaccion, paso: 3 });
      } catch {
        setError('Error al cargar la transacción');
      } finally {
        setLoading(false);
      }
    };
    fetchTransaccion();
  }, [idTransaccion, idHito, router]);

  useEffect(() => {
    const loadMercadoPago = async () => {
      if (typeof window !== 'undefined' && !window.MercadoPago) {
        const script = document.createElement('script');
        script.src = 'https://sdk.mercadopago.com/js/v2';
        script.async = true;
        script.onload = () => {
          if (window.MercadoPago) {
            const mp = new window.MercadoPago(mpPublicKey, { locale: 'es-AR' });
            setMpInstance(mp);
          }
        };
        document.head.appendChild(script);
      } else if (window.MercadoPago) {
        const mp = new window.MercadoPago(mpPublicKey, { locale: 'es-AR' });
        setMpInstance(mp);
      }
    };
    loadMercadoPago();
  }, []);

  const [creandoPreferencia, setCreandoPreferencia] = useState(false);
  const [preferenciaError, setPreferenciaError] = useState<string | null>(null);
  const preferenciaSolicitudRef = useRef(0);

  const crearPreferencia = useCallback(async () => {
    if (!idTransaccion) return;
    const solicitud = ++preferenciaSolicitudRef.current;
    setCreandoPreferencia(true);
    setPreferenciaError(null);
    try {
      const res = await api.post('/pagos/crear-checkout-mercadopago', {
        id_transaccion: idTransaccion,
        ...(idHito ? { id_hito: idHito } : {}),
      });
      if (solicitud !== preferenciaSolicitudRef.current) return;
      setPreferencia(extractData<PreferenciaCheckout>(res));
    } catch (e) {
      if (solicitud !== preferenciaSolicitudRef.current) return;
      console.error('Error creando checkout:', e);
      setPreferenciaError(
        mensajeError(e, 'No pudimos iniciar el pago. Intentá nuevamente.'),
      );
      trackError(3, e instanceof Error ? e.message : 'Error desconocido');
    } finally {
      if (solicitud === preferenciaSolicitudRef.current) {
        setCreandoPreferencia(false);
      }
    }
  }, [idTransaccion, idHito, trackError]);

  const cuotaYaAbonada = !!hito?.pagado || !!hito?.fecha_liberacion;
  const puedePagar =
    !cuotaYaAbonada &&
    (transaccion?.estado === 'en_proceso' ||
      (!!idHito && transaccion?.estado === 'en_custodia'));

  useEffect(() => {
    preferenciaSolicitudRef.current += 1;
    setPreferencia(null);
    setCheckoutRendered(false);
    setCreandoPreferencia(false);
    setPreferenciaError(null);
  }, [idTransaccion, idHito]);

  // La preferencia se solicita siempre, sin esperar al SDK de Mercado Pago:
  // en modo demostración la respuesta trae modo_simulacion y el botón de
  // simulación queda disponible aunque el SDK no cargue.
  useEffect(() => {
    if (metodoPago !== 'tarjeta') return;
    if (
      !puedePagar ||
      !transaccion ||
      preferencia ||
      creandoPreferencia ||
      preferenciaError
    ) {
      return;
    }
    void crearPreferencia();
  }, [
    metodoPago,
    puedePagar,
    transaccion,
    preferencia,
    creandoPreferencia,
    preferenciaError,
    crearPreferencia,
  ]);

  const renderCheckout = useCallback(() => {
    if (!mpInstance || !checkoutContainerRef.current) return;
    if (!preferencia || preferencia.modo_simulacion) return;

    const preferenceId = preferencia.preference_id || preferencia.id;
    if (!preferenceId) {
      trackError(3, 'No se obtuvo preference_id');
      setError('Error al iniciar el pago');
      return;
    }

    try {
      const checkout = mpInstance.checkout({
        preference: { id: preferenceId },
        render: {
          containerId: 'mercadopago-checkout',
          label: 'Pagar',
        },
        autoOpen: true,
      });

      checkout.on('ready', () => {
        setCheckoutRendered(true);
        trackPasoCompletado(3, { evento: 'checkout_rendered', preference_id: preferenceId });
      });

      checkout.on('error', (err) => {
        console.error('MP Checkout error:', err);
        trackError(3, err?.message || 'Error en checkout MP', { preference_id: preferenceId });
        setError('Error al cargar el checkout. Intente nuevamente.');
      });
    } catch (e) {
      console.error('Error renderizando checkout MP:', e);
      setError('Error al cargar el checkout. Intente nuevamente.');
    }
  }, [mpInstance, preferencia, trackPasoCompletado, trackError]);

  useEffect(() => {
    if (
      mpInstance &&
      preferencia &&
      !preferencia.modo_simulacion &&
      !checkoutRendered
    ) {
      renderCheckout();
    }
  }, [mpInstance, preferencia, checkoutRendered, renderCheckout]);

  const simularPago = async () => {
    setProcessing(true);
    try {
      await api.post('/pagos/checkout/simular', {
        id_transaccion: idTransaccion,
        ...(idHito ? { id_hito: idHito } : {}),
      });
      trackPasoCompletado(3, { evento: 'pago_simulado' });
      handlePagoExitoso();
    } catch (e) {
      trackError(3, e instanceof Error ? e.message : 'Error simulando pago');
      setError('No se pudo simular el pago');
    } finally {
      setProcessing(false);
    }
  };

  const handlePagoExitoso = async () => {
    const tiempoTotal = obtenerTiempoTotal();
    const sufijoHito = idHito ? `&id_hito=${idHito}` : '';
    try {
      await api.post('/metricas/tiempo', { id_transaccion: idTransaccion, tiempo_total_segundos: tiempoTotal });
      await api.post('/metricas/paso', { id_transaccion: idTransaccion, paso: 4 });
      trackPasoCompletado(4, { evento: 'pago_exitoso', tiempo_total: tiempoTotal });
      router.push(`/checkout/exito?id_transaccion=${idTransaccion}${sufijoHito}&tiempo=${tiempoTotal}`);
    } catch {
      router.push(`/checkout/exito?id_transaccion=${idTransaccion}${sufijoHito}`);
    }
  };

  const cancelarOperacion = async (motivos: string[], explicacion: string) => {
    setCancelando(true);
    setCancelMsg(null);
    try {
      await api.post(`/transacciones/${idTransaccion}/cancelar-operacion`, {
        motivos,
        explicacion,
      });
      setTransaccion((actual) =>
        actual ? { ...actual, estado: 'cancelada' } : actual,
      );
      setCancelarOpen(false);
      setCancelMsg({
        tipo: 'ok',
        texto: 'Operación cancelada. No se realizó ningún cobro.',
      });
    } catch (e) {
      setCancelarOpen(false);
      setCancelMsg({
        tipo: 'error',
        texto: mensajeError(e, 'No se pudo cancelar la operación'),
      });
    } finally {
      setCancelando(false);
    }
  };

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center">
        <Loader2 className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin text-cyan-500" />
      </main>
    );
  }

  if (error && !transaccion) {
    return (
      <main className="flex-1 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <div className="text-center py-8">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">Error</h2>
            <p className="text-slate-400 mb-6">{error}</p>
            <Button onClick={() => router.back()}>Volver</Button>
          </div>
        </Card>
      </main>
    );
  }

  if (!transaccion) return null;

  // El cliente paga el monto acordado (o el de la cuota); la retención se
  // deduce del pago al proveedor
  const total = hito ? Number(hito.monto) : Number(transaccion.monto_acordado);
  const comision = hito
    ? total * Number(transaccion.comision_porcentaje ?? 8) / 100
    : (transaccion.comision_monto || (total * transaccion.comision_porcentaje / 100));
  const netoProveedor = Math.max(total - comision, 0);

  return (
    <main className="flex-1">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {[
              { label: 'Búsqueda', step: 1, icon: '🔍' },
              { label: 'Selección', step: 2, icon: '👤' },
              { label: 'Pago', step: 3, icon: '💳', active: true },
              { label: 'Confirmación', step: 4, icon: '✅' },
            ].map((s, i) => (
              <div key={s.label} className="flex items-center">
                <div className="flex items-center gap-2">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${
                    i < 2 ? 'bg-cyan-500 text-white' : i === 2 ? 'bg-cyan-500 text-white' : 'bg-slate-700 text-slate-500'
                  }`}>
                    {s.icon}
                  </div>
                  <span className={`hidden sm:block font-medium ${i <= 2 ? 'text-white' : 'text-slate-500'}`}>
                    {s.label}
                  </span>
                </div>
                {i < 3 && (
                  <div className={`w-16 h-0.5 mx-2 ${i < 2 ? 'bg-cyan-500' : 'bg-slate-700'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Timer Visual */}
        <StepTimerCard
          tiempoSegundos={tiempoActual}
          pasoActual={pasoActual}
          totalPasos={4}
          titulo="Tiempo en Paso de Pago"
          mostrarProgreso
          className="mb-6"
        />

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Resumen del Pedido */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <div className="flex items-center justify-between mb-4">
                <CardTitle>Resumen del Pedido</CardTitle>
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                  transaccion.estado === 'pendiente' ? 'text-yellow-400 bg-yellow-400/10' :
                  transaccion.estado === 'en_proceso' ? 'text-blue-400 bg-blue-400/10' : 'text-slate-500 bg-slate-700/50'
                }`}>
                  {transaccion.estado.replace('_', ' ')}
                </span>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-32 h-32 bg-cyan-500/10 border border-cyan-500/20 rounded-xl flex items-center justify-center flex-shrink-0">
                  {iconoServicio(transaccion.servicio?.nombre, transaccion.servicio?.categoria?.nombre) ? (
                    <Image
                      src={iconoServicio(transaccion.servicio?.nombre, transaccion.servicio?.categoria?.nombre)!}
                      alt=""
                      width={72}
                      height={72}
                      unoptimized
                      className="w-18 h-18 object-contain"
                    />
                  ) : (
                    <span className="text-5xl">🔧</span>
                  )}
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-white">{transaccion.servicio?.nombre || 'Servicio'}</h3>
                  <p className="text-sm text-slate-400">{transaccion.descripcion || 'Servicio profesional'}</p>
                  <div className="flex items-center gap-4 mt-2 text-sm text-slate-400">
                    <span>{transaccion.servicio?.categoria?.nombre || 'Servicio'}</span>
                    <span>Proveedor: {transaccion.proveedor?.nombre} {transaccion.proveedor?.apellido}</span>
                  </div>
                </div>
              </div>
            </Card>

            {transaccion.hitos && transaccion.hitos.length > 0 && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Cronograma de cuotas</CardTitle>
                  {hito && (
                    <span className="text-xs font-semibold uppercase tracking-wide text-cyan-400">
                      Estás pagando la cuota #{hito.numero_hito}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-400 mt-1">
                  El servicio se abona en {transaccion.hitos.length} cuotas de{' '}
                  {formatCurrency(Number(transaccion.hitos[0]?.monto ?? 0))} aproximados.
                  La primera cuota es el pago inicial; las siguientes vencen cada 30 días.
                </p>
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700 text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-2 text-left">N° Cuota</th>
                        <th className="py-2 text-right">Valor aproximado</th>
                        <th className="py-2 text-right">Vencimiento</th>
                        <th className="py-2 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transaccion.hitos.map((h) => {
                        const esActual = h.id_hito === hito?.id_hito;
                        return (
                          <tr
                            key={h.id_hito}
                            className={`border-b border-slate-800/60 ${
                              esActual ? 'bg-cyan-500/10' : ''
                            }`}
                          >
                            <td className="py-2 text-slate-300">
                              #{h.numero_hito}
                              {esActual && (
                                <span className="ml-2 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                                  Esta cuota
                                </span>
                              )}
                              {h.numero_hito === 1 && !esActual && (
                                <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                                  Pago inicial
                                </span>
                              )}
                            </td>
                            <td className="py-2 text-right text-white">
                              {formatCurrency(Number(h.monto))}
                            </td>
                            <td className="py-2 text-right text-slate-300">
                              {h.fecha_limite ? formatDate(h.fecha_limite) : '—'}
                            </td>
                            <td className="py-2 text-right">
                              <span
                                className={
                                  h.pagado
                                    ? 'text-cyan-400'
                                    : h.estado === 'liberado'
                                      ? 'text-green-400'
                                      : 'text-slate-400'
                                }
                              >
                                {h.pagado ? 'Pagada' : h.estado.replace('_', ' ')}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {cuotaYaAbonada && (
              <Card>
                <div className="flex items-start gap-3">
                  <CheckCircle className="w-6 h-6 text-green-400 flex-shrink-0" />
                  <div>
                    <CardTitle>Cuota ya abonada</CardTitle>
                    <p className="text-sm text-slate-400 mt-1">
                      La cuota {hito?.numero_hito ? `#${hito.numero_hito}` : ''} de esta
                      operación ya tiene un pago registrado. Podés volver a la lista de
                      cuotas para abonar la siguiente.
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => router.push('/dashboard/transacciones')}
                  className="w-full mt-4"
                  variant="secondary"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Volver a mis transacciones
                </Button>
              </Card>
            )}

            {puedePagar ? (
            <>
            <Card>
              <CardTitle>
                {hito ? `Pago de cuota #${hito.numero_hito}` : 'Método de Pago'}
              </CardTitle>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <button
                  onClick={() => {
                    setMetodoPago('tarjeta');
                    trackPasoCompletado(3, { metodo_pago: 'tarjeta' });
                  }}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    metodoPago === 'tarjeta'
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-700 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-6 h-6 text-cyan-400" />
                    <span className="font-medium text-white">Tarjeta Crédito/Débito</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">Visa, Mastercard, Amex, Cabal</p>
                </button>
                <button
                  onClick={() => {
                    setMetodoPago('transferencia');
                    trackPasoCompletado(3, { metodo_pago: 'transferencia' });
                  }}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    metodoPago === 'transferencia'
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-700 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Banknote className="w-6 h-6 text-green-400" />
                    <span className="font-medium text-white">Transferencia</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">Bancaria (CBU/CVU)</p>
                </button>
              </div>
            </Card>

            {/* Checkout Container */}
            <Card>
              <CardTitle>Checkout Seguro</CardTitle>
              <div className="mt-4">
                <Shield className="w-5 h-5 text-green-400 mr-2 inline-block" />
                <span className="text-sm text-slate-400">Datos protegidos con cifrado PCI DSS - Procesado por Mercado Pago</span>
              </div>

              {metodoPago === 'tarjeta' ? (
                preferenciaError ? (
                  <div className="mt-4 space-y-3 p-4 bg-slate-800/50 rounded-xl border border-red-500/30">
                    <div className="flex items-start gap-2 text-sm text-red-300">
                      <AlertCircle className="w-5 h-5 shrink-0" />
                      {preferenciaError}
                    </div>
                    <Button
                      onClick={() => setPreferenciaError(null)}
                      variant="outline"
                      className="w-full"
                    >
                      Reintentar
                    </Button>
                  </div>
                ) : preferencia?.modo_simulacion ? (
                  <div className="mt-4 space-y-4 p-4 bg-slate-800/50 rounded-xl border border-yellow-500/30">
                    <h4 className="font-semibold text-yellow-400">Modo demostración</h4>
                    <p className="text-slate-400 text-sm">
                      Mercado Pago no está configurado (sin MP_ACCESS_TOKEN). Podés simular
                      un pago aprobado para probar el flujo de custodia completo.
                    </p>
                    <Button onClick={simularPago} disabled={processing} className="w-full" size="lg">
                      {processing ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <CheckCircle className="w-4 h-4 mr-2" />
                      )}
                      Simular pago aprobado
                    </Button>
                  </div>
                ) : !preferencia ? (
                  <div className="mt-4 flex min-h-[200px] items-center justify-center gap-2 text-sm text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparando el checkout…
                  </div>
                ) : (
                  <div id="mercadopago-checkout" ref={checkoutContainerRef} className="mt-4 min-h-[200px]" />
                )
              ) : (
                <div className="mt-4 space-y-4 p-4 bg-slate-800/50 rounded-xl border border-slate-700">
                  <h4 className="font-semibold text-white">Transferencia Bancaria</h4>
                  <p className="text-slate-400 text-sm">
                    Al confirmar, recibirás los datos bancarios (CBU/CVU) para realizar la transferencia.
                    El pago se acredita en 1-24 hs hábiles.
                  </p>
                  <Button
                    onClick={async () => {
                      setProcessing(true);
                      try {
                        trackPasoCompletado(3, { metodo_pago: 'transferencia', evento: 'generar_datos_transferencia' });
                        const res = await api.post('/pagos/crear-checkout-mercadopago', { 
                          id_transaccion: idTransaccion,
                          ...(idHito ? { id_hito: idHito } : {}),
                          metodo: 'transferencia'
                        });
                        const data = extractData<PreferenciaCheckout>(res);
                        if (data?.transferencia) {
                          alert(`CBU: ${data.transferencia.cbu}\nAlias: ${data.transferencia.alias}\nMonto: ${formatCurrency(total)}`);
                          handlePagoExitoso();
                        }
                      } catch (e) {
                        trackError(3, e instanceof Error ? e.message : 'Error generando transferencia');
                        setError('Error al generar datos de transferencia');
                      } finally {
                        setProcessing(false);
                      }
                    }}
                    disabled={processing}
                    className="w-full"
                    size="lg"
                  >
                    {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : 'Generar Datos de Transferencia'}
                  </Button>
                </div>
              )}
            </Card>
            </>
            ) : (
              <Card>
                <CardTitle>Estado del pago</CardTitle>
                <div className="mt-4 space-y-3 text-sm text-slate-400">
              {transaccion.estado === 'en_proceso' && (
                <Button
                  onClick={() => {
                    setCancelMsg(null);
                    setCancelarOpen(true);
                  }}
                  variant="secondary"
                  className="w-full mt-4 border border-red-500/40 text-red-300 hover:border-red-400"
                  disabled={cancelando || processing}
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Cancelar operación
                </Button>
              )}

              {transaccion.estado === 'pendiente' && (
                    <p>
                      La oferta todavía no fue aceptada por el proveedor. Cuando la
                      acepte, vas a poder pagar con custodia.
                    </p>
                  )}
                  {transaccion.estado === 'en_custodia' && (
                    <>
                      <p className="text-cyan-400">
                        Tu pago está retenido en custodia hasta la conformidad.
                      </p>
                      {!transaccion.fecha_fin_servicio ? (
                        <p>Esperando que el proveedor marque la finalización del servicio.</p>
                      ) : !transaccion.fecha_conformidad ? (
                        <p>
                          Servicio finalizado. Conformidad hasta:{' '}
                          {transaccion.fecha_limite_conformidad
                            ? formatDate(transaccion.fecha_limite_conformidad)
                            : '—'}{' '}
                          — si no respondés, se da conformidad automática y el pago se
                          libera en 24 horas hábiles.
                        </p>
                      ) : (
                        <p>Conformidad registrada. El pago se liberará en 24 horas hábiles.</p>
                      )}
                    </>
                  )}
                  {transaccion.estado === 'en_disputa' && (
                    <p className="text-orange-400">
                      Conformidad parcial registrada: la parte aceptada se libera y el
                      resto queda retenido hasta la resolución de la disputa.
                    </p>
                  )}
                  {transaccion.estado === 'completada' && (
                    <p className="text-green-400">
                      Servicio completado y pago liberado al proveedor.
                    </p>
                  )}
                  {(transaccion.estado === 'cancelada' ||
                    transaccion.estado === 'reembolsada') && (
                    <p>Esta transacción fue {transaccion.estado.replace('_', ' ')}.</p>
                  )}
                  <Button
                    onClick={() => router.push('/dashboard/transacciones')}
                    variant="outline"
                    className="w-full"
                  >
                    Ver mis transacciones
                  </Button>
                </div>
              </Card>
            )}
          </div>

          {/* Sidebar - Detalle de Costos */}
          <div>
            <Card className="sticky top-24">
              <CardTitle>Detalle de Costos</CardTitle>
              {cancelMsg && (
                <div
                  className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
                    cancelMsg.tipo === 'ok'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-red-500/30 bg-red-500/10 text-red-300'
                  }`}
                >
                  {cancelMsg.texto}
                </div>
              )}
              <div className="mt-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">
                    {hito ? `Cuota #${hito.numero_hito}` : 'Servicio'}
                  </span>
                  <span className="text-white">{formatCurrency(total)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">
                    Retención plataforma ({transaccion.comision_porcentaje ?? 8}%)
                  </span>
                  <span className="text-white">{formatCurrency(comision)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Neto para el proveedor</span>
                  <span className="text-white">{formatCurrency(netoProveedor)}</span>
                </div>
                <hr className="border-slate-700" />
                <div className="flex justify-between text-lg font-bold">
                  <span className="text-white">Total a Pagar</span>
                  <span className="text-cyan-400">{formatCurrency(total)}</span>
                </div>
                <p className="text-xs text-slate-500 text-center">
                  La retención se deduce del pago al proveedor: no se suma a tu total. El
                  pago queda en custodia hasta que confirmes la conformidad del servicio.
                </p>
              </div>

              {transaccion.estado === 'pendiente' && (
                <Button
                  onClick={() => router.push(`/servicios/${transaccion.id_servicio}`)}
                  variant="outline"
                  className="w-full mt-4"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Volver a Selección
                </Button>
              )}
            </Card>
          </div>
        </div>
      </div>

      <CancelarOperacionModal
        open={cancelarOpen}
        rol="cliente"
        servicio={transaccion.servicio?.nombre}
        loading={cancelando}
        onClose={() => setCancelarOpen(false)}
        onConfirm={cancelarOperacion}
      />
    </main>
  );
}