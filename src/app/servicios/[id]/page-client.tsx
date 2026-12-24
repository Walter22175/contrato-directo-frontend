'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Card, CardTitle } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api, { extractData } from '@/lib/api';
import { iconoServicio } from '@/lib/iconos';
import { etiquetaUnidadMedida, formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';
import { Shield, ArrowLeft, MessageSquare, Loader2, Send, X, BadgeCheck } from 'lucide-react';
import { LlaveIcon } from '@/components/ui/LlaveIcon';
import { ComisionPorcentaje } from '@/components/ui/ValoresVigentes';
import type { Servicio, ServicioProveedor } from '@/types';

export default function ServicioDetallePage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const [servicio, setServicio] = useState<Servicio | null>(null);
  const [proveedores, setProveedores] = useState<ServicioProveedor[]>([]);
  const [loading, setLoading] = useState(true);
  const autoAbrirRef = useRef(false);

  // Solicitud de presupuesto (inicio del flujo de contratación vía mensajería)
  const [mostrarOferta, setMostrarOferta] = useState(false);
  const [proveedorSel, setProveedorSel] = useState<string>('');
  const [descripcion, setDescripcion] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorOferta, setErrorOferta] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await api.get(`/servicios/${params.id}`);
        const data = extractData<Servicio | null>(res);
        setServicio(data);
        setProveedores(data?.servicios_proveedor || []);
      } catch {
        setServicio(null);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [params.id]);

  const abrirOferta = (idProveedor?: string) => {
    if (!user) {
      router.push('/auth/login');
      return;
    }
    const disponibles = proveedores.filter((sp) => sp.id_usuario !== user.id_usuario);
    if (disponibles.length === 0) {
      router.push('/dashboard/mis-servicios');
      return;
    }
    const prov = idProveedor
      ? disponibles.find((p) => p.id_usuario === idProveedor)
      : disponibles[0];
    setProveedorSel(prov?.id_usuario || '');
    setDescripcion('');
    setErrorOferta(null);
    setMostrarOferta(true);
  };

  // Auto-abrir el diálogo de contacto al llegar desde el catálogo (?contactar=1)
  useEffect(() => {
    if (autoAbrirRef.current) return;
    if (loading) return;
    if (searchParams.get('contactar') !== '1') return;
    if (proveedores.length === 0) return;
    autoAbrirRef.current = true;
    abrirOferta(proveedores[0].id_usuario);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, proveedores, searchParams]);

  const enviarOferta = async () => {
    if (!proveedorSel) {
      setErrorOferta('Seleccioná un proveedor');
      return;
    }
    if (descripcion.trim().length < 10) {
      setErrorOferta('Describí lo que necesitás presupuestar (mínimo 10 caracteres)');
      return;
    }
    setEnviando(true);
    setErrorOferta(null);
    try {
      const res = await api.post('/mensajeria/canales/consulta', {
        id_proveedor_destino: proveedorSel,
        mensaje_inicial: descripcion.trim(),
        id_servicio: Number(params.id),
      });
      const canal = extractData<{ id_canal?: number } | null>(res);
      const idCanal = canal?.id_canal;
      router.push(idCanal ? `/mensajeria?canal=${idCanal}` : '/mensajeria');
    } catch (e) {
      const err = e as { response?: { data?: { message?: unknown } }; message?: string };
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'No se pudo abrir la conversación';
      setErrorOferta(Array.isArray(msg) ? msg.join(', ') : String(msg ?? 'No se pudo abrir la conversación'));
    } finally {
      setEnviando(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <main className="flex-1 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full" />
        </main>
      </div>
    );
  }

  if (!servicio) {
    return (
      <div className="min-h-screen flex flex-col">
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-white mb-4">Servicio no encontrado</h1>
            <Link href="/servicios">
              <Button>Volver a servicios</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/servicios" className="inline-flex items-center gap-2 text-slate-400 hover:text-white mb-6">
        <ArrowLeft className="w-4 h-4" />
        Volver a servicios
      </Link>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Main Info */}
        <div className="lg:col-span-2">
          <Card>
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-5">
                {iconoServicio(servicio.nombre, servicio.categoria?.nombre) && (
                  <Image
                    src={iconoServicio(servicio.nombre, servicio.categoria?.nombre)!}
                    alt=""
                    width={96}
                    height={96}
                    unoptimized
                    className="w-24 h-24 object-contain flex-shrink-0"
                  />
                )}
                <div>
                  <h1 className="text-2xl font-bold text-white">{servicio.nombre}</h1>
                  <span className="text-sm text-slate-400 bg-slate-700/50 px-2 py-1 rounded mt-2 inline-block">
                    {servicio.categoria?.nombre || 'Servicio'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <LlaveIcon className="w-5 h-5 text-yellow-400" />
                <span className="text-lg font-semibold text-white">4.8</span>
                <span className="text-sm text-slate-400">(12 reseñas)</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mt-6">
              {servicio.palabras_clave?.map((kw, i) => (
                <span key={i} className="text-xs bg-slate-700/50 text-slate-300 px-3 py-1 rounded-full">
                  {kw}
                </span>
              ))}
            </div>
          </Card>

          {/* Providers */}
          <div className="mt-8">
            <h2 className="text-xl font-semibold text-white mb-4">
              Proveedores Disponibles ({proveedores.length})
            </h2>
            {proveedores.length === 0 ? (
              <Card>
                <p className="text-slate-400 text-center py-8">
                  No hay proveedores disponibles para este servicio aún.
                </p>
              </Card>
            ) : (
              <div className="space-y-4">
                {proveedores.map((sp) => (
                  <Card key={sp.id_servicio_proveedor} hover className="flex items-center gap-4">
                    <Link href={`/proveedores/${sp.id_usuario}`} className="flex items-center gap-4 flex-1">
                      <div className="w-12 h-12 bg-slate-700 rounded-full flex items-center justify-center">
                        <span className="text-white font-semibold">
                          {sp.usuario?.nombre?.[0] || 'P'}
                        </span>
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-white">
                            {sp.usuario?.nombre} {sp.usuario?.apellido}
                          </h3>
                          {sp.usuario?.perfil_proveedor?.sello_verificado && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gradient-to-r from-green-400 via-green-500 to-emerald-600 text-slate-950">
                              <BadgeCheck className="w-3 h-3" aria-hidden="true" />
                              Verificado
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-400">
                          {sp.usuario?.perfil_proveedor?.rubro_principal || sp.descripcion_personalizada || 'Proveedor profesional'}
                        </p>
                      </div>
                      <div className="text-right">
                        {sp.precio_estimado && (
                          <>
                            <p className="text-lg font-bold text-cyan-400">
                              {formatCurrency(sp.precio_estimado)}
                            </p>
                            {etiquetaUnidadMedida(sp.unidad_medida) && (
                              <p className="text-xs text-slate-400">
                                {etiquetaUnidadMedida(sp.unidad_medida)}
                              </p>
                            )}
                          </>
                        )}
                        <div className="flex items-center gap-1 text-sm text-slate-400">
                          <LlaveIcon className="w-4 h-4 text-yellow-400" />
                          <span>4.9</span>
                        </div>
                      </div>
                    </Link>
                    {sp.id_usuario === user?.id_usuario ? (
                      <Button size="sm" variant="secondary" onClick={() => router.push('/dashboard/mis-servicios')}>
                        Editar
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => abrirOferta(sp.id_usuario)}>
                        Contactar
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div>
          <Card className="sticky top-24">
            <CardTitle>Contratar Servicio</CardTitle>
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Proveedores disponibles</span>
                <span className="text-white font-medium">{proveedores.length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Tiempo de respuesta</span>
                <span className="text-white font-medium">~24h</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Comisión plataforma</span>
                <ComisionPorcentaje className="text-white font-medium" />
              </div>
              <hr className="border-slate-700" />
              {proveedores.some((sp) => sp.id_usuario !== user?.id_usuario) && (
                <Button className="w-full" size="lg" onClick={() => abrirOferta()}>
                  <MessageSquare className="w-5 h-5 mr-2" />
                  Pedir presupuesto
                </Button>
              )}
              {proveedores.length > 0 && proveedores.every((sp) => sp.id_usuario === user?.id_usuario) && (
                <Button className="w-full" size="lg" variant="secondary" onClick={() => router.push('/dashboard/mis-servicios')}>
                  Editar mis servicios
                </Button>
              )}
              <p className="text-xs text-slate-500 text-center">
                Contale al proveedor qué necesitás. Él te envía el presupuesto desde la conversación y lo pagás con custodia cuando estés de acuerdo.
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* Modal: describir lo que se quiere presupuestar */}
      {mostrarOferta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <CardTitle>Describí lo que necesitás presupuestar</CardTitle>
              <button
                onClick={() => setMostrarOferta(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {(() => {
                const provSel = proveedores.find((p) => p.id_usuario === proveedorSel);
                if (!provSel || provSel.id_usuario === user?.id_usuario) return null;
                const provUsuario = provSel.usuario ?? provSel.proveedor;
                return (
                  <div className="flex items-center gap-3 bg-slate-800/60 border border-slate-700 rounded-lg px-3 py-2.5">
                    <div className="w-9 h-9 bg-slate-700 rounded-full flex items-center justify-center flex-shrink-0">
                      <span className="text-white font-semibold text-sm">
                        {provUsuario?.nombre?.[0] || 'P'}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">
                          {provUsuario?.nombre} {provUsuario?.apellido}
                        </span>
                        {provUsuario?.perfil_proveedor?.sello_verificado && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gradient-to-r from-green-400 via-green-500 to-emerald-600 text-slate-950">
                            <BadgeCheck className="w-3 h-3" aria-hidden="true" />
                            Verificado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {provUsuario?.perfil_proveedor?.rubro_principal || 'Proveedor profesional'}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {proveedores.length > 1 && (
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Proveedor</label>
                  <select
                    value={proveedorSel}
                    onChange={(e) => setProveedorSel(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
                  >
                    {proveedores.map((sp) => (
                      <option key={sp.id_usuario} value={sp.id_usuario}>
                        {sp.usuario?.nombre} {sp.usuario?.apellido}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm text-slate-400 mb-1">
                  ¿Qué necesitás que haga el proveedor?
                </label>
                <textarea
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  rows={5}
                  maxLength={1000}
                  placeholder="Ej: Necesito impermeabilizar el techo de un quincho de 40 m2. ¿Podés pasar a verlo esta semana?"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <p className="text-xs text-slate-500 mt-1">
                  {descripcion.trim().length}/1000 · mínimo 10 caracteres
                </p>
              </div>

              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-3 text-xs text-slate-400">
                <Shield className="w-4 h-4 text-green-400 inline mr-1" />
                Se abre una conversación con el proveedor. Él te envía el presupuesto y lo pagás con
                custodia: el dinero se libera recién cuando confirmes la conformidad. La comisión del{' '}
                <ComisionPorcentaje /> se deduce del pago al proveedor.
              </div>

              {errorOferta && (
                <p className="text-sm text-red-400">{errorOferta}</p>
              )}

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setMostrarOferta(false)}
                  disabled={enviando}
                >
                  Cancelar
                </Button>
                <Button className="flex-1" onClick={enviarOferta} disabled={enviando}>
                  {enviando ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 mr-2" />
                  )}
                  Abrir conversación
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}