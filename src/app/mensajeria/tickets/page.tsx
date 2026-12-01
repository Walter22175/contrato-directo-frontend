'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api, { extractData } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { ArrowLeft, Clock, Wallet } from 'lucide-react';
import type { Transaccion } from '@/types';

export default function TicketsPage() {
  const { user } = useAuthStore();
  const [tickets, setTickets] = useState<Transaccion[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTickets = useCallback(async () => {
    if (!user?.id_usuario) return;
    setLoading(true);
    try {
      const res = await api.get('/transacciones');
      const data = extractData<{ data?: Transaccion[] } | Transaccion[] | null>(res);
      setTickets(Array.isArray(data) ? data : data?.data || []);
    } catch {
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id_usuario]);

  useEffect(() => { void fetchTickets(); }, [fetchTickets]);

  return (
    <div className="max-w-4xl mx-auto px-3 py-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Link href="/mensajeria" className="text-slate-400 hover:text-white">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-lg font-bold text-white">Historial de tickets</h1>
        </div>
        <Button size="sm" onClick={() => void fetchTickets()}>
          <Clock className="w-3 h-3 mr-1" />
          Refrescar
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="animate-spin w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full" />
        </div>
      ) : tickets.length === 0 ? (
        <p className="text-center text-sm text-slate-500 py-10">No tenés tickets aún</p>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {tickets.map((t) => {
            const esMioProveedor = t.id_proveedor === user?.id_usuario;
            const pendiente = t.estado === 'pendiente';
            return (
              <Card key={t.id_transaccion} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-bold text-white">
                    ${Number(t.monto_acordado ?? 0).toLocaleString('es-AR', { maximumFractionDigits: 0 })}
                  </p>
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    pendiente ? 'bg-amber-500/15 text-amber-400' : 'bg-green-500/15 text-green-400'
                  }`}>
                    {t.estado}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 truncate">{t.descripcion || 'Servicio'}</p>
                {esMioProveedor ? (
                  <p className="text-[11px] text-slate-500 mt-1 truncate">
                    Cliente: {t.cliente?.nombre} {t.cliente?.apellido}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-1 truncate">
                    Proveedor: {t.proveedor?.nombre} {t.proveedor?.apellido}
                  </p>
                )}
                {!esMioProveedor && pendiente && (
                  <a
                    href={`/checkout?id_transaccion=${t.id_transaccion}`}
                    className="mt-2 inline-flex items-center justify-center gap-1 w-full text-xs font-bold text-white bg-gradient-to-r from-cyan-500 to-blue-600 rounded px-3 py-1.5"
                  >
                    <Wallet className="w-3 h-3" />
                    Pagar
                  </a>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}