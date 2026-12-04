'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth';
import { useNotificationStore } from '@/store/notifications';
import api, { extractData, mensajeError } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import {
  MessageSquare, Send, Plus, ArrowLeft, Clock, User,
  DollarSign, Check, CheckCheck, Loader2, X, Lock, BadgeCheck, Wallet
} from 'lucide-react';
import type { CanalComunicacion, MensajePrivado, Usuario, Presupuesto } from '@/types';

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

export default function MensajeriaPage() {
  const { user } = useAuthStore();
  const router = useRouter();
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
  const [enviandoPresupuesto, setEnviandoPresupuesto] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [pagandoId, setPagandoId] = useState<number | null>(null);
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

  const cargarMensajes = async (idCanal: number) => {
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
  };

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

  const refrescarCanal = async (idCanal: number) => {
    try {
      const res = await api.get(`/mensajeria/canales/${idCanal}`);
      const data = extractData<CanalComunicacion | null>(res);
      if (data) {
        setSelectedCanal((prev) => (prev && prev.id_canal === idCanal ? data : prev));
        setCanales((prev) => prev.map((c) => (c.id_canal === idCanal ? { ...c, ...data } : c)));
      }
    } catch {
      /* se ignora: la lista se refresca al volver */
    }
  };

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
  }, [notificaciones, refrescarCanalesEnSegundoPlano]);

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
    void cargarMensajes(canal.id_canal);
    void cargarPresupuestos(canal.id_canal);
    // Al abrir la conversación se marcan como leídos y se limpia el contador
    if ((canal.mensajes_sin_leer ?? 0) > 0) {
      setCanales((prev) =>
        prev.map((c) => (c.id_canal === canal.id_canal ? { ...c, mensajes_sin_leer: 0 } : c)),
      );
      void api.post(`/mensajeria/canales/${canal.id_canal}/leer`).catch(() => {});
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
    <div className="max-w-[1500px] mx-auto px-2 sm:px-3 py-3">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h1 className="text-lg font-bold text-white">Mensajería</h1>
          <p className="text-slate-400 text-[11px]">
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

      <div className="grid lg:grid-cols-12 gap-3">
        {/* Lista de canales */}
        <div className="lg:col-span-3 space-y-2">
          <Card>
            <div className="p-2.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">Tus conversaciones</h2>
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
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left transition-colors border-2 ${
                            canalSeleccionadoEnGrupo
                              ? `border-cyan-400/70 bg-cyan-500/15${g.resaltado ? ' nuevo-flash' : ''}`
                              : g.resaltado
                                ? 'border-emerald-400 bg-emerald-500/20 nuevo-flash shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_18px_-14px_rgba(16,185,129,0.95)]'
                                : 'border-transparent bg-slate-800/50 hover:bg-slate-700'
                          }`}
                        >
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${g.resaltado ? 'bg-emerald-400 text-emerald-950' : 'bg-slate-700'}`}>
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs text-white truncate ${g.resaltado ? 'font-semibold' : ''}`}>{g.nombre}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {unCanal
                                ? g.canales[0].tipo_canal === 'consulta'
                                  ? 'Consulta de presupuesto'
                                  : 'Transacción'
                                : `${g.canales.length} conversaciones`}
                              {unCanal && g.canales[0].presupuesto_enviado_en && !g.canales[0].id_transaccion && (
                                <span className="text-cyan-400 font-semibold"> · Presupuesto listo</span>
                              )}
                              {unCanal && g.canales[0].presupuesto_enviado_en && g.canales[0].id_transaccion && (
                                <span className="text-green-400 font-semibold"> · Pagado</span>
                              )}
                            </p>
                          </div>
                          {g.sinLeer > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                              {g.sinLeer}
                            </span>
                          )}
                        </button>
                        {!unCanal && expandido && (
                          <div className="ml-6 space-y-1">
                            {ordenados.map((c) => {
                              const resaltadoCanal = resaltadosNoLeidos.has(c.id_canal);
                              const seleccionado = selectedCanal?.id_canal === c.id_canal;
                              return (
                                <button
                                  key={c.id_canal}
                                  onClick={() => abrirCanal(c)}
                                  className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left text-[11px] transition-colors border ${
                                    seleccionado
                                      ? 'border-cyan-400/70 bg-cyan-500/15 text-white'
                                      : resaltadoCanal
                                        ? 'border-emerald-400/70 bg-emerald-500/10 text-emerald-100'
                                        : 'border-slate-700 bg-slate-900/40 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="flex-1 min-w-0 truncate">
                                    {c.tipo_canal === 'consulta' ? 'Consulta de presupuesto' : 'Transacción'}
                                  </span>
                                  {resaltadoCanal && (c.mensajes_sin_leer ?? 0) > 0 && (
                                    <span className="min-w-[16px] h-4 px-1 bg-red-500 text-white text-[9px] font-semibold rounded-full flex items-center justify-center">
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
              <Card className="flex-shrink-0">
                <div className="flex items-center justify-between p-2.5 border-b border-slate-700">
                  <div className="flex items-center gap-3">
                    <ArrowLeft className="w-4 h-4 text-slate-400 hover:text-white cursor-pointer" onClick={() => setSelectedCanal(null)} />
                    <div className="w-10 h-10 bg-slate-700 rounded-full flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-slate-300" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white truncate">
                        {otroParticipante(selectedCanal) ? [otroParticipante(selectedCanal)!.nombre, otroParticipante(selectedCanal)!.apellido].filter(Boolean).join(' ') : 'Usuario'}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {selectedCanal.tipo_canal === 'consulta' ? 'Consulta de presupuesto' : 'Transacción'} ·
                        {selectedCanal.estado}
                      </p>
                      {selectedCanal.servicio?.nombre && (
                        <p className="text-[11px] text-slate-400 truncate">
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
                      return (
                        <div
                          key={m.id_mensaje}
                          className={`flex ${esYo ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`max-w-[80%] p-3 rounded-lg ${
                            esYo
                              ? 'bg-cyan-600 text-white'
                              : m.leido
                                ? 'bg-slate-800 text-slate-200'
                                : 'bg-emerald-900/50 text-emerald-50 border border-emerald-500/60 shadow-[0_0_10px_rgba(16,185,129,0.25)]'
                          }`}>
                            <p className="text-sm whitespace-pre-wrap break-words">{m.contenido}</p>
                            <p className="text-[10px] mt-1 text-right flex items-center justify-end gap-1">
                              <span className={esYo ? 'text-cyan-100/80' : 'text-slate-400'}>
                                {new Date(m.fecha_envio).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {esYo && (m.leido ? (
                                <span className="inline-flex items-center gap-0.5 text-emerald-200 font-medium" title="Visto por la otra parte">
                                  <CheckCheck className="w-3 h-3" /> Visto
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 text-cyan-100/70" title="Mensaje enviado">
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
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-cyan-500"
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
          <Card className="h-[calc(100vh-150px)] min-h-[520px] flex flex-col">
            <div className="p-2.5 border-b border-slate-700 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Presupuestos</h2>
              <Link
                href="/mensajeria/tickets"
                className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 hover:text-white border border-cyan-500/40 rounded px-2 py-0.5"
              >
                Tickets
              </Link>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">

                  {selectedCanal && selectedCanal.tipo_canal === 'consulta' && (esProveedorDelCanal ? (
                    selectedCanal.presupuesto_enviado_en && !selectedCanal.presupuesto_ajuste ? (
                      /* ---- Proveedor: valor enviado, bloqueado ---- */
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-sm font-semibold text-white">Presupuesto enviado</h3>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-slate-700 text-slate-300">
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
                                      <p className="text-[11px] text-slate-400 truncate">
                                        {etiquetaUnidad(p.unidad)}
                                        {p.descripcion ? `${p.unidad ? ' · ' : ''}${p.descripcion}` : ''}
                                      </p>
                                    )}
                                    <p className="text-[10px] text-slate-600">
                                      {new Date(p.enviado_en).toLocaleString('es-AR', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </p>
                                  </div>
                                  {p.aceptado_en ? (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/30">
                                      <Check className="w-3 h-3" />
                                      Aceptado
                                    </span>
                                  ) : (
                                    <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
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
                            <p className="text-[11px] text-amber-400">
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
                          </div>
                          <button
                            onClick={enviarPresupuesto}
                            disabled={enviandoPresupuesto || !montoPresupuesto}
                            className="w-full px-4 py-2 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
                          >
                            {enviandoPresupuesto ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin inline" />
                            ) : (
                              <DollarSign className="w-4 h-4 mr-2 inline" />
                            )}
                            {enviandoPresupuesto ? 'Enviando...' : 'Enviar presupuesto'}
                          </button>
                        </div>
                      </div>
                    )
                  ) : (selectedCanal.presupuesto_enviado_en || selectedCanal.presupuesto_monto) ? (
                    selectedCanal.id_transaccion ? (
                      /* ---- Cliente: ya pagó ---- */
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-green-500/15 border border-green-500/40 flex items-center justify-center flex-shrink-0">
                          <Check className="w-5 h-5 text-green-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-green-400">Presupuesto pagado</p>
                          <p className="text-xs text-slate-400">
                            Se generó la transacción. Podés seguir su estado desde tu dashboard.
                          </p>
                        </div>
                      </div>
                    ) : (
                      /* ---- Cliente: ver presupuesto y pagar ---- */
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-sm font-semibold text-white">Presupuesto del proveedor</h3>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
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
                                onClick={() => pagarPresupuesto()}
                                disabled={pagando}
                                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                              >
                                {pagando && pagandoId == null ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                                {pagando && pagandoId == null ? 'Generando pago...' : 'Pagar'}
                              </button>
                            </div>
                          ) : (
                            presupuestos
                              .filter((p) => !p.aceptado_en)
                              .map((p) => (
                                <div key={p.id_presupuesto} className="border border-slate-700 rounded-lg p-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-2xl font-extrabold text-white">{textoMontoPresupuesto(p)}</p>
                                    <span className="text-[10px] text-slate-500">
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
                                    onClick={() => pagarPresupuesto(p.id_presupuesto)}
                                    disabled={pagando}
                                    className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow-[0_0_16px_rgba(34,211,238,0.35)] transition-all"
                                  >
                                    {pagando && pagandoId === p.id_presupuesto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                                    {pagando && pagandoId === p.id_presupuesto ? 'Generando pago...' : 'Pagar'}
                                  </button>
                                </div>
                              ))
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-2 text-center">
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
                
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
