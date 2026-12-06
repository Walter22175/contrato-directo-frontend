'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ApiError } from '@walter22175/api-client';
import { getPublic } from '@/lib/sdk-public';
import { ShieldCheck, ShieldAlert, ShieldQuestion, Loader2, Download } from 'lucide-react';

interface ResultadoVerificacion {
  id_contrato: string;
  tipo_contrato: string;
  nombre_servicio?: string | null;
  categoria_servicio?: string | null;
  estado: string;
  fecha_generacion: string;
  fecha_firma_cliente: string | null;
  fecha_firma_proveedor: string | null;
  hash_documento: string | null;
  url_pdf_firmado?: string | null;
  firmas_registradas: number;
  autentico: boolean;
  verificado_en: string;
}

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

const estadoLabels: Record<string, string> = {
  borrador: 'Borrador (pendiente de firma)',
  pendiente_firma: 'Pendiente de firma',
  firmado: 'Firmado por ambas partes',
  cancelado: 'Cancelado',
};

const fecha = (f: string | null | undefined) =>
  f ? new Date(f).toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';

export default function VerificarContratoPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [resultado, setResultado] = useState<ResultadoVerificacion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [noEncontrado, setNoEncontrado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setResultado(null);
    setNoEncontrado(false);
    setError(null);
    setCargando(true);
    getPublic<ResultadoVerificacion>(`/contratos/${id}/verificar`)
      .then((data) => setResultado(data))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setNoEncontrado(true);
        } else {
          setError('No se pudo verificar el contrato. Intentá nuevamente.');
        }
      })
      .finally(() => setCargando(false));
  }, [id]);

  const urlDescargaFirmada =
    resultado?.estado === 'firmado'
      ? resultado.url_pdf_firmado ||
        (resultado.id_contrato && resultado.hash_documento
          ? `${API_URL}/contratos/verificar/${resultado.id_contrato}/pdf?hash=${encodeURIComponent(
              resultado.hash_documento,
            )}`
          : null)
      : null;

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link href="/" className="text-cyan-400 font-bold text-lg">
            Contrato Directo
          </Link>
          <h1 className="text-xl font-bold text-white mt-4">Verificación de Contrato</h1>
          <p className="text-slate-400 text-sm mt-1">
            Verificá la autenticidad de un contrato digital
          </p>
        </div>

        {cargando ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center">
            <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
            <p className="text-slate-400 text-sm mt-3">Verificando contrato...</p>
          </div>
        ) : error ? (
          <div className="bg-slate-900 border border-red-500/30 rounded-xl p-8 text-center">
            <ShieldAlert className="w-12 h-12 text-red-400 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-white mb-1">No se pudo verificar</h2>
            <p className="text-slate-400 text-sm">{error}</p>
          </div>
        ) : noEncontrado || !resultado ? (
          <div className="bg-slate-900 border border-red-500/30 rounded-xl p-8 text-center">
            <ShieldAlert className="w-12 h-12 text-red-400 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-white mb-1">Contrato no encontrado</h2>
            <p className="text-slate-400 text-sm">
              No existe un contrato con el ID <span className="font-mono">{id}</span> en nuestro sistema.
            </p>
          </div>
        ) : (
          <div
            className={`bg-slate-900 border rounded-xl p-8 ${
              resultado.autentico && resultado.estado === 'firmado'
                ? 'border-green-500/30'
                : 'border-yellow-500/30'
            }`}
          >
            <div className="text-center mb-6">
              {resultado.autentico && resultado.estado === 'firmado' ? (
                <ShieldCheck className="w-12 h-12 text-green-400 mx-auto mb-3" />
              ) : (
                <ShieldQuestion className="w-12 h-12 text-yellow-400 mx-auto mb-3" />
              )}
              <h2 className="text-lg font-semibold text-white">
                {resultado.autentico && resultado.estado === 'firmado'
                  ? 'Contrato Válido'
                  : 'Contrato sin firmas completas'}
              </h2>
              <p className="text-slate-400 text-sm mt-1 capitalize">
                {estadoLabels[resultado.estado] || resultado.estado}
              </p>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">ID Contrato</dt>
                <dd className="text-white font-mono text-right break-all">{resultado.id_contrato}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Tipo de servicio</dt>
                <dd className="text-white text-right">
                  {resultado.nombre_servicio || resultado.tipo_contrato}
                  {resultado.categoria_servicio ? (
                    <span className="block text-xs text-slate-400">
                      {resultado.categoria_servicio}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Generado</dt>
                <dd className="text-white text-right">{fecha(resultado.fecha_generacion)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Firma cliente</dt>
                <dd className="text-white text-right">{fecha(resultado.fecha_firma_cliente)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Firma proveedor</dt>
                <dd className="text-white text-right">{fecha(resultado.fecha_firma_proveedor)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Firmas registradas</dt>
                <dd className="text-white text-right">{resultado.firmas_registradas}</dd>
              </div>
              {resultado.hash_documento && (
                <div className="pt-3 border-t border-slate-800">
                  <dt className="text-slate-400 mb-1">Hash SHA-256</dt>
                  <dd className="text-slate-300 font-mono text-xs break-all">
                    {resultado.hash_documento}
                  </dd>
                </div>
              )}
            </dl>

            {urlDescargaFirmada && (
              <a
                href={urlDescargaFirmada}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-sm font-medium transition-colors"
              >
                <Download className="w-4 h-4" />
                Descargar PDF firmado
              </a>
            )}

            <p className="text-center text-xs text-slate-500 mt-6">
              Verificado el {fecha(resultado.verificado_en)}
            </p>
          </div>
        )}

        <div className="text-center mt-6 space-y-2">
          <p className="text-slate-500 text-sm">
            ¿Tenés el hash SHA-256 del contrato?{' '}
            <Link href="/verificar-firma" className="text-cyan-400">
              Verificá por evidencia de firma
            </Link>
          </p>
          <Link href="/" className="text-cyan-400 text-sm">
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
