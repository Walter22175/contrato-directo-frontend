'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Card, CardTitle } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api, { extractData } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { iconoServicio } from '@/lib/iconos';
import { CheckCircle, Star, Clock, Shield, MessageSquare, ArrowLeft, Handshake } from 'lucide-react';
import type { Transaccion } from '@/types';

export function CheckoutExitoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idTransaccion = searchParams.get('id_transaccion');
  const idHitoParam = searchParams.get('id_hito');
  const idHito = idHitoParam ? Number(idHitoParam) : undefined;
  const tiempoStr = searchParams.get('tiempo');

  const [transaccion, setTransaccion] = useState<Transaccion | null>(null);
  const [loading, setLoading] = useState(true);
  const [susEnviado, setSusEnviado] = useState(false);
  const [susScore, setSusScore] = useState<number | null>(null);
  const [susComentario, setSusComentario] = useState('');

  useEffect(() => {
    if (!idTransaccion) {
      router.push('/dashboard/transacciones');
      return;
    }

    const fetchTransaccion = async () => {
      try {
        const res = await api.get(`/transacciones/${idTransaccion}`);
        const data = extractData<Transaccion>(res);
        setTransaccion(data);
      } catch {
        router.push('/dashboard/transacciones');
      } finally {
        setLoading(false);
      }
    };
    fetchTransaccion();
  }, [idTransaccion, router]);

  const handleSusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!susScore || !idTransaccion) return;

    try {
      await api.post('/metricas/sus', {
        id_transaccion: idTransaccion,
        sus_score: susScore,
        sus_comentarios: susComentario,
      });
      setSusEnviado(true);
    } catch (e) {
      console.error('Error enviando SUS:', e);
    }
  };

  const tiempoMinutos = tiempoStr ? `${Math.floor(Number(tiempoStr) / 60)}m ${Number(tiempoStr) % 60}s` : 'N/A';

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full text-cyan-500" />
      </main>
    );
  }

  if (!transaccion) return null;

  const hitoPagado =
    transaccion.hitos?.find((h) => h.id_hito === idHito) ??
    transaccion.hitos?.find((h) => h.pagado) ??
    null;
  const total = hitoPagado
    ? Number(hitoPagado.monto)
    : transaccion.monto_acordado;
  const comision = hitoPagado
    ? total * Number(transaccion.comision_porcentaje ?? 8) / 100
    : transaccion.comision_monto ||
      (transaccion.monto_acordado * transaccion.comision_porcentaje) / 100;

  return (
    <main className="flex-1">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Success Header */}
        <div className="text-center mb-10">
          <div className="w-20 h-20 bg-green-500/10 border border-green-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-green-500" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">¡Pago Confirmado!</h1>
          <p className="text-slate-400 text-lg">Tu transacción se ha procesado correctamente</p>
        </div>

        {/* Transaccion Details */}
        <Card className="mb-6">
          <CardTitle>Detalle de la Transacción</CardTitle>
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-4">
              <div className="w-28 h-28 bg-cyan-500/10 border border-cyan-500/20 rounded-xl flex items-center justify-center flex-shrink-0">
                {iconoServicio(transaccion.servicio?.nombre, transaccion.servicio?.categoria?.nombre) ? (
                  <Image
                    src={iconoServicio(transaccion.servicio?.nombre, transaccion.servicio?.categoria?.nombre)!}
                    alt=""
                    width={64}
                    height={64}
                    unoptimized
                    className="w-16 h-16 object-contain"
                  />
                ) : (
                  <span className="text-5xl">🔧</span>
                )}
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-white">{transaccion.servicio?.nombre || 'Servicio'}</h3>
                <p className="text-sm text-slate-400">{transaccion.proveedor?.nombre} {transaccion.proveedor?.apellido}</p>
                <div className="flex items-center gap-4 mt-2 text-sm text-slate-400">
                  <span>{transaccion.servicio?.categoria?.nombre || 'Servicio'}</span>
                  <span>ID: {idTransaccion?.slice(0, 8)}...</span>
                </div>
              </div>
            </div>

            {hitoPagado && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-sm">
                <span className="text-slate-200">
                  Cuota #{hitoPagado.numero_hito}
                  {hitoPagado.numero_hito === 1 && (
                    <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      Pago inicial
                    </span>
                  )}
                </span>
                <span className="font-bold text-cyan-300">
                  {formatCurrency(total)}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-700">
              <div>
                <p className="text-xs text-slate-500">Monto total del servicio</p>
                <p className="font-semibold text-white">{formatCurrency(transaccion.monto_acordado)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Comisión ({transaccion.comision_porcentaje ?? 8}%, se deduce al proveedor)</p>
                <p className="font-semibold text-white">{formatCurrency(comision)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Tiempo de pago</p>
                <p className="font-semibold text-white">{tiempoMinutos}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  {hitoPagado
                    ? `Total pagado (cuota #${hitoPagado.numero_hito})`
                    : 'Total Pagado'}
                </p>
                <p className="font-bold text-cyan-400 text-lg">{formatCurrency(total)}</p>
              </div>
            </div>
          </div>
        </Card>

        {/* Cronograma de cuotas (ticket de pago) */}
        {transaccion.hitos && transaccion.hitos.length > 0 && (
          <Card className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Cronograma de cuotas</CardTitle>
              <span className="text-xs text-slate-400">
                {transaccion.hitos.length} cuotas · vencen cada 30 días
              </span>
            </div>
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
                    const esPagada = h.id_hito === hitoPagado?.id_hito;
                    return (
                      <tr
                        key={h.id_hito}
                        className={`border-b border-slate-800/60 ${
                          esPagada ? 'bg-cyan-500/10' : ''
                        }`}
                      >
                        <td className="py-2 text-slate-300">
                          #{h.numero_hito}
                          {h.numero_hito === 1 && (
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
            <p className="mt-3 text-xs text-slate-500">
              Las cuotas siguientes se abonan desde Mis Transacciones antes de su
              vencimiento. Los valores son aproximados y pueden ajustarse al
              redondear cada cuota.
            </p>
          </Card>
        )}

        {/* Recordatorio: Comienzo de servicio y anticipo del 30% */}
        {transaccion.estado === 'en_custodia' && !transaccion.fecha_inicio_servicio_at && (
          <Card className="mb-6 bg-cyan-500/10 border-cyan-500/20">
            <div className="flex items-start gap-3 p-4">
              <Handshake className="w-5 h-5 text-cyan-400 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold text-white">¿Comenzó el servicio?</p>
                <p className="text-sm text-slate-300 mt-1">
                  El pago se acreditó correctamente. Ahora notificá a la
                  plataforma cuándo comenzó el trabajo. Cuando ambas partes
                  confirmen el inicio, empieza el conteo de 72 horas para la
                  liberación anticipada del 30% (servicios mayores a 3 días).
                </p>
                <Button
                  onClick={() => router.push(`/dashboard/inicio-servicio`)}
                  className="mt-3 w-full bg-cyan-500 hover:bg-cyan-400 text-black font-bold py-2 rounded-lg transition-colors"
                >
                  Comenzó el Servicio
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Status & Security */}
        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <Card className="bg-green-500/10 border-green-500/20">
            <div className="flex items-center gap-3 p-4">
              <Shield className="w-6 h-6 text-green-500" />
              <div>
                <p className="text-xs text-slate-500">Pago Seguro</p>
                <p className="font-semibold text-white">PCI DSS Compliant</p>
              </div>
            </div>
          </Card>
          <Card className="bg-blue-500/10 border-blue-500/20">
            <div className="flex items-center gap-3 p-4">
              <Clock className="w-6 h-6 text-blue-500" />
              <div>
                <p className="text-xs text-slate-500">Pago en Custodia</p>
                <p className="font-semibold text-white">Liberación tras conformidad</p>
              </div>
            </div>
          </Card>
          <Card className="bg-cyan-500/10 border-cyan-500/20">
            <div className="flex items-center gap-3 p-4">
              <MessageSquare className="w-6 h-6 text-cyan-500" />
              <div>
                <p className="text-xs text-slate-500">Soporte 24/7</p>
                <p className="font-semibold text-white">Centro de ayuda disponible</p>
              </div>
            </div>
          </Card>
        </div>

        {/* SUS Survey */}
        {!susEnviado && (
          <Card className="mb-6 bg-cyan-500/5 border-cyan-500/20">
            <CardTitle className="flex items-center gap-2">
              <Star className="w-5 h-5 text-yellow-400" />
              ¡Tu opinión nos importa! (SUS)
            </CardTitle>
            <p className="text-slate-400 text-sm mt-2 mb-6">
              Calificá tu experiencia de pago (escala 0-100). Nos ayuda a mejorar.
            </p>
            <form onSubmit={handleSusSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Puntuación SUS: <span className="text-cyan-400 font-bold">{susScore || 0}</span>/100
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={susScore || 50}
                  onChange={(e) => setSusScore(Number(e.target.value))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                />
                <div className="flex justify-between text-xs text-slate-500">
                  <span>0 - Muy difícil</span>
                  <span>50 - Neutral</span>
                  <span>100 - Muy fácil</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Comentario (opcional)
                </label>
                <textarea
                  value={susComentario}
                  onChange={(e) => setSusComentario(e.target.value)}
                  rows={3}
                  placeholder="¿Qué te gustó? ¿Qué mejoraríamos?"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <Button type="submit" className="w-full" size="lg">
                Enviar Encuesta
              </Button>
            </form>
          </Card>
        )}

        {susEnviado && (
          <Card className="mb-6 bg-green-500/10 border-green-500/20">
            <div className="flex items-center gap-3 p-4">
              <CheckCircle className="w-6 h-6 text-green-500" />
              <div>
                <p className="font-semibold text-white">¡Gracias por tu feedback!</p>
                <p className="text-sm text-slate-400">Tu puntuación SUS: {susScore}/100</p>
              </div>
            </div>
          </Card>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-4">
          <Button
            onClick={() => router.push(`/servicios/${transaccion.id_servicio}`)}
            variant="outline"
            className="flex-1"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Volver al Servicio
          </Button>
          <Button
            onClick={() => router.push('/dashboard/transacciones')}
            className="flex-1"
          >
            Ver Mis Transacciones
          </Button>
        </div>

        <div className="mt-8 text-center">
          <p className="text-slate-500 text-sm">
            ¿Necesitás ayuda?{' '}
            <Link href="/ayuda" className="text-cyan-400 hover:underline">Centro de Ayuda</Link>
            {' '}·{' '}
            <Link href="/dashboard/tickets" className="text-cyan-400 hover:underline">Crear Ticket</Link>
          </p>
        </div>
      </div>
    </main>
  );
}