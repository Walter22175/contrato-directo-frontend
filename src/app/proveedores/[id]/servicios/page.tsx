'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardTitle } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api, { extractData } from '@/lib/api';
import {
  ArrowLeft, Globe, DollarSign, Share2, MessageSquare, Send, Loader2, X, BadgeCheck,
} from 'lucide-react';
import { LlaveIcon } from '@/components/ui/LlaveIcon';
import { useAuthStore } from '@/store/auth';
import { etiquetaUnidadMedida } from '@/lib/utils';
import type { ServicioProveedor } from '@/types';

interface ServicioPublicado {
  id_servicio_proveedor: number;
  id_servicio: number;
  nombre: string;
  categoria?: string;
  precio_estimado?: number | null;
  moneda?: string;
  unidad_medida?: ServicioProveedor['unidad_medida'] | null;
  descripcion_personalizada?: string;
  disponible: boolean;
}

interface ProveedorServicios {
  id_usuario: string;
  nombre?: string;
  apellido?: string;
  rubro_principal?: string;
  descripcion?: string;
  sitio_web?: string;
  redes_sociales?: Record<string, string>;
  sello_verificado: boolean;
  proveedor_destacado: boolean;
  calificacion_promedio?: number | null;
  cantidad_valoraciones: number;
  servicios?: ServicioPublicado[];
}

const redesSociales: { clave: string; etiqueta: string }[] = [
  { clave: 'facebook', etiqueta: 'Facebook' },
  { clave: 'instagram', etiqueta: 'Instagram' },
  { clave: 'twitter', etiqueta: 'Twitter' },
  { clave: 'linkedin', etiqueta: 'LinkedIn' },
  { clave: 'youtube', etiqueta: 'YouTube' },
];

export default function ServiciosDelProveedorPage() {
  const params = useParams();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [proveedor, setProveedor] = useState<ProveedorServicios | null>(null);
  const [loading, setLoading] = useState(true);

  const esMismoProveedor = !!(
    user?.id_usuario &&
    (proveedor?.id_usuario === user.id_usuario || params.id === user.id_usuario)
  );

  // Diálogo "Describí lo que necesitás presupuestar"
  const [solicitud, setSolicitud] = useState<{ idServicio: number; nombre: string } | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorSolicitud, setErrorSolicitud] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get(`/proveedores/${params.id}`);
      setProveedor(extractData<ProveedorServicios | null>(res));
    } catch {
      setProveedor(null);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const abrirSolicitud = (idServicio: number, nombre: string) => {
    if (!user) {
      router.push('/auth/login');
      return;
    }
    setSolicitud({ idServicio, nombre });
    setDescripcion('');
    setErrorSolicitud(null);
  };

  const enviarSolicitud = async () => {
    if (!solicitud || !proveedor) return;
    if (descripcion.trim().length < 10) {
      setErrorSolicitud('Describí lo que necesitás presupuestar (mínimo 10 caracteres)');
      return;
    }
    setEnviando(true);
    setErrorSolicitud(null);
    try {
      const res = await api.post('/mensajeria/canales/consulta', {
        id_proveedor_destino: proveedor.id_usuario,
        mensaje_inicial: descripcion.trim(),
        id_servicio: solicitud.idServicio,
      });
      const canal = extractData<{ id_canal?: number } | null>(res);
      const idCanal = canal?.id_canal;
      router.push(idCanal ? `/mensajeria?canal=${idCanal}` : '/mensajeria');
    } catch (e) {
      const err = e as { response?: { data?: { message?: unknown } }; message?: string };
      const msg = err?.response?.data?.message || err?.message || 'No se pudo abrir la conversación';
      setErrorSolicitud(Array.isArray(msg) ? msg.join(', ') : String(msg ?? 'No se pudo abrir la conversación'));
    } finally {
      setEnviando(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 flex justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!proveedor) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-4">Proveedor no encontrado</h1>
        <Link href="/proveedores">
          <Button>Volver a proveedores</Button>
        </Link>
      </div>
    );
  }

  const servicios = proveedor.servicios || [];
  const nombreCompleto = [proveedor.nombre, proveedor.apellido].filter(Boolean).join(' ');
  const tieneContacto = Boolean(
    proveedor.sitio_web ||
    redesSociales.some(({ clave }) => proveedor.redes_sociales?.[clave])
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link
        href={`/proveedores/${proveedor.id_usuario}`}
        className="inline-flex items-center gap-2 text-slate-400 hover:text-white mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al perfil del proveedor
      </Link>

      <Card className="mb-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-cyan-400 rounded-full flex items-center justify-center flex-shrink-0">
            <span className="text-white text-2xl font-bold">{proveedor.nombre?.[0] || 'P'}</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-white truncate">{nombreCompleto}</h1>
              {proveedor.sello_verificado && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-3 py-1.5 rounded-full bg-gradient-to-r from-green-400 via-green-500 to-emerald-600 text-slate-950 shadow-[0_0_14px_rgba(34,197,94,0.6)] ring-1 ring-white/30">
                  <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                  Verificado
                </span>
              )}
            </div>
            <p className="text-slate-400">{proveedor.rubro_principal || 'Proveedor profesional'}</p>
            <div className="flex items-center gap-2 mt-1 text-sm text-slate-500">
              <LlaveIcon className="w-4 h-4 text-yellow-400" aria-hidden="true" />
              <span>
                {Number(proveedor.calificacion_promedio ?? 0).toFixed(1)} ({proveedor.cantidad_valoraciones} reseñas)
              </span>
            </div>
          </div>
        </div>
      </Card>

      <Card className="mb-6">
        <CardTitle>Servicios disponibles</CardTitle>
        {servicios.length === 0 ? (
          <div className="mt-4 text-center py-8">
            <DollarSign className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">Este proveedor aún no tiene servicios publicados</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {servicios.map((s) => (
              <div
                key={s.id_servicio_proveedor}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-700/30 rounded-lg"
              >
                <div className="min-w-0">
                  <h4 className="text-sm font-medium text-white">{s.nombre}</h4>
                  <p className="text-xs text-slate-400">
                    {[s.categoria, s.descripcion_personalizada].filter(Boolean).join(' · ')}
                  </p>
                  {!s.disponible && (
                    <p className="text-xs text-amber-400 mt-1">Temporalmente no disponible</p>
                  )}
                </div>
                <div className="flex items-center gap-4 flex-shrink-0">
                  <div className="text-right">
                    {s.precio_estimado != null && (
                      <p className="text-sm font-semibold text-cyan-400">
                        ${Number(s.precio_estimado).toLocaleString('es-AR')}
                      </p>
                    )}
                    <p className="text-xs text-slate-500">
                      {[s.moneda || 'ARS', etiquetaUnidadMedida(s.unidad_medida)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {esMismoProveedor ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => router.push('/dashboard/mis-servicios')}
                    >
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Editar
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={!s.disponible}
                      onClick={() => abrirSolicitud(s.id_servicio, s.nombre)}
                    >
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Contactar
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardTitle>Contacto</CardTitle>
        <div className="mt-4 space-y-2 text-sm">
          {proveedor.sitio_web && (
            <a
              href={proveedor.sitio_web}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-slate-400 hover:text-white"
            >
              <Globe className="w-4 h-4" />
              Sitio web
            </a>
          )}
          {redesSociales
            .filter(({ clave }) => proveedor.redes_sociales?.[clave])
            .map(({ clave, etiqueta }) => (
              <a
                key={clave}
                href={proveedor.redes_sociales?.[clave]}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-400 hover:text-white"
              >
                <Share2 className="w-4 h-4" />
                {etiqueta}
              </a>
            ))}
          {!tieneContacto && (
            <p className="text-slate-400">
              Este proveedor aún no publicó datos de contacto. Podés contratarlo directamente desde
              uno de sus servicios.
            </p>
          )}
        </div>
      </Card>

      {/* Modal: describir lo que se quiere presupuestar */}
      {solicitud && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">
                Describí lo que necesitás presupuestar
              </h2>
              <button
                onClick={() => setSolicitud(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-3 bg-slate-800/60 border border-slate-700 rounded-lg px-3 py-2.5">
                <div className="w-9 h-9 bg-slate-700 rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-semibold text-sm">{proveedor.nombre?.[0] || 'P'}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{nombreCompleto}</span>
                    {proveedor.sello_verificado && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gradient-to-r from-green-400 via-green-500 to-emerald-600 text-slate-950">
                        <BadgeCheck className="w-3 h-3" aria-hidden="true" />
                        Verificado
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {proveedor.rubro_principal || 'Proveedor profesional'}
                  </p>
                </div>
              </div>

              <div className="bg-slate-800/60 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-300">
                Servicio: <span className="text-white font-medium">{solicitud.nombre}</span>
              </div>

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
                Se abre una conversación con {nombreCompleto || 'el proveedor'}. Él te envía el
                presupuesto y lo pagás con custodia cuando estés de acuerdo.
              </div>

              {errorSolicitud && <p className="text-sm text-red-400">{errorSolicitud}</p>}

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setSolicitud(null)}
                  disabled={enviando}
                >
                  Cancelar
                </Button>
                <Button className="flex-1" onClick={enviarSolicitud} disabled={enviando}>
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
