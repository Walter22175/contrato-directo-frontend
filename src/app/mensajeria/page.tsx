'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth';
import { useNotificationStore } from '@/store/notifications';
import api, { extractData, mensajeError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import CancelarOperacionModal from '@/components/transacciones/CancelarOperacionModal';
import { useConfigPublica } from '@/hooks/useConfigPublica';
import {
  MessageSquare, Send, Plus, ArrowLeft, Clock, User,
  DollarSign, Check, CheckCheck, Loader2, X, Lock, BadgeCheck, Wallet,
  FileText, PenLine, Eye, Handshake, Megaphone, AlertCircle, Star, Briefcase, ArrowDownLeft
} from 'lucide-react';
import type { CanalComunicacion, MensajePrivado, Usuario, Presupuesto, Contrato, HitoCuota, Transaccion, Valoracion } from '@/types';

const UNIDADES_MEDIDA: { valor: string; etiqueta: string }[] = [
  { valor: 'hora', etiqueta: 'Por Hora' },
  { valor: 'm2', etiqueta: 'Por m2' },
  { valor: 'm3', etiqueta: 'Por m3' },
  { valor: 'boca', etiqueta: 'Por Boca' },
  { valor: 'sitio', etiqueta: 'Acordado en Sitio' },
  { valor: 'dia', etiqueta: 'Por Día' },
  { valor: 'semana', etiqueta: 'Por Semana' },
  { valor: 'mes', etiqueta: 'Por Mes' },
];

const DIAS_RESALTE_NO_LEIDO = 90;
const MS_POR_DIA = 86_400_000;
const INTERVALO_REFRESCO_MS = 8000;

const cuotaCancelable = (estadoTransaccion: string | undefined, h: HitoCuota) =>
  ['pendiente', 'en_proceso', 'en_custodia'].includes(estadoTransaccion ?? '') &&
  h.estado === 'pendiente' &&
  !h.pagado &&
  (!h.fecha_limite || new Date(h.fecha_limite).getTime() > Date.now());

const nombreCompleto = (persona?: { nombre?: string; apellido?: string } | null) =>
  [persona?.nombre, persona?.apellido].filter(Boolean).join(' ').trim();

export default function MensajeriaPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const { monto_maximo_servicio_rapido: topeServicioExpress, monto_maximo_pago_unico: topePagoUnico } = useConfigPublica();
  const [canales, setCanales] = useState<CanalComunicacion[]>([]);
  const [canalesLoading, setCanalesLoading] = useState(true);

  const [selectedCanal, setSelectedCanal] = useState<CanalComunicacion | null>(null);
  const [mensajes, setMensajes] = useState<MensajePrivado[]>([]);
  const [mensajesLoading, setMensajesLoading] = useState(false);
  const [nuevoMensaje, setNuevoMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Canal de consulta (abrir con proveedor)
  const [abrirConsulta, setAbrirConsulta] = useState(false);
  const [busquedaProveedor, setBusquedaProveedor] = useState('');
  const [resultadosProveedor, setResultadosProveedor] = useState<
    Array<{ id_usuario: string; nombre?: string; apellido?: string; rubro_principal?: string; sello_verificado?: boolean }>
  >([]);
  const [proveedorSeleccionado, setProveedorSeleccionado] = useState<{ id_usuario: string; nombre?: string; apellido?: string } | null>(null);
  const [mensajeInicial, setMensajeInicial] = useState('');
  const [creandoConsulta, setCreandoConsulta] = useState(false);

  // Presupuesto
  const [montoPresupuesto, setMontoPresupuesto] = useState('');
  const [unidadMedidaPresupuesto, setUnidadMedidaPresupuesto] = useState('');
  const [descripcionPresupuesto, setDescripcionPresupuesto] = useState('');
  const [numeroCuotasPresupuesto, setNumeroCuotasPresupuesto] = useState('2');
  const [enviandoPresupuesto, setEnviandoPresupuesto] = useState(false);
  const [iniciandoServicio, setIniciandoServicio] = useState<string | null>(null);
  const [confirmandoEnvioPresupuesto, setConfirmandoEnvioPresupuesto] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [pagandoId, setPagandoId] = useState<number | null>(null);
  // Acuerdo digital para presupuestos que superan el tope de Servicio Express
  const [contratoAcuerdo, setContratoAcuerdo] = useState<Contrato | null>(null);
  const [cuotasCanal, setCuotasCanal] = useState<HitoCuota[]>([]);
  // Cuotas calculadas al instante mientras el proveedor configura el presupuesto
  const cuotasPresupuesto = useMemo(() => {
    const monto = parseFloat(montoPresupuesto);
    const n = parseInt(numeroCuotasPresupuesto, 10);
    if (!monto || monto <= 0 || !n || n < 2) return [];
    const base = new Date();
    const montoCuota = Math.round((monto / n) * 100) / 100;
    return Array.from({ length: n }, (_, i) => ({
      numero: i + 1,
      fecha: new Date(base.getTime() + i * 30 * 24 * 60 * 60 * 1000),
      monto: montoCuota,
    }));
  }, [montoPresupuesto, numeroCuotasPresupuesto]);
  const [cargandoContrato, setCargandoContrato] = useState(false);
  const [modalAcuerdoAbierto, setModalAcuerdoAbierto] = useState(false);
  const [confirmandoFirma, setConfirmandoFirma] = useState(false);
  const [firmandoAcuerdo, setFirmandoAcuerdo] = useState(false);
  const [abriendoPdf, setAbriendoPdf] = useState(false);
  const [abriendoPdfPreview, setAbriendoPdfPreview] = useState(false);
  const [cancelarOperacionAbierto, setCancelarOperacionAbierto] = useState(false);
  const [cancelandoOperacion, setCancelandoOperacion] = useState(false);
  const [mensajeCancelacion, setMensajeCancelacion] = useState<string | null>(null);
  const [cancelarHito, setCancelarHito] = useState<HitoCuota | null>(null);
  const [cancelandoHito, setCancelandoHito] = useState(false);
  const [ajustando, setAjustando] = useState(false);
  const [ajusteAbierto, setAjusteAbierto] = useState(false);
  const [motivoAjuste, setMotivoAjuste] = useState('');
  const deepLinkProcesado = useRef(false);
  const mensajesRef = useRef<MensajePrivado[]>([]);
  const selectedCanalRef = useRef<number | null>(null);
  const [resaltadosNoLeidos, setResaltadosNoLeidos] = useState<Set<number>>(new Set());
  // Instante en que se montó la página: los mensajes de terceros que lleguen
  // después (aunque se marquen leídos en segundos) deben resaltarse hasta salir.
  const t0Ref = useRef<number>(0);
  const yoRef = useRef<string | null>(null);
  useEffect(() => {
    t0Ref.current = Date.now();
  }, []);
  useEffect(() => {
    yoRef.current = user?.id_usuario ?? null;
  }, [user]);

  const obtenerCanales = useCallback(async (): Promise<CanalComunicacion[]> => {
    if (!user?.id_usuario) return [];
    try {
      const res = await api.get('/mensajeria/canales');
      const data = extractData<{ data?: CanalComunicacion[] } | CanalComunicacion[] | null>(res);
      return Array.isArray(data) ? data : data?.data || [];
    } catch {
      return [];
    }
  }, [user?.id_usuario]);

  const fetchCanales = useCallback(async (): Promise<CanalComunicacion[]> => {
    if (!user?.id_usuario) return [];
    setCanalesLoading(true);
    try {
      const lista = await obtenerCanales();
      setCanales(lista);
      return lista;
    } finally {
      setCanalesLoading(false);
    }
  }, [user?.id_usuario, obtenerCanales]);

  useEffect(() => { fetchCanales(); }, [fetchCanales]);

  const refrescarCanalesEnSegundoPlano = useCallback(async () => {
    const lista = await obtenerCanales();
    setCanales(lista);
  }, [obtenerCanales]);

  useEffect(() => {
    const id = setInterval(() => { void refrescarCanalesEnSegundoPlano(); }, INTERVALO_REFRESCO_MS);
    return () => clearInterval(id);
  }, [refrescarCanalesEnSegundoPlano]);

  // Al volver a la pestaña, refrescar de inmediato: los timers en segundo
  // plano pueden quedar reducidos por el navegador y el mensaje "nuevo"
  // no llegaría a reflejarse en la lista.
  useEffect(() => {
    const alVisible = () => {
      if (document.visibilityState === 'visible') void refrescarCanalesEnSegundoPlano();
    };
    document.addEventListener('visibilitychange', alVisible);
    return () => document.removeEventListener('visibilitychange', alVisible);
  }, [refrescarCanalesEnSegundoPlano]);

  const notificaciones = useNotificationStore((s) => s.notificaciones);

  useEffect(() => {
    setResaltadosNoLeidos((prev) => {
      const nuevo = new Set(prev);
      let cambio = false;
      for (const c of canales) {
        if (nuevo.has(c.id_canal)) continue;
        const sinLeer = (c.mensajes_sin_leer ?? 0) > 0;
        const fecha = c.ultimo_mensaje?.fecha_envio;
        const msFecha = fecha ? new Date(fecha).getTime() : NaN;
        if (Number.isNaN(msFecha)) {
          if (sinLeer) {
            nuevo.add(c.id_canal);
            cambio = true;
          }
          continue;
        }
        // Dato corrupto (fecha muy en el futuro): no resaltar.
        if (msFecha > Date.now() + MS_POR_DIA) continue;
        // Llegó mientras esta página está abierta (aunque ya se haya marcado
        // leído: en la práctica se lee a los pocos segundos de llegar).
        const llegoAhora =
          msFecha >= t0Ref.current &&
          !!c.ultimo_mensaje?.id_emisor &&
          c.ultimo_mensaje.id_emisor !== yoRef.current;
        const dentroDeVentana = Date.now() - msFecha <= DIAS_RESALTE_NO_LEIDO * MS_POR_DIA;
        if (llegoAhora || (sinLeer && dentroDeVentana)) {
          nuevo.add(c.id_canal);
          cambio = true;
        }
      }
      return cambio ? nuevo : prev;
    });
  }, [canales]);

  // Búsqueda de proveedores por nombre para "Nueva consulta"
  useEffect(() => {
    const q = busquedaProveedor.trim();
    if (!abrirConsulta || q.length < 2) {
      setResultadosProveedor([]);
      return;
    }
    const id = setTimeout(async () => {
      try {
        const res = await api.get('/proveedores', { params: { q, por_pagina: 6 } });
        const data = extractData<{ data?: Array<{ id_usuario: string; nombre?: string; apellido?: string; rubro_principal?: string; sello_verificado?: boolean }> } | null>(res);
        setResultadosProveedor(data?.data ?? []);
      } catch {
        setResultadosProveedor([]);
      }
    }, 300);
    return () => clearTimeout(id);
  }, [busquedaProveedor, abrirConsulta]);

  const cargarMensajes = useCallback(async (idCanal: number) => {
    try {
      const res = await api.get(`/mensajeria/canales/${idCanal}/mensajes`);
      const data = extractData<{ data?: MensajePrivado[] } | MensajePrivado[] | null>(res);
      const lista = Array.isArray(data) ? data : data?.data || [];
      setMensajes(lista);
      mensajesRef.current = lista;
      selectedCanalRef.current = idCanal;
    } catch {
      setMensajes([]);
    } finally {
      setMensajesLoading(false);
    }
  }, []);

  // Marca como leídos los mensajes recibidos (no enviados por mí) de un canal
  const marcarLeidosDelCanal = async (idCanal: number, lista: MensajePrivado[]) => {
    const yo = user?.id_usuario;
    const sinLeer = lista.filter((m) => !m.leido && m.id_emisor !== yo);
    if (sinLeer.length === 0) return;
    await Promise.all(
      sinLeer.map((m) =>
        api.patch(`/mensajeria/canales/${idCanal}/mensajes/${m.id_mensaje}/leer`).catch(() => null),
      ),
    );
    setMensajes((prev) => prev.map((m) => (m.id_canal === idCanal && sinLeer.some((s) => s.id_mensaje === m.id_mensaje) ? { ...m, leido: true } : m)));
    setCanales((prev) => prev.map((c) => (c.id_canal === idCanal ? { ...c, mensajes_sin_leer: 0 } : c)));
    window.dispatchEvent(new Event('mensajeria:leidos'));
  };

  // Al salir de la página se marcan como leídos los mensajes del canal abierto
  useEffect(() => {
    return () => {
      const idCanal = selectedCanalRef.current;
      if (idCanal != null && mensajesRef.current.length > 0) {
        void marcarLeidosDelCanal(idCanal, mensajesRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cargarContrato = useCallback(async (idTransaccion: string): Promise<Contrato | null> => {
    setCargandoContrato(true);
    try {
      const res = await api.get('/contratos', {
        params: { id_transaccion: idTransaccion },
      });
      const data = extractData<Contrato[] | { data?: Contrato[] } | null>(res);
      const lista = Array.isArray(data) ? data : data?.data || [];
      const contrato = lista[0] ?? null;
      setContratoAcuerdo(contrato);
      return contrato;
    } catch {
      return null;
    } finally {
      setCargandoContrato(false);
    }
  }, []);

  const cargarHitos = useCallback(async (idTransaccion: string) => {
    try {
      const res = await api.get(`/hitos/transaccion/${idTransaccion}`);
      const data = extractData<HitoCuota[] | { data?: HitoCuota[] } | null>(res);
      setCuotasCanal(Array.isArray(data) ? data : data?.data || []);
    } catch {
      setCuotasCanal([]);
    }
  }, []);

  const refrescarCanal = useCallback(async (idCanal: number) => {
    try {
      const res = await api.get(`/mensajeria/canales/${idCanal}`);
      const data = extractData<CanalComunicacion | null>(res);
      if (data) {
        setSelectedCanal((prev) => (prev && prev.id_canal === idCanal ? data : prev));
        setCanales((prev) => prev.map((c) => (c.id_canal === idCanal ? { ...c, ...data } : c)));
        if (data.id_transaccion) {
          void cargarContrato(data.id_transaccion);
          void cargarHitos(data.id_transaccion);
        }
      }
    } catch {
      /* se ignora: la lista se refresca al volver */
    }
  }, [cargarContrato, cargarHitos]);

  // Mantener las cuotas/hitos sincronizadas con la transacción del canal abierto
  useEffect(() => {
    if (selectedCanal?.id_transaccion) {
      void cargarHitos(selectedCanal.id_transaccion);
    }
  }, [selectedCanal?.id_transaccion, cargarHitos]);

  useEffect(() => {
    const nueva = notificaciones[0];
    // nuevo_mensaje: mensajes de canales de consulta. internal.message: mensajes
    // de canales con contrato (dispara un evento distinto en el backend).
    if (nueva?.evento !== 'nuevo_mensaje' && nueva?.evento !== 'internal.message') return;
    void refrescarCanalesEnSegundoPlano();
    // Si el mensaje es del canal abierto, recargarlo al instante (el payload
    // del socket incluye id_canal desde el backend).
    const idCanal = nueva.id_canal != null ? Number(nueva.id_canal) : null;
    if (idCanal != null && idCanal === selectedCanalRef.current) {
      void cargarMensajes(idCanal);
      void refrescarCanal(idCanal);
    }
  }, [notificaciones, refrescarCanalesEnSegundoPlano, cargarMensajes, refrescarCanal]);

  const cargarPresupuestos = async (idCanal: number) => {
    try {
      const res = await api.get(`/mensajeria/canales/${idCanal}/presupuestos`);
      const data = extractData<Presupuesto[] | { data?: Presupuesto[] } | null>(res);
      setPresupuestos(Array.isArray(data) ? data : data?.data || []);
    } catch {
      setPresupuestos([]);
    }
  };

  const abrirCanal = (canal: CanalComunicacion) => {
    setSelectedCanal(canal);
    setMensajes([]);
    setMensajesLoading(true);
    setError(null);
    setMontoPresupuesto('');
    setUnidadMedidaPresupuesto('');
    setDescripcionPresupuesto('');
    setContratoAcuerdo(null);
    setModalAcuerdoAbierto(false);
    setConfirmandoFirma(false);
    setConfirmandoEnvioPresupuesto(false);
    setCancelarOperacionAbierto(false);
    setMensajeCancelacion(null);
    void cargarMensajes(canal.id_canal);
    void cargarPresupuestos(canal.id_canal);
    if (canal.id_transaccion) {
      void cargarContrato(canal.id_transaccion);
      void cargarHitos(canal.id_transaccion);
    }
    // Al abrir la conversación se marcan como leídos y se limpia el contador
    if ((canal.mensajes_sin_leer ?? 0) > 0) {
      setCanales((prev) =>
        prev.map((c) => (c.id_canal === canal.id_canal ? { ...c, mensajes_sin_leer: 0 } : c)),
      );
      void api
        .post(`/mensajeria/canales/${canal.id_canal}/leer`)
        .then(() => window.dispatchEvent(new Event('mensajeria:leidos')))
        .catch(() => {});
    }
  };

  // Refresco periódico del canal abierto para recibir presupuestos/ajustes
  useEffect(() => {
    if (!selectedCanal) return;
    const idCanal = selectedCanal.id_canal;
    const id = setInterval(() => {
      void refrescarCanal(idCanal);
      void cargarMensajes(idCanal);
      void cargarPresupuestos(idCanal);
      if (selectedCanal.id_transaccion) void cargarHitos(selectedCanal.id_transaccion);
    }, 12000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCanal?.id_canal]);

  // Deep link: /mensajeria?canal=123 abre la conversación recién creada
  useEffect(() => {
    if (canalesLoading || deepLinkProcesado.current) return;
    const id = new URLSearchParams(window.location.search).get('canal');
    if (!id) {
      deepLinkProcesado.current = true;
      return;
    }
    const destino = canales.find((c) => String(c.id_canal) === id);
    if (destino) {
      deepLinkProcesado.current = true;
      abrirCanal(destino);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canalesLoading, canales]);

  const enviarMensaje = async () => {
    if (!selectedCanal) return;
    if (!nuevoMensaje.trim()) return;
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/mensajeria/canales/${selectedCanal.id_canal}/mensajes`, {
        contenido: nuevoMensaje.trim(),
      });
      setNuevoMensaje('');
      await cargarMensajes(selectedCanal.id_canal);
      // Al responder se marcan como leídos los mensajes recibidos
      await marcarLeidosDelCanal(selectedCanal.id_canal, mensajesRef.current);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo enviar el mensaje'));
    } finally {
      setEnviando(false);
    }
  };

  const crearCanalConsulta = async () => {
    if (!proveedorSeleccionado) {
      setError('Seleccioná un proveedor');
      return;
    }
    setCreandoConsulta(true);
    setError(null);
    try {
      const res = await api.post('/mensajeria/canales/consulta', {
        id_proveedor_destino: proveedorSeleccionado.id_usuario,
        ...(mensajeInicial.trim() ? { mensaje_inicial: mensajeInicial.trim() } : {}),
      });
      const data = extractData<CanalComunicacion>(res);
      setAbrirConsulta(false);
      setProveedorSeleccionado(null);
      setBusquedaProveedor('');
      setResultadosProveedor([]);
      setMensajeInicial('');
      const lista = await fetchCanales();
      // Se abre el canal enriquecido (con servicio y valor publicado)
      const enriquecido = lista.find((c) => c.id_canal === data?.id_canal);
      abrirCanal(enriquecido ?? data);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo crear el canal de consulta'));
    } finally {
      setCreandoConsulta(false);
    }
  };

  /** El proveedor envía el valor. Una vez enviado queda bloqueado. */
  const enviarPresupuesto = async () => {
    if (!selectedCanal) return;
    const montoNum = parseFloat(montoPresupuesto);
    if (!montoNum || montoNum <= 0) {
      setError('Ingresá un monto válido');
      return;
    }
    setEnviandoPresupuesto(true);
    setError(null);
    try {
      await api.post(`/mensajeria/canales/${selectedCanal.id_canal}/presupuesto`, {
        monto: montoNum,
        moneda: 'ARS',
        ...(unidadMedidaPresupuesto ? { unidad_medida: unidadMedidaPresupuesto } : {}),
        ...(descripcionPresupuesto.trim()
          ? { descripcion: descripcionPresupuesto.trim() }
          : {}),
        ...(montoNum >= topePagoUnico ? { numero_cuotas: parseInt(numeroCuotasPresupuesto, 10) } : {}),
      });
      setMontoPresupuesto('');
      setUnidadMedidaPresupuesto('');
      setDescripcionPresupuesto('');
      await refrescarCanal(selectedCanal.id_canal);
      await cargarMensajes(selectedCanal.id_canal);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo enviar el presupuesto'));
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 409) await refrescarCanal(selectedCanal.id_canal);
    } finally {
      setEnviandoPresupuesto(false);
      setConfirmandoEnvioPresupuesto(false);
    }
  };

  /** El proveedor revisa el acuerdo antes de firmarlo y enviarlo. */
  const verPdfPrevisualizacion = async () => {
    if (!selectedCanal) return;
    const montoNum = parseFloat(montoPresupuesto);
    if (!montoNum || montoNum <= 0) {
      setError('Ingresá un monto válido');
      return;
    }
    setAbriendoPdfPreview(true);
    setError(null);
    try {
      const res = await api.post(
        `/mensajeria/canales/${selectedCanal.id_canal}/acuerdo-previsualizacion`,
        {
          monto: montoNum,
          moneda: 'ARS',
          ...(unidadMedidaPresupuesto ? { unidad_medida: unidadMedidaPresupuesto } : {}),
          ...(descripcionPresupuesto.trim()
            ? { descripcion: descripcionPresupuesto.trim() }
            : {}),
          ...(montoNum >= topePagoUnico
            ? { numero_cuotas: parseInt(numeroCuotasPresupuesto, 10) }
            : {}),
        },
        { responseType: 'blob' },
      );
      if (typeof URL.createObjectURL !== 'function') return;
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo abrir la previsualización del acuerdo'));
    } finally {
      setAbriendoPdfPreview(false);
    }
  };

  /** El cliente reabre el presupuesto para agregar/ajustar opciones. */
  const ajustarPresupuesto = async () => {
    if (!selectedCanal) return;
    if (motivoAjuste.trim().length < 5) {
      setError('Explicá el motivo del ajuste (mínimo 5 caracteres)');
      return;
    }
    setAjustando(true);
    setError(null);
    try {
      await api.post(`/mensajeria/canales/${selectedCanal.id_canal}/ajustar-presupuesto`, {
        motivo: motivoAjuste.trim(),
      });
      setAjusteAbierto(false);
      setMotivoAjuste('');
      await refrescarCanal(selectedCanal.id_canal);
      await cargarMensajes(selectedCanal.id_canal);
      await cargarPresupuestos(selectedCanal.id_canal);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo ajustar el presupuesto'));
    } finally {
      setAjustando(false);
    }
  };

  /** El cliente acepta el presupuesto: crea la transacción y va al checkout. */
  const pagarPresupuesto = async (idPresupuesto?: number) => {
    if (!selectedCanal) return;
    setPagando(true);
    if (idPresupuesto != null) setPagandoId(idPresupuesto);
    setError(null);
    try {
      const res = await api.post(
        `/mensajeria/canales/${selectedCanal.id_canal}/transaccion`,
        idPresupuesto != null ? { id_presupuesto: idPresupuesto } : {},
      );
      const data = extractData<{ id_transaccion?: string } | null>(res);
      const idTx = data?.id_transaccion;
      if (idTx) {
        router.push(`/checkout?id_transaccion=${idTx}`);
        return;
      }
      await refrescarCanal(selectedCanal.id_canal);
      await cargarPresupuestos(selectedCanal.id_canal);
      setError('La transacción se creó pero no se pudo obtener el ID de pago');
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo generar la transacción de pago'));
    } finally {
      setPagando(false);
      setPagandoId(null);
    }
  };

  /**
   * Supera el tope Express: crea (o recupera) la transacción, carga el contrato
   * digital generado por el backend y abre el modal para firmarlo en el chat.
   */
  const iniciarFirmaYPago = async (idPresupuesto?: number) => {
    if (!selectedCanal) return;
    setPagando(true);
    if (idPresupuesto != null) setPagandoId(idPresupuesto);
    setError(null);
    try {
      const res = await api.post(
        `/mensajeria/canales/${selectedCanal.id_canal}/transaccion`,
        idPresupuesto != null ? { id_presupuesto: idPresupuesto } : {},
      );
      const data = extractData<{ id_transaccion?: string; id_contrato?: string | null } | null>(res);
      const idTx = data?.id_transaccion;
      if (!idTx) {
        setError('La transacción se creó pero no se pudo obtener el acuerdo');
        return;
      }

      await refrescarCanal(selectedCanal.id_canal);
      await cargarPresupuestos(selectedCanal.id_canal);

      const contrato = await cargarContrato(idTx);
      if (!contrato) {
        setError('Se generó la transacción pero no se pudo cargar el acuerdo para firmar');
        return;
      }
      setModalAcuerdoAbierto(true);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo generar el acuerdo de pago'));
    } finally {
      setPagando(false);
      setPagandoId(null);
    }
  };

  /** Notifica el comienzo del servicio (activa la lógica del anticipo del 30%). */
  const notificarInicioServicio = async (t: Transaccion | null | undefined) => {
    if (!t?.id_transaccion) return;
    setIniciandoServicio(t.id_transaccion);
    try {
      await api.post(`/transacciones/${t.id_transaccion}/inicio-servicio`);
      void cargarContrato(t.id_transaccion);
      void cargarHitos(t.id_transaccion);
      if (selectedCanal?.id_canal) {
        await refrescarCanal(selectedCanal.id_canal);
      }
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo notificar el comienzo del servicio.'));
    } finally {
      setIniciandoServicio(null);
    }
  };

  /** Lleva al checkout de una cuota puntual (o de la primera pendiente). */
  const irAPagarCuota = async (idHito?: number) => {
    if (!selectedCanal?.id_transaccion) return;
    // Si no hay cuotas cargadas aún (p. ej. transacción recién creada),
    // las recuperamos antes de decidir el id_hito a pagar.
    if (cuotasCanal.length === 0) {
      await cargarHitos(selectedCanal.id_transaccion);
    }
    const cuota =
      idHito != null
        ? cuotasCanal.find((h) => h.id_hito === idHito)
        : cuotasCanal.find(
            (h) => !h.pagado && !h.fecha_liberacion && h.estado !== 'cancelado',
          );
    const query = cuota
      ? `?id_transaccion=${selectedCanal.id_transaccion}&id_hito=${cuota.id_hito}`
      : `?id_transaccion=${selectedCanal.id_transaccion}`;
    router.push(`/checkout${query}`);
  };

  /** Decide entre pago directo (Express) o firma del acuerdo (más del tope). */
  const procesarPagoPresupuesto = async (idPresupuesto?: number, monto?: number) => {
    if (!selectedCanal) return;
    const montoFinal = monto ?? Number(selectedCanal.presupuesto_monto ?? 0);
    if (montoFinal <= topeServicioExpress) {
      await pagarPresupuesto(idPresupuesto);
      return;
    }
    if (selectedCanal.id_transaccion && contratoAcuerdo?.estado === 'firmado') {
      await irAPagarCuota();
      return;
    }
    await iniciarFirmaYPago(idPresupuesto);
  };

  /** Abre un PDF del contrato regenerado por la API (blob autenticado). */
  const abrirPdfContrato = async (
    idContrato: string,
    tipo: 'borrador' | 'firmado',
  ) => {
    setAbriendoPdf(true);
    setError(null);
    try {
      const res = await api.get(`/contratos/${idContrato}/pdf-${tipo}`, {
        responseType: 'blob',
      });
      if (typeof URL.createObjectURL !== 'function') return;
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo abrir el PDF del acuerdo'));
    } finally {
      setAbriendoPdf(false);
    }
  };

  const abrirPdfAcuerdo = (tipo: 'borrador' | 'firmado') => {
    if (!contratoAcuerdo) return;
    void abrirPdfContrato(contratoAcuerdo.id_contrato, tipo);
  };

  const verPdfAcuerdo = () => abrirPdfAcuerdo('borrador');
  const verPdfEstado = () =>
    abrirPdfAcuerdo(contratoAcuerdo?.estado === 'firmado' ? 'firmado' : 'borrador');

  /** Registra la firma electrónica del cliente desde el chat. */
  const firmarAcuerdo = async () => {
    if (!contratoAcuerdo) return;
    setFirmandoAcuerdo(true);
    setError(null);
    try {
      await api.post(`/contratos/${contratoAcuerdo.id_contrato}/firmar`, {
        proveedor_firma: 'docusign',
      });
      setConfirmandoFirma(false);
      const actualizado = await cargarContrato(contratoAcuerdo.id_transaccion);
      if (!actualizado && selectedCanal) {
        await refrescarCanal(selectedCanal.id_canal);
      }
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo registrar la firma del acuerdo'));
    } finally {
      setFirmandoAcuerdo(false);
    }
  };

  const cancelarOperacion = async (motivos: string[], explicacion: string) => {
    if (!selectedCanal?.id_transaccion) return;
    setCancelandoOperacion(true);
    setError(null);
    try {
      await api.post(
        `/transacciones/${selectedCanal.id_transaccion}/cancelar-operacion`,
        { motivos, explicacion },
      );
      setCancelarOperacionAbierto(false);
      setMensajeCancelacion('La operación fue cancelada correctamente.');
      await refrescarCanal(selectedCanal.id_canal);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo cancelar la operación'));
    } finally {
      setCancelandoOperacion(false);
    }
  };

  const cancelarCuota = async () => {
    if (!cancelarHito || !selectedCanal?.id_transaccion) return;
    setCancelandoHito(true);
    setError(null);
    try {
      await api.post(`/hitos/${cancelarHito.id_hito}/cancelar`);
      setMensajeCancelacion(
        `Cuota #${cancelarHito.numero_hito} cancelada junto con las cuotas posteriores.`,
      );
      setCancelarHito(null);
      await cargarHitos(selectedCanal.id_transaccion);
      await refrescarCanal(selectedCanal.id_canal);
    } catch (e: unknown) {
      setError(mensajeError(e, 'No se pudo cancelar la cuota'));
    } finally {
      setCancelandoHito(false);
    }
  };

  const otroParticipante = (canal: CanalComunicacion): Partial<Usuario> | null | undefined => {
    if (!user) return null;
    return canal.id_cliente === user.id_usuario ? canal.proveedor : canal.cliente;
  };

  const [gruposExpandidos, setGruposExpandidos] = useState<Set<string>>(new Set());

  // Un contenedor por persona: agrupa todos los canales con el mismo usuario.
  const grupos = useMemo(() => {
    const mapa = new Map<
      string,
      { id: string; nombre: string; canales: CanalComunicacion[]; sinLeer: number; resaltado: boolean; ultimaActividad: number }
    >();
    for (const c of canales) {
      const otro = otroParticipante(c);
      const id = otro?.id_usuario ?? `canal-${c.id_canal}`;
      const nombre = otro ? [otro.nombre, otro.apellido].filter(Boolean).join(' ') || 'Usuario' : 'Usuario';
      const fecha = c.ultimo_mensaje?.fecha_envio ? new Date(c.ultimo_mensaje.fecha_envio).getTime() : 0;
      const g = mapa.get(id);
      if (g) {
        g.canales.push(c);
        g.sinLeer += c.mensajes_sin_leer ?? 0;
        g.resaltado = g.resaltado || resaltadosNoLeidos.has(c.id_canal);
        g.ultimaActividad = Math.max(g.ultimaActividad, fecha);
      } else {
        mapa.set(id, {
          id,
          nombre,
          canales: [c],
          sinLeer: c.mensajes_sin_leer ?? 0,
          resaltado: resaltadosNoLeidos.has(c.id_canal),
          ultimaActividad: fecha,
        });
      }
    }
    return [...mapa.values()].sort((a, b) => b.ultimaActividad - a.ultimaActividad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canales, resaltadosNoLeidos, user]);

  const esProveedor = (user?.usuario_roles ?? []).some(
    (ur) => ur.activo && ur.rol?.nombre === 'proveedor',
  );

  const esProveedorDelCanal = !!(
    user && selectedCanal && selectedCanal.id_proveedor === user.id_usuario
  );

  const transaccionCanal = selectedCanal?.transaccion ?? null;
  const montoTransaccion = Number(
    transaccionCanal?.monto_acordado ?? selectedCanal?.presupuesto_monto ?? 0,
  );
  const firmasExitosas = (contratoAcuerdo?.firmas ?? []).filter(
    (f) => f.estado === 'exitosa',
  );
  const presupuestoSuperaTope =
    Number.parseFloat(montoPresupuesto) > topeServicioExpress;
  const firmaClienteAcuerdo = firmasExitosas.some(
    (f) => f.id_usuario === selectedCanal?.id_cliente,
  );
  const firmaProveedorAcuerdo = firmasExitosas.some(
    (f) => f.id_usuario === selectedCanal?.id_proveedor,
  );
  const yaFirmeAcuerdo = !!user && firmasExitosas.some((f) => f.id_usuario === user.id_usuario);
  const acuerdoFirmado = contratoAcuerdo?.estado === 'firmado';
  const cuotasPendientes = cuotasCanal.filter(
    (h) => !h.pagado && !h.fecha_liberacion && h.estado !== 'cancelado',
  );
  const todasCuotasPagadas =
    cuotasCanal.length > 0 && cuotasPendientes.length === 0;
  const pagoRealizado =
    transaccionCanal?.estado === 'completada' ||
    transaccionCanal?.estado === 'en_disputa' ||
    (transaccionCanal?.estado === 'en_custodia' &&
      (cuotasCanal.length === 0 || todasCuotasPagadas));
  const operacionCancelada =
    transaccionCanal?.estado === 'cancelada' ||
    contratoAcuerdo?.estado === 'cancelado';
  const puedeCancelarOperacion =
    !!selectedCanal?.id_transaccion &&
    ['pendiente', 'en_proceso'].includes(transaccionCanal?.estado ?? '') &&
    !operacionCancelada;

  const esClienteDelCanal = !!user && selectedCanal?.id_cliente === user.id_usuario;
  const yaNotifiqueInicioCanal = esProveedorDelCanal
    ? !!transaccionCanal?.fecha_inicio_servicio_proveedor
    : esClienteDelCanal
      ? !!transaccionCanal?.fecha_inicio_servicio_cliente
      : false;
  const otroNotificoInicioCanal = esProveedorDelCanal
    ? !!transaccionCanal?.fecha_inicio_servicio_cliente
    : esClienteDelCanal
      ? !!transaccionCanal?.fecha_inicio_servicio_proveedor
      : false;
  const puedeNotificarInicioCanal =
    !!selectedCanal?.id_transaccion &&
    transaccionCanal?.estado === 'en_custodia' &&
    !transaccionCanal?.fecha_fin_servicio &&
    !transaccionCanal?.fecha_inicio_servicio_at &&
    !yaNotifiqueInicioCanal &&
    (esClienteDelCanal || esProveedorDelCanal);

  const etiquetaUnidad = (valor?: string | null) => {
    if (!valor) return '';
    return UNIDADES_MEDIDA.find((u) => u.valor === valor)?.etiqueta ?? valor;
  };

  const textoMonto = (canal: CanalComunicacion) => {
    const monto = Number(canal.presupuesto_monto ?? 0);
    const prefijo = canal.presupuesto_moneda === 'USD' ? 'US$' : '$';
    return `${prefijo}${monto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
  };

  const textoMontoPresupuesto = (p: Presupuesto) => {
    const monto = Number(p.monto ?? 0);
    const prefijo = p.moneda === 'USD' ? 'US$' : '$';
    return `${prefijo}${monto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
  };

  const textoValorPublicado = (v: NonNullable<CanalComunicacion['valor_publicado']>) => {
    const prefijo = v.moneda === 'USD' ? 'US$' : '$';
    const monto = Number(v.monto ?? 0);
    const unidad = etiquetaUnidad(v.unidad);
    return `${prefijo}${monto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}${unidad ? ` · ${unidad}` : ''}`;
  };

  if (canalesLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <main className="flex-1 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full" />
        </main>
      </div>
    );
  }

  return (
    <div className="max-w-[1800px] mx-auto px-1 sm:px-2 py-2">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h1 className="text-xl font-bold text-white">Mensajería</h1>
          <p className="text-slate-400 text-xs sm:text-sm">
            Coordiná los detalles por chat. El proveedor envía el presupuesto y vos lo pagás desde acá.
          </p>
        </div>
        {!esProveedor && (
          <Button size="sm" onClick={() => { setAbrirConsulta(true); setProveedorSeleccionado(null); setBusquedaProveedor(''); setResultadosProveedor([]); setMensajeInicial(''); setError(null); }}>
            <Plus className="w-3 h-3 mr-1" />
            Nueva consulta
          </Button>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/10 text-red-400 border border-red-500/30 text-sm">
          {error}
          <button
            onClick={() => setError(null)}
            className="ml-2 p-1 hover:opacity-70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {mensajeCancelacion && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-sm">
          {mensajeCancelacion}
          <button
            onClick={() => setMensajeCancelacion(null)}
            className="ml-2 p-1 hover:opacity-70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-2">
        {/* Lista de canales */}
        <div className="lg:col-span-3 space-y-2">
          <Card className="p-1.5 sm:p-2">
            <div className="p-1 sm:p-1.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Tus conversaciones</h2>
              {canales.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-sm">
                  No tenés conversaciones aún.<br />
                  Iniciá una consulta con un proveedor para hablar de presupuesto y disponibilidad.
                </div>
              ) : (
                <div className="space-y-2">
                  {grupos.map((g) => {
                    const unCanal = g.canales.length === 1;
                    const expandido = gruposExpandidos.has(g.id);
                    const canalSeleccionadoEnGrupo = g.canales.some(
                      (c) => selectedCanal?.id_canal === c.id_canal,
                    );
                    const ordenados = [...g.canales].sort((a, b) => {
                      const fa = a.ultimo_mensaje?.fecha_envio ? new Date(a.ultimo_mensaje.fecha_envio).getTime() : 0;
                      const fb = b.ultimo_mensaje?.fecha_envio ? new Date(b.ultimo_mensaje.fecha_envio).getTime() : 0;
                      return fb - fa;
                    });
                    return (
                      <div key={g.id} className="space-y-1">
                        <button
                          onClick={() => {
                            if (unCanal) {
                              abrirCanal(g.canales[0]);
                              return;
                            }
                            setGruposExpandidos((prev) => {
                              const nuevo = new Set(prev);
                              if (nuevo.has(g.id)) nuevo.delete(g.id);
                              else nuevo.add(g.id);
                              return nuevo;
                            });
                            const conSinLeer =
                              ordenados.find((c) => resaltadosNoLeidos.has(c.id_canal)) ?? ordenados[0];
                            if (conSinLeer) abrirCanal(conSinLeer);
                          }}
                          className={`w-full flex items-center gap-2 px-1.5 sm:px-2 py-2 rounded-md text-left transition-colors border-2 ${
                            canalSeleccionadoEnGrupo
                              ? `border-cyan-400/70 bg-cyan-500/15${g.resaltado ? ' nuevo-flash' : ''}`
                              : g.resaltado
                                ? 'border-emerald-400 bg-emerald-500/20 nuevo-flash shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_18px_-14px_rgba(16,185,129,0.95)]'
                                : 'border-transparent bg-slate-800/50 hover:bg-slate-700'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${g.resaltado ? 'bg-emerald-400 text-emerald-950' : 'bg-slate-700'}`}>
                            <User className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm text-white truncate ${g.resaltado ? 'font-semibold' : ''}`}>{g.nombre}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {unCanal
                                ? g.canales[0].tipo_canal === 'consulta'
                                  ? (
                                    <>
                                      Consulta de presupuesto
                                      {g.canales[0].servicio?.nombre && (
                                        <>
                                          :{' '}
                                          <span className="text-cyan-300 font-semibold">
                                            {g.canales[0].servicio.nombre}
                                          </span>
                                        </>
                                      )}
                                    </>
                                  )
                                  : 'Transacción'
                                : `${g.canales.length} conversaciones`}
                              {unCanal && g.canales[0].presupuesto_enviado_en && !g.canales[0].id_transaccion && (
                                <span className="text-cyan-400 font-semibold"> · Presupuesto listo</span>
                              )}
                              {unCanal &&
                                g.canales[0].id_transaccion &&
                                Number(g.canales[0].transaccion?.monto_acordado ?? g.canales[0].presupuesto_monto ?? 0) > topeServicioExpress &&
                                !['en_custodia', 'completada', 'en_disputa'].includes(g.canales[0].transaccion?.estado ?? '') && (
                                  <span className="text-amber-400 font-semibold"> · Firma pendiente</span>
                                )}
                              {unCanal && g.canales[0].transaccion?.estado === 'en_custodia' && (
                                <span className="text-green-400 font-semibold"> · Pagado</span>
                              )}
                            </p>
                          </div>
                          {g.sinLeer > 0 && (
                            <span className="min-w-5 h-5 px-1 bg-red-500 text-white text-xs font-semibold rounded-full flex items-center justify-center">
                              {g.sinLeer}
                            </span>
                          )}
                        </button>
                        {!unCanal && expandido && (
                          <div className="ml-4 space-y-1">
                            {ordenados.map((c) => {
                              const resaltadoCanal = resaltadosNoLeidos.has(c.id_canal);
                              const seleccionado = selectedCanal?.id_canal === c.id_canal;
                              return (
                                <button
                                  key={c.id_canal}
                                  onClick={() => abrirCanal(c)}
                                  className={`w-full flex items-center gap-2 px-1.5 sm:px-2 py-1.5 rounded text-left text-xs transition-colors border ${
                                    seleccionado
                                      ? 'border-cyan-400/70 bg-cyan-500/15 text-white'
                                      : resaltadoCanal
                                        ? 'border-emerald-400/70 bg-emerald-500/10 text-emerald-100'
                                        : 'border-slate-700 bg-slate-900/40 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="flex-1 min-w-0 truncate">
                                    {c.tipo_canal === 'consulta' ? (
                                      <>
                                        Consulta de presupuesto
                                        {c.servicio?.nombre && (
                                          <>
                                            :{' '}
                                            <span className="text-cyan-300 font-semibold">
                                              {c.servicio.nombre}
                                            </span>
                                          </>
                                        )}
                                      </>
                                    ) : 'Transacción'}
                                  </span>
                                  {resaltadoCanal && (c.mensajes_sin_leer ?? 0) > 0 && (
                                    <span className="min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-xs font-semibold rounded-full flex items-center justify-center">
                                      {c.mensajes_sin_leer}
                                    </span>
                                  )}
                                  {seleccionado && <MessageSquare className="w-3 h-3" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          {/* Modal: nueva consulta */}
          {abrirConsulta && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <Card className="w-full max-w-md">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-white">Nueva consulta de presupuesto</h2>
                  <button onClick={() => setAbrirConsulta(false)} className="text-slate-400 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Buscar proveedor por nombre</label>
                    {proveedorSeleccionado ? (
                      <div className="flex items-center justify-between gap-2 bg-slate-800 border border-emerald-600/50 rounded-lg px-3 py-2">
                        <span className="text-sm text-white truncate">
                          {proveedorSeleccionado.nombre} {proveedorSeleccionado.apellido}
                        </span>
                        <button
                          onClick={() => { setProveedorSeleccionado(null); setBusquedaProveedor(''); }}
                          className="text-slate-400 hover:text-white"
                          aria-label="Quitar proveedor"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                          placeholder="Escribí el nombre del proveedor..."
                          value={busquedaProveedor}
                          onChange={(e) => setBusquedaProveedor(e.target.value)}
                        />
                        {resultadosProveedor.length > 0 && (
                          <div className="absolute z-10 mt-1 w-full max-h-56 overflow-y-auto bg-slate-800 border border-slate-700 rounded-lg shadow-xl">
                            {resultadosProveedor.map((p) => (
                              <button
                                key={p.id_usuario}
                                onClick={() => {
                                  setProveedorSeleccionado({ id_usuario: p.id_usuario, nombre: p.nombre, apellido: p.apellido });
                                  setBusquedaProveedor('');
                                  setResultadosProveedor([]);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-700 flex items-center gap-2"
                              >
                                <span className="text-sm text-white truncate">
                                  {p.nombre} {p.apellido}
                                </span>
                                {p.sello_verificado && <BadgeCheck className="w-4 h-4 text-emerald-400 shrink-0" />}
                                <span className="text-xs text-slate-400 truncate ml-auto">{p.rubro_principal}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Mensaje inicial (opcional)</label>
                    <textarea
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                      placeholder="Hola, me interesa consultar presupuesto y disponibilidad..."
                      rows={3}
                      value={mensajeInicial}
                      onChange={(e) => setMensajeInicial(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setAbrirConsulta(false)}
                      className="flex-1 px-4 py-2 text-sm text-slate-300 hover:text-white border border-slate-600 rounded-lg"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={crearCanalConsulta}
                      disabled={creandoConsulta || !proveedorSeleccionado}
                      className="flex-1 px-4 py-2 text-sm text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg disabled:opacity-50"
                    >
                      {creandoConsulta ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <MessageSquare className="w-4 h-4 mr-2" />}
                      Crear consulta
                    </button>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* Modal: ajustar presupuesto */}
          {ajusteAbierto && selectedCanal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <Card className="w-full max-w-md">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-white">Ajustar presupuesto</h2>
                  <button onClick={() => setAjusteAbierto(false)} className="text-slate-400 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Solicitud</label>
                    <textarea
                      readOnly
                      rows={2}
                      value="Hola, necesito ajustar el presupuesto del servicio. Te aclaro el motivo abajo:"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-slate-400 text-sm focus:outline-none cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Motivo del ajuste *</label>
                    <textarea
                      rows={3}
                      value={motivoAjuste}
                      onChange={(e) => setMotivoAjuste(e.target.value)}
                      placeholder="Contanos qué querés cambiar o agregar al presupuesto..."
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  {error && <p className="text-xs text-red-400">{error}</p>}
                  <div className="flex gap-3">
                    <button
                      onClick={() => setAjusteAbierto(false)}
                      className="flex-1 px-4 py-2 text-sm text-slate-300 hover:text-white border border-slate-600 rounded-lg"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={ajustarPresupuesto}
                      disabled={ajustando || motivoAjuste.trim().length < 5}
                      className="flex-1 px-4 py-2 text-sm text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {ajustando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      {ajustando ? 'Enviando...' : 'Enviar solicitud'}
                    </button>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {selectedCanal && (
            <CancelarOperacionModal
              open={cancelarOperacionAbierto}
              rol={esProveedorDelCanal ? 'proveedor' : 'cliente'}
              servicio={selectedCanal.servicio?.nombre}
              loading={cancelandoOperacion}
              onClose={() => setCancelarOperacionAbierto(false)}
              onConfirm={(motivos, explicacion) => {
                void cancelarOperacion(motivos, explicacion);
              }}
            />
          )}

          {/* Modal: acuerdo digital para firmar antes de pagar */}
          {modalAcuerdoAbierto && contratoAcuerdo && selectedCanal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Acuerdo digital"
            >
              <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Acuerdo digital</h2>
                    <p className="text-xs text-slate-400">
                      Revisá las condiciones y firmá para habilitar el pago.
                    </p>
                  </div>
                  <button
                    onClick={() => setModalAcuerdoAbierto(false)}
                    className="text-slate-400 hover:text-white"
                    aria-label="Cerrar acuerdo"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-slate-900/60 border border-slate-700 rounded-lg px-3 py-2">
                      <p className="text-slate-500">Proveedor</p>
                      <p className="text-white font-semibold truncate">
                        {(() => {
                          const p = otroParticipante(selectedCanal);
                          return p ? [p.nombre, p.apellido].filter(Boolean).join(' ') || 'Proveedor' : 'Proveedor';
                        })()}
                      </p>
                    </div>
                    <div className="bg-slate-900/60 border border-slate-700 rounded-lg px-3 py-2">
                      <p className="text-slate-500">Servicio</p>
                      <p className="text-white font-semibold truncate">
                        {contratoAcuerdo.transaccion?.servicio?.nombre ||
                          selectedCanal.servicio?.nombre ||
                          'Servicio acordado'}
                      </p>
                    </div>
                    <div className="bg-slate-900/60 border border-slate-700 rounded-lg px-3 py-2">
                      <p className="text-slate-500">Monto</p>
                      <p className="text-white font-semibold">{textoMonto(selectedCanal)}</p>
                    </div>
                    {cuotasCanal.length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-slate-300 mb-1">
                          Cronograma de cuotas ({cuotasCanal.length})
                        </p>
                        <table className="w-full text-xs border-collapse mb-2">
                          <thead>
                            <tr className="text-slate-400">
                              <th className="text-left pb-1">N° Cuota</th>
                              <th className="text-right pb-1 pr-4">
                                Valor aproximado
                              </th>
                              <th className="text-left pb-1 pl-4">Vencimiento</th>
                              <th className="text-left pb-1 pl-4">Estado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cuotasCanal.map((h) => (
                              <tr
                                key={h.id_hito}
                                className="border-t border-slate-700/40"
                              >
                                <td className="py-1 text-slate-300">
                                  {h.numero_hito}
                                </td>
                                <td className="py-1 whitespace-nowrap pr-4 text-right text-white">
                                  {formatCurrency(Number(h.monto))}
                                </td>
                                <td className="py-1 whitespace-nowrap pl-4 text-slate-300">
                                  {h.fecha_limite ? formatDate(h.fecha_limite) : '—'}
                                </td>
                                <td className="py-1 pl-4 text-slate-300">
                                  {h.estado.replace('_', ' ')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p className="text-xs text-slate-500">
                          Al pagar se abona la cuota 1 ({formatCurrency(
                            Number(cuotasCanal[0]?.monto || 0),
                          )}); las siguientes se abonan al vencer.
                        </p>
                      </div>
                    )}
                    {cuotasCanal.length === 0 &&
                      selectedCanal.presupuesto_numero_cuotas &&
                      selectedCanal.presupuesto_monto &&
                      parseFloat(selectedCanal.presupuesto_monto) >= topePagoUnico && (
                        <div className="mt-2">
                          <p className="text-xs font-semibold text-slate-300 mb-1">
                            Cronograma de cuotas (
                            {selectedCanal.presupuesto_numero_cuotas})
                          </p>
                          <p className="text-xs text-slate-400">
                            Se abonará la cuota 1 al firmar y pagar.
                          </p>
                        </div>
                      )}
                      {contratoAcuerdo?.transaccion?.estado === 'en_custodia' &&
                        !contratoAcuerdo?.transaccion?.fecha_inicio_servicio_at &&
                        !yaNotifiqueInicioCanal && (
                          <div className="mt-3">
                            <p className="text-xs font-semibold text-cyan-400 mb-2">
                              Inicio del servicio y anticipo del 30%
                            </p>
                            <Button
                              size="sm"
                              disabled={iniciandoServicio === contratoAcuerdo.transaccion.id_transaccion}
                              onClick={() => void notificarInicioServicio(contratoAcuerdo.transaccion)}
                              className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                            >
                              {iniciandoServicio === contratoAcuerdo.transaccion.id_transaccion ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Handshake className="w-4 h-4" />
                              )}
                              {otroNotificoInicioCanal
                                ? 'Confirmar comienzo de servicio'
                                : 'Notificar comienzo de servicio'}
                            </Button>
                            <p className="text-xs text-slate-500 mt-1">
                              Cuando ambas partes confirmen, empieza el conteo de 72 horas para la liberación anticipada del 30% (servicios mayores a 3 días).
                            </p>
                          </div>
                        )}
                    <div className="bg-slate-900/60 border border-slate-700 rounded-lg px-3 py-2">
                      <p className="text-slate-500">Estado</p>
                      <p className={`font-semibold ${acuerdoFirmado ? 'text-green-400' : 'text-amber-400'}`}>
                        {acuerdoFirmado ? 'Firmado' : 'Pendiente de firma'}
                      </p>
                    </div>
                  </div>

                  <div className="border border-slate-700 rounded-lg p-3 space-y-1.5">
                    <p className={`text-xs flex items-center gap-2 ${firmaClienteAcuerdo ? 'text-green-400' : 'text-slate-400'}`}>
                      {firmaClienteAcuerdo ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                      Firma del cliente: {firmaClienteAcuerdo ? 'registrada' : 'pendiente'}
                    </p>
                    <p className={`text-xs flex items-center gap-2 ${firmaProveedorAcuerdo ? 'text-green-400' : 'text-slate-400'}`}>
                      {firmaProveedorAcuerdo ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                      Firma del proveedor: {firmaProveedorAcuerdo ? 'registrada' : 'pendiente'}
                    </p>
                  </div>

                  <p className="text-xs text-slate-500">
                    Al firmar se registra evidencia electrónica (hash SHA-256 del documento, fecha, IP
                    y usuario). El pago queda retenido en custodia hasta que confirmes la conformidad.
                  </p>

                  <div className="flex flex-col gap-2">
                    <button
                      onClick={verPdfAcuerdo}
                      disabled={abriendoPdf}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-600 hover:border-slate-400 disabled:opacity-50 text-slate-200 text-sm font-semibold rounded-lg transition-colors"
                    >
                      {abriendoPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                      Ver PDF del acuerdo
                    </button>

                    {acuerdoFirmado ? (
                      <button
                        onClick={() => irAPagarCuota()}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                      >
                        <Wallet className="w-4 h-4" />
                        Pagar
                      </button>
                    ) : yaFirmeAcuerdo ? (
                      <div className="text-center text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                        Firmaste el acuerdo. Esperando la firma del proveedor para habilitar el pago.
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmandoFirma(true)}
                        disabled={firmandoAcuerdo}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(245,158,11,0.35)] transition-all"
                      >
                        {firmandoAcuerdo ? <Loader2 className="w-4 h-4 animate-spin" /> : <PenLine className="w-4 h-4" />}
                        Firmar acuerdo
                      </button>
                    )}

                    {puedeCancelarOperacion && (
                      <button
                        onClick={() => {
                          setModalAcuerdoAbierto(false);
                          setError(null);
                          setCancelarOperacionAbierto(true);
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-red-400 hover:text-red-300 text-sm font-semibold transition-colors"
                      >
                        <X className="w-4 h-4" />
                        Cancelar operación
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          )}

          <ConfirmDialog
            open={confirmandoFirma}
            titulo="Confirmar firma del acuerdo"
            mensaje="Al confirmar se registrará tu firma electrónica con evidencia (hash del documento, fecha, IP y usuario). El pago se habilitará cuando ambas partes hayan firmado."
            confirmLabel="Confirmar firma"
            loading={firmandoAcuerdo}
            onConfirm={() => { void firmarAcuerdo(); }}
            onCancel={() => setConfirmandoFirma(false)}
          />

          <ConfirmDialog
            open={confirmandoEnvioPresupuesto}
            titulo="Firmar y enviar presupuesto"
            mensaje={`El monto supera $${topeServicioExpress.toLocaleString('es-AR')}. Al confirmar se registrará tu firma electrónica sobre el presupuesto (hash SHA-256, fecha, IP y usuario). El cliente podrá cerrar el acuerdo con su firma y pagar sin esperar otra intervención tuya.`}
            confirmLabel="Firmar y enviar"
            loading={enviandoPresupuesto}
            onConfirm={() => { void enviarPresupuesto(); }}
            onCancel={() => setConfirmandoEnvioPresupuesto(false)}
          />

          <ConfirmDialog
            open={!!cancelarHito}
            titulo={
              cancelarHito
                ? `Cancelar cuota #${cancelarHito.numero_hito}`
                : 'Cancelar cuota'
            }
            mensaje={(() => {
              if (!cancelarHito) return '';
              const posteriores = cuotasCanal.filter(
                (h) =>
                  h.numero_hito > cancelarHito.numero_hito && h.estado !== 'cancelado',
              );
              const detallePosteriores =
                posteriores.length > 0
                  ? ` También se cancelarán las cuotas posteriores: ${posteriores
                      .map((h) => `#${h.numero_hito}`)
                      .join(', ')}.`
                  : '';
              return `Se cancelará la cuota #${cancelarHito.numero_hito} (${formatCurrency(
                Number(cancelarHito.monto),
              )})${detallePosteriores} Esta acción no se puede deshacer.`;
            })()}
            confirmLabel="Sí, cancelar cuota"
            cancelLabel="Volver"
            variant="danger"
            loading={cancelandoHito}
            onConfirm={() => { void cancelarCuota(); }}
            onCancel={() => setCancelarHito(null)}
          />
        </div>

        {/* Chat */}
        <div className="lg:col-span-6 flex flex-col h-[calc(100vh-150px)] min-h-[520px]">
          {!selectedCanal ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
              <MessageSquare className="w-12 h-12 mb-3 opacity-50" />
              <p className="text-sm">Seleccioná una conversación para comenzar</p>
            </div>
          ) : (
            <div className="flex flex-col h-full">
              {/* Header del canal */}
              <Card className="flex-shrink-0 p-2 sm:p-2.5">
                <div className="flex items-center justify-between p-1 sm:p-1.5 border-b border-slate-700">
                  <div className="flex items-center gap-3">
                    <ArrowLeft className="w-4 h-4 text-slate-400 hover:text-white cursor-pointer" onClick={() => setSelectedCanal(null)} />
                    <div className="w-10 h-10 bg-slate-700 rounded-full flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-slate-300" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-white truncate">
                        {otroParticipante(selectedCanal) ? [otroParticipante(selectedCanal)!.nombre, otroParticipante(selectedCanal)!.apellido].filter(Boolean).join(' ') : 'Usuario'}
                      </h3>
                      <p className="text-sm text-slate-500">
                        {selectedCanal.tipo_canal === 'consulta' ? 'Consulta de presupuesto' : 'Transacción'} ·
                        {selectedCanal.estado}
                      </p>
                      {selectedCanal.servicio?.nombre && (
                        <p className="text-xs text-slate-400 truncate">
                          Servicio:{' '}
                          <span className="text-cyan-300 font-semibold">
                            {selectedCanal.servicio.nombre}
                          </span>
                          {selectedCanal.valor_publicado != null && (
                            <>
                              {' '}· Valor publicado:{' '}
                              <span className="text-emerald-400 font-semibold">
                                {textoValorPublicado(selectedCanal.valor_publicado)}
                              </span>
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500">{selectedCanal.tipo_canal === 'consulta' ? 'Sin transacción aún' : 'Con transacción'}</span>
                  </div>
                </div>
              </Card>

              {puedeNotificarInicioCanal && selectedCanal && (
                <div className="mt-2 rounded-xl border border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 via-blue-500/10 to-transparent p-3">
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
                          {otroNotificoInicioCanal
                            ? 'La otra parte ya notificó el inicio. Confirmalo para activar el conteo de 72 horas del anticipo del 30%.'
                            : `Notificá el inicio de "${transaccionCanal?.servicio?.nombre || selectedCanal.servicio?.nombre || 'el servicio'}". Cuando ambas partes lo notifiquen empieza el conteo de 72 horas para el anticipo del 30%.`}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => void notificarInicioServicio(transaccionCanal)}
                      disabled={iniciandoServicio === selectedCanal.id_transaccion}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50"
                    >
                      {iniciandoServicio === selectedCanal.id_transaccion ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Handshake className="h-4 w-4" />
                      )}
                      {otroNotificoInicioCanal
                        ? 'Confirmar comienzo de servicio'
                        : 'Notificar comienzo de servicio'}
                    </button>
                  </div>
                </div>
              )}

              {/* Mensajes */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 bg-slate-900/50">
                {mensajesLoading ? (
                  <div className="flex items-center justify-center py-10">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                ) : mensajes.length === 0 ? (
                  <div className="text-center py-10 text-slate-500 text-sm">
                    Sin mensajes aún. Iniciá la conversación.
                  </div>
                ) : (
                  <>
                    {mensajes.map((m) => {
                      const esYo = m.id_emisor === user?.id_usuario;
                      const nombreRemitente = esYo
                        ? 'Vos'
                        : nombreCompleto(m.emisor) || nombreCompleto(otroParticipante(selectedCanal)) || 'La otra parte';
                      const rolRemitente = m.id_emisor === selectedCanal.id_proveedor
                        ? 'Proveedor'
                        : m.id_emisor === selectedCanal.id_cliente
                          ? 'Cliente'
                          : null;
                      return (
                        <div
                          key={m.id_mensaje}
                          className={`flex ${esYo ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`max-w-[80%] p-3 rounded-lg ${
                            esYo
                              ? 'bg-cyan-700 text-white rounded-tr-sm'
                              : m.leido
                                ? 'bg-slate-800 text-slate-200 rounded-tl-sm'
                                : 'bg-emerald-900/50 text-emerald-50 border border-emerald-500/60 shadow-[0_0_10px_rgba(16,185,129,0.25)] rounded-tl-sm'
                          }`}>
                            <div className={`mb-1.5 flex items-center gap-2 text-[11px] leading-none ${esYo ? 'justify-end' : 'justify-start'}`}>
                              <span
                                data-testid="mensaje-remitente"
                                className={`font-semibold ${esYo ? 'text-white' : m.leido ? 'text-slate-100' : 'text-emerald-50'}`}
                              >
                                {nombreRemitente}
                              </span>
                              {rolRemitente && (
                                <span
                                  data-testid="mensaje-rol"
                                  className={`text-[10px] font-medium ${esYo ? 'text-cyan-50' : m.leido ? 'text-slate-300' : 'text-emerald-100'}`}
                                >
                                  {rolRemitente}
                                </span>
                              )}
                              <span
                                data-testid="mensaje-direccion"
                                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                  esYo
                                    ? 'bg-slate-950/50 text-white border border-white/15'
                                    : m.leido
                                      ? 'bg-slate-600 text-slate-50'
                                      : 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/30'
                                }`}
                              >
                                {esYo ? <Send className="w-2.5 h-2.5" /> : <ArrowDownLeft className="w-2.5 h-2.5" />}
                                {esYo ? 'Enviaste' : 'Recibiste'}
                              </span>
                            </div>
                            <p className="text-[15px] whitespace-pre-wrap break-words">{m.contenido}</p>
                            <p className="text-xs mt-1 text-right flex items-center justify-end gap-1">
                              <span className={esYo ? 'text-cyan-50' : m.leido ? 'text-slate-300' : 'text-emerald-100'}>
                                {new Date(m.fecha_envio).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {esYo && (m.leido ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/60 px-1.5 py-0.5 text-green-400 font-semibold border border-green-500/40" title="Visto por la otra parte">
                                  <CheckCheck className="w-3 h-3" /> Visto
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/60 px-1.5 py-0.5 text-cyan-50 font-semibold border border-cyan-300/30" title="Mensaje enviado">
                                  <Check className="w-3 h-3" /> Enviado
                                </span>
                              ))}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

              {/* Input de mensaje */}
              <div className="p-2.5 border-t border-slate-700 bg-slate-900">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Escribí un mensaje..."
                    value={nuevoMensaje}
                    onChange={(e) => setNuevoMensaje(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && enviarMensaje()}
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-base text-white focus:outline-none focus:border-cyan-500"
                    disabled={enviando}
                  />
                  <button
                    onClick={enviarMensaje}
                    disabled={enviando || !nuevoMensaje.trim()}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white rounded-lg transition-colors"
                  >
                    {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </div>


            </div>
          )}
        </div>

        {/* Panel derecho: presupuestos */}
        <div className="lg:col-span-3">
          <Card className="h-[calc(100vh-150px)] min-h-[520px] flex flex-col p-2 sm:p-2.5">
            <div className="p-1 sm:p-1.5 border-b border-slate-700 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Presupuestos</h2>
              <Link
                href="/mensajeria/tickets"
                className="text-xs font-bold uppercase tracking-wider text-cyan-300 hover:text-white border border-cyan-500/40 rounded px-2 py-0.5"
              >
                Tickets
              </Link>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-2">

                  {selectedCanal && selectedCanal.tipo_canal === 'consulta' && (esProveedorDelCanal ? (
                    selectedCanal.presupuesto_enviado_en && !selectedCanal.presupuesto_ajuste ? (
                      /* ---- Proveedor: valor enviado, bloqueado ---- */
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-sm font-semibold text-white">Presupuesto enviado</h3>
                          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-slate-700 text-slate-300">
                            <Lock className="w-3 h-3" />
                            Bloqueado
                          </span>
                        </div>
                        <p className="text-2xl font-extrabold text-cyan-400">{textoMonto(selectedCanal)}</p>
                        {(selectedCanal.presupuesto_unidad || selectedCanal.presupuesto_descripcion) && (
                          <p className="text-xs text-slate-400 mt-1">
                            {etiquetaUnidad(selectedCanal.presupuesto_unidad)}
                            {selectedCanal.presupuesto_descripcion
                              ? `${selectedCanal.presupuesto_unidad ? ' · ' : ''}${selectedCanal.presupuesto_descripcion}`
                              : ''}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 mt-2">
                          El valor no se puede editar una vez enviado.
                          {selectedCanal.presupuesto_aceptado_en && (
                            <span className="text-green-400 font-medium">
                              {' '}
                              El cliente ya lo aceptó.
                            </span>
                          )}
                        </p>
                        {operacionCancelada && (
                          <p className="mt-3 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                            La operación fue cancelada. No se realizará ningún cobro.
                          </p>
                        )}
                        {contratoAcuerdo &&
                          contratoAcuerdo.estado !== 'firmado' &&
                          contratoAcuerdo.estado !== 'cancelado' &&
                          (firmaProveedorAcuerdo ? (
                            <p className="mt-3 text-xs text-slate-400">
                              Ya firmaste el contrato. Falta la firma del cliente para habilitar el pago.
                            </p>
                          ) : (
                            <Link
                              href={`/dashboard/contratos/${contratoAcuerdo.id_contrato}`}
                              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(245,158,11,0.35)] transition-all"
                            >
                              <PenLine className="w-4 h-4" />
                              Firmar contrato
                            </Link>
                          ))}
                        {puedeCancelarOperacion && (
                          <button
                            onClick={() => {
                              setError(null);
                              setCancelarOperacionAbierto(true);
                            }}
                            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-red-500/40 hover:border-red-400 text-red-400 hover:text-red-300 text-sm font-semibold rounded-lg transition-colors"
                          >
                            <X className="w-4 h-4" />
                            Cancelar operación
                          </button>
                        )}
                        {presupuestos.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-slate-700">
                            <h4 className="text-xs font-semibold text-slate-300 mb-2">
                              Historial de presupuestos
                            </h4>
                            <div className="space-y-2 max-h-56 overflow-y-auto">
                              {presupuestos.map((p) => (
                                <div
                                  key={p.id_presupuesto}
                                  className="flex items-center justify-between gap-2 bg-slate-900/60 border border-slate-700 rounded-lg px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-white">{textoMontoPresupuesto(p)}</p>
                                    {(p.unidad || p.descripcion) && (
                                      <p className="text-xs text-slate-400 truncate">
                                        {etiquetaUnidad(p.unidad)}
                                        {p.descripcion ? `${p.unidad ? ' · ' : ''}${p.descripcion}` : ''}
                                      </p>
                                    )}
                                    <p className="text-xs text-slate-600">
                                      {new Date(p.enviado_en).toLocaleString('es-AR', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </p>
                                  </div>
                                  {p.aceptado_en ? (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/30">
                                      <Check className="w-3 h-3" />
                                      Aceptado
                                    </span>
                                  ) : (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                      <Clock className="w-3 h-3" />
                                      Pendiente
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* ---- Proveedor: cargar el valor ---- */
                      <div>
                        {selectedCanal.presupuesto_enviado_en && selectedCanal.presupuesto_ajuste && (
                          <div className="mb-2 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                            <p className="text-xs text-amber-400">
                              El cliente pidió ajustar el presupuesto. Cargá el nuevo valor.
                            </p>
                          </div>
                        )}
                        <h3 className="text-sm font-semibold text-white mb-1">
                          {selectedCanal.presupuesto_enviado_en && selectedCanal.presupuesto_ajuste
                            ? 'Nuevo presupuesto'
                            : 'Presupuestar'}
                        </h3>
                        <p className="text-xs text-slate-400 mb-3">
                          Coordiná los detalles por chat y cargá el valor final. Una vez enviado no se
                          puede editar.
                        </p>
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 gap-2">
                            <div>
                              <label className="block text-xs text-slate-400 mb-1">Valor ($)</label>
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={montoPresupuesto}
                                onChange={(e) => setMontoPresupuesto(e.target.value)}
                                placeholder="Ej: 25000"
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-slate-400 mb-1">Unidad</label>
                              <select
                                value={unidadMedidaPresupuesto}
                                onChange={(e) => setUnidadMedidaPresupuesto(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                              >
                                <option value="">Sin unidad</option>
                                {UNIDADES_MEDIDA.map((u) => (
                                  <option key={u.valor} value={u.valor}>{u.etiqueta}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs text-slate-400 mb-1">Detalle</label>
                              <input
                                type="text"
                                value={descripcionPresupuesto}
                                onChange={(e) => setDescripcionPresupuesto(e.target.value)}
                                maxLength={1000}
                                placeholder="Opcional"
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>
                            {parseFloat(montoPresupuesto) >= topePagoUnico && (
                              <div>
                                <label className="block text-xs text-slate-400 mb-1">
                                  Cuotas / Hitos (máx. 10)
                                </label>
                                <div className="flex items-center gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setNumeroCuotasPresupuesto(
                                        String(
                                          Math.max(
                                            2,
                                            parseInt(numeroCuotasPresupuesto, 10) - 1 || 2,
                                          ),
                                        ),
                                      )
                                    }
                                  >
                                    -
                                  </Button>
                                  <input
                                    type="number"
                                    min={2}
                                    max={10}
                                    value={numeroCuotasPresupuesto}
                                    onChange={(e) => {
                                      const n = parseInt(e.target.value, 10);
                                      if (Number.isNaN(n)) {
                                        setNumeroCuotasPresupuesto('2');
                                        return;
                                      }
                                      setNumeroCuotasPresupuesto(
                                        String(Math.min(10, Math.max(2, n))),
                                      );
                                    }}
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-center focus:outline-none focus:border-cyan-500"
                                  />
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setNumeroCuotasPresupuesto(
                                        String(
                                          Math.min(
                                            10,
                                            parseInt(numeroCuotasPresupuesto, 10) + 1 || 3,
                                          ),
                                        ),
                                      )
                                    }
                                  >
                                    +
                                  </Button>
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                  Valor estimado por cuota:{' '}
                                  {formatCurrency(
                                    Math.round(
                                      ((parseFloat(montoPresupuesto) as number) /
                                        parseInt(numeroCuotasPresupuesto, 10)) *
                                        100,
                                    ) / 100,
                                  )}
                                </p>
                                {cuotasPresupuesto.length > 0 && (
                                  <div className="mt-2">
                                    <table className="w-full text-xs border-collapse">
                                      <thead>
                                        <tr className="text-slate-400">
                                          <th className="text-left pb-1">N° Cuota</th>
                                          <th className="text-right pb-1 pr-4">Valor</th>
                                          <th className="text-left pb-1 pl-4">Vencimiento</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {cuotasPresupuesto.map((c) => (
                                          <tr
                                            key={c.numero}
                                            className="border-t border-slate-700/40"
                                          >
                                            <td className="py-1 text-slate-300">
                                              {c.numero}
                                            </td>
                                            <td className="py-1 whitespace-nowrap pr-4 text-right text-white">
                                              {formatCurrency(c.monto)}
                                            </td>
                                            <td className="py-1 whitespace-nowrap pl-4 text-slate-300">
                                              {formatDate(c.fecha)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                    <p className="text-xs text-slate-500 mt-1">
                                      La cuota 1 se paga al crear el contrato;
                                      las siguientes vencen cada 30 días.
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {presupuestoSuperaTope && (
                            <button
                              onClick={verPdfPrevisualizacion}
                              disabled={abriendoPdfPreview || !montoPresupuesto}
                              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-slate-600 hover:border-slate-400 disabled:opacity-50 text-slate-200 text-sm font-semibold rounded-lg transition-colors"
                            >
                              {abriendoPdfPreview ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <FileText className="w-4 h-4" />
                              )}
                              Ver PDF del acuerdo
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (presupuestoSuperaTope) {
                                setConfirmandoEnvioPresupuesto(true);
                                return;
                              }
                              void enviarPresupuesto();
                            }}
                            disabled={enviandoPresupuesto || !montoPresupuesto}
                            className="w-full px-4 py-2 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
                          >
                            {enviandoPresupuesto ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin inline" />
                            ) : presupuestoSuperaTope ? (
                              <PenLine className="w-4 h-4 mr-2 inline" />
                            ) : (
                              <DollarSign className="w-4 h-4 mr-2 inline" />
                            )}
                            {enviandoPresupuesto
                              ? 'Enviando...'
                              : presupuestoSuperaTope
                                ? 'Firmar y Enviar'
                                : 'Enviar presupuesto'}
                          </button>
                          {presupuestoSuperaTope && (
                            <p className="text-xs text-amber-400/90 text-center">
                              Supera ${topeServicioExpress.toLocaleString('es-AR')}: al enviar se
                              registra tu firma digital y el cliente cierra el acuerdo con la suya.
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  ) : (selectedCanal.presupuesto_enviado_en || selectedCanal.presupuesto_monto) ? (
                    selectedCanal.id_transaccion ? (
                      /* ---- Cliente: transacción creada (falta firmar y/o pagar) ---- */
                      <div className="space-y-3">
                        {operacionCancelada ? (
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-red-500/15 border border-red-500/40 flex items-center justify-center flex-shrink-0">
                              <X className="w-5 h-5 text-red-400" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-red-400">Operación cancelada</p>
                              <p className="text-xs text-slate-400">
                                La operación quedó sin efecto y no se realizará ningún cobro.
                              </p>
                            </div>
                          </div>
                        ) : pagoRealizado ? (
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-green-500/15 border border-green-500/40 flex items-center justify-center flex-shrink-0">
                              <Check className="w-5 h-5 text-green-400" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-green-400">Presupuesto pagado</p>
                              <p className="text-xs text-slate-400">
                                El pago quedó en custodia. Podés seguir su estado desde tu dashboard.
                              </p>
                            </div>
                          </div>
                        ) : montoTransaccion > topeServicioExpress ? (
                          /* ---- Cliente: acuerdo digital (supera el tope Express) ---- */
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <h3 className="text-sm font-semibold text-white">Acuerdo digital</h3>
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2 py-1 rounded-full border ${
                                  acuerdoFirmado
                                    ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                    : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                }`}
                              >
                                {acuerdoFirmado ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                {acuerdoFirmado ? 'Firmado' : 'Pendiente de firma'}
                              </span>
                            </div>
                            <p className="text-2xl font-extrabold text-white">{textoMonto(selectedCanal)}</p>
                            <p className="text-xs text-slate-400 mt-1">
                              El pago de servicios que superan ${topeServicioExpress.toLocaleString('es-AR')} requiere
                              un contrato firmado por ambas partes.
                            </p>

                            <div className="mt-3 space-y-1.5 border border-slate-700 rounded-lg p-3">
                              <p className={`text-xs flex items-center gap-2 ${firmaClienteAcuerdo ? 'text-green-400' : 'text-slate-400'}`}>
                                {firmaClienteAcuerdo ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                Firma del cliente: {firmaClienteAcuerdo ? 'registrada' : 'pendiente'}
                              </p>
                              <p className={`text-xs flex items-center gap-2 ${firmaProveedorAcuerdo ? 'text-green-400' : 'text-slate-400'}`}>
                                {firmaProveedorAcuerdo ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                Firma del proveedor: {firmaProveedorAcuerdo ? 'registrada' : 'pendiente'}
                              </p>
                            </div>

                            {cuotasCanal.length > 0 && (
                              <div className="mt-3 border border-slate-700 rounded-lg p-3 space-y-2">
                                <p className="text-xs font-semibold text-slate-300">
                                  Cuotas del acuerdo
                                </p>
                                {cuotasCanal.map((h) => (
                                  <div
                                    key={h.id_hito}
                                    className="flex items-center justify-between gap-2 text-xs"
                                  >
                                    <div>
                                      <p className="text-white font-medium">Cuota #{h.numero_hito}</p>
                                      <p className="text-slate-500">
                                        Vence {h.fecha_limite ? formatDate(h.fecha_limite) : 'sin fecha'}
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <p className="text-white">{formatCurrency(Number(h.monto))}</p>
                                      <span
                                        className={
                                          h.pagado
                                            ? 'text-green-400'
                                            : h.estado === 'cancelado'
                                              ? 'text-red-400'
                                              : 'text-slate-400'
                                        }
                                      >
                                        {h.pagado ? 'Pagada' : h.estado.replace('_', ' ')}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      {acuerdoFirmado && !h.pagado && h.estado !== 'cancelado' && (
                                        <button
                                          onClick={() => irAPagarCuota(h.id_hito)}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-700 text-white font-semibold"
                                        >
                                          <Wallet className="w-3 h-3" />
                                          Pagar
                                        </button>
                                      )}
                                      {cuotaCancelable(transaccionCanal?.estado, h) && (
                                        <button
                                          onClick={() => {
                                            setError(null);
                                            setCancelarHito(h);
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-500/40 hover:border-red-400 text-red-400 hover:text-red-300 font-semibold"
                                        >
                                          <X className="w-3 h-3" />
                                          Cancelar
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {acuerdoFirmado ? (
                              <button
                                onClick={() => irAPagarCuota()}
                                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                              >
                                <Wallet className="w-4 h-4" />
                                {cuotasPendientes.length > 1
                                  ? 'Pagar cuota'
                                  : 'Pagar'}
                              </button>
                            ) : (
                              <>
                                <button
                                  onClick={() => {
                                    if (contratoAcuerdo) setModalAcuerdoAbierto(true);
                                    else void iniciarFirmaYPago();
                                  }}
                                  disabled={pagando || cargandoContrato}
                                  className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(245,158,11,0.35)] transition-all"
                                >
                                  {(pagando || cargandoContrato) ? <Loader2 className="w-4 h-4 animate-spin" /> : <PenLine className="w-4 h-4" />}
                                  {contratoAcuerdo ? 'Revisar y firmar' : 'Generar acuerdo'}
                                </button>
                                {yaFirmeAcuerdo && (
                                  <p className="text-xs text-amber-400 mt-2 text-center">
                                    Firmaste el acuerdo. Esperando la firma del proveedor para habilitar el pago.
                                  </p>
                                )}
                              </>
                            )}

                          </div>
                        ) : (
                          /* ---- Cliente: Servicio Rápido aceptado ---- */
                          <div>
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center flex-shrink-0">
                                <Wallet className="w-5 h-5 text-cyan-400" />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-cyan-300">Presupuesto aceptado</p>
                                <p className="text-xs text-slate-400">
                                  La transacción quedó creada. Completá el pago para iniciar el servicio.
                                </p>
                              </div>
                            </div>
                            <p className="text-2xl font-extrabold text-white mt-3">{textoMonto(selectedCanal)}</p>
                            <button
                              onClick={() => pagarPresupuesto()}
                              disabled={pagando}
                              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                            >
                              {pagando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                              {pagando ? 'Generando pago...' : 'Ir a pagar'}
                            </button>
                          </div>
                        )}
                        {puedeCancelarOperacion && (
                          <button
                            onClick={() => {
                              setError(null);
                              setCancelarOperacionAbierto(true);
                            }}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-red-500/40 hover:border-red-400 text-red-400 hover:text-red-300 text-sm font-semibold rounded-lg transition-colors"
                          >
                            <X className="w-4 h-4" />
                            Cancelar operación
                          </button>
                        )}
                      </div>
                    ) : (
                      /* ---- Cliente: ver presupuesto y pagar ---- */
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-sm font-semibold text-white">Presupuesto del proveedor</h3>
                          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-green-500/15 text-green-400 border border-green-500/30">
                            <BadgeCheck className="w-3 h-3" />
                            Recibido
                          </span>
                        </div>
                        <div className="space-y-3">
                          {presupuestos.filter((p) => !p.aceptado_en).length === 0 && selectedCanal.presupuesto_monto ? (
                            <div className="border border-slate-700 rounded-lg p-3">
                              <p className="text-2xl font-extrabold text-white">{textoMonto(selectedCanal)}</p>
                              {(selectedCanal.presupuesto_unidad || selectedCanal.presupuesto_descripcion) && (
                                <p className="text-xs text-slate-400 mt-1">
                                  {etiquetaUnidad(selectedCanal.presupuesto_unidad)}
                                  {selectedCanal.presupuesto_descripcion
                                    ? `${selectedCanal.presupuesto_unidad ? ' · ' : ''}${selectedCanal.presupuesto_descripcion}`
                                    : ''}
                                </p>
                              )}
                              <button
                                onClick={() => procesarPagoPresupuesto()}
                                disabled={pagando}
                                className={`mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition-all ${
                                  Number(selectedCanal.presupuesto_monto ?? 0) > topeServicioExpress
                                    ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                                    : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                                }`}
                              >
                                {pagando && pagandoId == null ? <Loader2 className="w-4 h-4 animate-spin" /> : Number(selectedCanal.presupuesto_monto ?? 0) > topeServicioExpress ? <PenLine className="w-4 h-4" /> : <Wallet className="w-4 h-4" />}
                                {pagando && pagandoId == null
                                  ? 'Generando...'
                                  : Number(selectedCanal.presupuesto_monto ?? 0) > topeServicioExpress
                                    ? 'Firmar y Pagar'
                                    : 'Pagar'}
                              </button>
                              {Number(selectedCanal.presupuesto_monto ?? 0) > topeServicioExpress && (
                                <p className="text-xs text-amber-400/90 mt-1 text-center">
                                  Requiere firmar el contrato digital antes de pagar.
                                </p>
                              )}
                            </div>
                          ) : (
                            presupuestos
                              .filter((p) => !p.aceptado_en)
                              .map((p) => (
                                <div key={p.id_presupuesto} className="border border-slate-700 rounded-lg p-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-2xl font-extrabold text-white">{textoMontoPresupuesto(p)}</p>
                                    <span className="text-xs text-slate-500">
                                      {new Date(p.enviado_en).toLocaleString('es-AR', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  </div>
                                  {(p.unidad || p.descripcion) && (
                                    <p className="text-xs text-slate-400 mt-1">
                                      {etiquetaUnidad(p.unidad)}
                                      {p.descripcion ? `${p.unidad ? ' · ' : ''}${p.descripcion}` : ''}
                                    </p>
                                  )}
                                  <button
                                    onClick={() => procesarPagoPresupuesto(p.id_presupuesto, Number(p.monto))}
                                    disabled={pagando}
                                    className={`mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition-all ${
                                      Number(p.monto) > topeServicioExpress
                                        ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                                        : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                                    }`}
                                  >
                                    {pagando && pagandoId === p.id_presupuesto ? <Loader2 className="w-4 h-4 animate-spin" /> : Number(p.monto) > topeServicioExpress ? <PenLine className="w-4 h-4" /> : <Wallet className="w-4 h-4" />}
                                    {pagando && pagandoId === p.id_presupuesto
                                      ? 'Generando...'
                                      : Number(p.monto) > topeServicioExpress
                                        ? 'Firmar y Pagar'
                                        : 'Pagar'}
                                  </button>
                                  {Number(p.monto) > topeServicioExpress && (
                                    <p className="text-xs text-amber-400/90 mt-1 text-center">
                                      Requiere firmar el contrato digital antes de pagar.
                                    </p>
                                  )}
                                </div>
                              ))
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-2 text-center">
                          El pago se retiene en custodia hasta que confirmes la conformidad.
                        </p>
                        {!selectedCanal.id_transaccion && (
                          <button
                            onClick={() => { setAjusteAbierto(true); setError(null); setMotivoAjuste(''); }}
                            className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(245,158,11,0.35)] transition-all"
                          >
                            <DollarSign className="w-4 h-4" />
                            Ajustar Presupuesto
                          </button>
                        )}
                      </div>
                    )
                  ) : (
                    /* ---- Cliente: esperando presupuesto ---- */
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-slate-700 flex items-center justify-center flex-shrink-0 animate-pulse">
                        <Clock className="w-5 h-5 text-slate-300" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">Esperando el presupuesto</p>
                        <p className="text-xs text-slate-400">
                          El proveedor está revisando tu solicitud. Apenas envíe el valor lo vas a ver
                          acá para poder pagarlo.
                        </p>
                      </div>
                    </div>
                  ))}

                  {contratoAcuerdo && (
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-700 pt-3">
                      <Link
                        href={`/dashboard/contratos/${contratoAcuerdo.id_contrato}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-600 hover:border-slate-400 text-slate-200 text-xs font-semibold rounded-lg transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver detalle
                      </Link>
                      <button
                        onClick={verPdfEstado}
                        disabled={abriendoPdf}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-600 hover:border-slate-400 disabled:opacity-50 text-slate-200 text-xs font-semibold rounded-lg transition-colors"
                      >
                        {abriendoPdf ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileText className="w-3.5 h-3.5" />
                        )}
                        Ver PDF {acuerdoFirmado ? 'Firmado' : 'Borrador'}
                      </button>
                      {puedeNotificarInicioCanal &&
                        contratoAcuerdo.transaccion && (
                          <button
                            onClick={() =>
                              void notificarInicioServicio(
                                contratoAcuerdo.transaccion,
                              )
                            }
                            disabled={
                              iniciandoServicio ===
                              contratoAcuerdo.transaccion.id_transaccion
                            }
                            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-2 text-xs font-bold text-white shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50"
                          >
                            {iniciandoServicio ===
                            contratoAcuerdo.transaccion.id_transaccion ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Handshake className="w-3.5 h-3.5" />
                            )}
                            {otroNotificoInicioCanal
                              ? 'Confirmar comienzo de servicio'
                              : 'Notificar comienzo de servicio'}
                          </button>
                        )}
                    </div>
                  )}
                
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
