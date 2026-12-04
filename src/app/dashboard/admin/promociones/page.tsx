'use client';

import { useState, useEffect, useCallback } from 'react';
import api, { extractData, mensajeError } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Image from 'next/image';
import { Plus, Edit, Trash2, Save, X, Image as ImageIcon, Loader2, Search, Tag, CalendarClock, CheckCircle2, TrendingUp, Megaphone, Sparkles } from 'lucide-react';
import { Promocion, CreatePromocionDto } from '@/types';

interface MetricasPromociones {
  total: number;
  activas: number;
  inactivas: number;
  vigentes: number;
  programadas: number;
  vencidas: number;
  por_vencer_7dias: number;
  valor_vigente: number;
}

export default function AdminPromocionesPage() {
  const [promociones, setPromociones] = useState<Promocion[]>([]);
  const [metricas, setMetricas] = useState<MetricasPromociones | null>(null);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Promocion | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const [formData, setFormData] = useState<CreatePromocionDto>({
    titulo: '',
    descripcion: '',
    precio: 0,
    moneda: 'ARS',
    imagen_url: '',
    enlace: '',
    activa: true,
    orden: 0,
    fecha_inicio: new Date().toISOString().split('T')[0],
    fecha_fin: '',
  });

  const fetchPromociones = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/promociones');
      const raw = extractData<Promocion[] | { data?: Promocion[] }>(res);
      const lista = Array.isArray(raw) ? raw : raw?.data || [];
      setPromociones(Array.isArray(lista) ? lista : []);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  const fetchMetricas = useCallback(async () => {
    try {
      const res = await api.get('/promociones/metricas');
      setMetricas(extractData<MetricasPromociones>(res));
    } catch {}
  }, []);

  useEffect(() => {
    fetchPromociones();
    fetchMetricas();
  }, [fetchPromociones, fetchMetricas]);

  const promocionesFiltradas = promociones.filter((p) =>
    p.titulo.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.descripcion.toLowerCase().includes(busqueda.toLowerCase())
  );

  const hoy = new Date().toISOString().split('T')[0];
  const esVigente = (p: Promocion) =>
    p.activa && p.fecha_inicio.split('T')[0] <= hoy && (!p.fecha_fin || p.fecha_fin.split('T')[0] >= hoy);

  // Misma regla que usa el header: primera vigente por orden ASC, luego más reciente.
  // La siguiente (si existe) es la que reemplaza a la galería en el body del home.
  const vigentesOrdenadas = [...promociones]
    .filter(esVigente)
    .sort((a, b) => a.orden - b.orden || b.fecha_creacion.localeCompare(a.fecha_creacion));
  const promoHeader = vigentesOrdenadas[0];
  const promoBody = vigentesOrdenadas[1];

  const resetForm = () => {
    setFormData({
      titulo: '',
      descripcion: '',
      precio: 0,
      moneda: 'ARS',
      imagen_url: '',
      enlace: '',
      activa: true,
      orden: 0,
      fecha_inicio: new Date().toISOString().split('T')[0],
      fecha_fin: '',
    });
    setEditando(null);
    setPreviewUrl(null);
    setErrorForm(null);
  };

  const abrirModalCrear = () => {
    resetForm();
    setModalAbierto(true);
  };

  const abrirModalEditar = (promocion: Promocion) => {
    setFormData({
      titulo: promocion.titulo,
      descripcion: promocion.descripcion,
      precio: promocion.precio,
      moneda: promocion.moneda,
      imagen_url: promocion.imagen_url,
      enlace: promocion.enlace || '',
      activa: promocion.activa,
      orden: promocion.orden,
      fecha_inicio: promocion.fecha_inicio.split('T')[0],
      fecha_fin: promocion.fecha_fin?.split('T')[0] || '',
    });
    setEditando(promocion);
    setPreviewUrl(promocion.imagen_url || null);
    setErrorForm(null);
    setModalAbierto(true);
  };

  /** Comprime y convierte a data URL para que la imagen entre en la promo (la guarda el backend). */
  const comprimirImagen = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new window.Image();
        img.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida'));
        img.onload = () => {
          const maxAncho = 760;
          const escala = Math.min(1, maxAncho / (img.width || maxAncho));
          const lienzo = document.createElement('canvas');
          lienzo.width = Math.round(img.width * escala);
          lienzo.height = Math.round(img.height * escala);
          const ctx = lienzo.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
          resolve(lienzo.toDataURL('image/jpeg', 0.82));
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorForm(null);
    try {
      const comprimida = await comprimirImagen(file);
      setFormData(prev => ({ ...prev, imagen_url: comprimida }));
      setPreviewUrl(comprimida);
    } catch (error) {
      setErrorForm(mensajeError(error, 'No se pudo procesar la imagen'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorForm(null);

    try {
      const payload = { ...formData };
      if (!payload.fecha_fin) delete payload.fecha_fin;
      if (!payload.enlace) delete payload.enlace;

      if (editando) {
        await api.patch(`/promociones/${editando.id_promocion}`, payload);
      } else {
        await api.post('/promociones', payload);
      }
      fetchPromociones();
      fetchMetricas();
      setModalAbierto(false);
      resetForm();
    } catch (error) {
      setErrorForm(mensajeError(error, 'No se pudo guardar la promoción'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEliminar = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar esta promoción?')) return;
    try {
      await api.delete(`/promociones/${id}`);
      fetchPromociones();
      fetchMetricas();
    } catch (error) {
      setErrorForm(mensajeError(error, 'No se pudo eliminar la promoción'));
    }
  };

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.src = '/logo-institucional.png';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Gestión de Promociones</h1>
        <Button onClick={abrirModalCrear}>
          <Plus className="w-4 h-4 mr-2" />
          Nueva Promoción
        </Button>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-pulse-cobalt/30 bg-pulse-cobalt/5 p-4 text-sm text-slate-300">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <p>
          La primera promoción <strong className="text-white">vigente</strong> (menor orden) es la que se
          muestra en el <span className="text-cyan-400">flex promocional del header</span>, arriba a la
          derecha. La siguiente se muestra en el <span className="text-cyan-400">body del home</span>,
          reemplazando a la galería de clientes. Editalas, pausalas o reemplazalas desde acá y el sitio
          cambia en el próximo refresco.
          {promoHeader && (
            <>
              {' '}Actual en header: <span className="text-white">«{promoHeader.titulo}»</span>
            </>
          )}
        </p>
      </div>

      {metricas && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <div className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">Promociones totales</span>
                <Tag className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-white">{metricas.total}</div>
              <div className="text-xs text-slate-500 mt-1">
                {metricas.activas} activas · {metricas.inactivas} inactivas
              </div>
            </div>
          </Card>
          <Card>
            <div className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">Vigentes</span>
                <CheckCircle2 className="w-5 h-5 text-green-400" />
              </div>
              <div className="text-2xl font-bold text-white">{metricas.vigentes}</div>
              <div className="text-xs text-slate-500 mt-1">
                {metricas.programadas} programadas
              </div>
            </div>
          </Card>
          <Card>
            <div className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">Por vencer (7 días)</span>
                <CalendarClock className="w-5 h-5 text-yellow-400" />
              </div>
              <div className="text-2xl font-bold text-white">{metricas.por_vencer_7dias}</div>
              <div className="text-xs text-slate-500 mt-1">
                {metricas.vencidas} vencidas
              </div>
            </div>
          </Card>
          <Card>
            <div className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">Valor vigente</span>
                <TrendingUp className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-white">
                {metricas.valor_vigente.toLocaleString('es-AR', {
                  style: 'currency',
                  currency: 'ARS',
                  minimumFractionDigits: 0,
                })}
              </div>
              <div className="text-xs text-slate-500 mt-1">Suma de precios vigentes</div>
            </div>
          </Card>
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <Input
          type="text"
          placeholder="Buscar promociones..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="pl-11"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-800/50 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : promocionesFiltradas.length === 0 ? (
        <Card>
          <div className="text-center py-12">
            <ImageIcon className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">No se encontraron promociones</p>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {promocionesFiltradas.map((p) => (
            <Card key={p.id_promocion} className="relative overflow-hidden">
              <div className="relative aspect-video overflow-hidden">
                {p.imagen_url ? (
                  <Image
                    fill
                    unoptimized
                    src={p.imagen_url}
                    alt={p.titulo}
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    onError={handleImageError}
                  />
                ) : (
                  <div className="galileo-gradient flex h-full w-full flex-col justify-between p-4">
                    <Sparkles className="h-6 w-6 text-white/80" />
                    <p className="line-clamp-3 text-sm font-medium text-white">{p.titulo}</p>
                  </div>
                )}
                {promoHeader?.id_promocion === p.id_promocion && (
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-cyan-500 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white shadow">
                    <Sparkles className="h-3 w-3" />
                    En header
                  </span>
                )}
                {promoBody?.id_promocion === p.id_promocion && (
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-violet-500 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white shadow">
                    <Sparkles className="h-3 w-3" />
                    En body
                  </span>
                )}
                <div className="absolute top-2 right-2 flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="bg-slate-900/80 hover:bg-slate-900"
                    onClick={() => abrirModalEditar(p)}
                  >
                    <Edit className="w-4 h-4 text-white" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="bg-slate-900/80 hover:bg-red-900/50"
                    onClick={() => handleEliminar(p.id_promocion)}
                  >
                    <Trash2 className="w-4 h-4 text-red-400" />
                  </Button>
                </div>
                <div className="absolute bottom-2 left-2 right-2 flex justify-between">
                  <span className={`text-xs px-2 py-1 rounded ${
                    p.activa ? 'bg-green-500/20 text-green-400' : 'bg-slate-500/20 text-slate-400'
                  }`}>
                    {p.activa ? 'Activa' : 'Inactiva'}
                  </span>
                  <span className="text-xs px-2 py-1 bg-slate-900/80 text-white rounded">
                    Orden: {p.orden}
                  </span>
                </div>
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-white mb-1 line-clamp-1">{p.titulo}</h3>
                <p className="text-sm text-slate-400 line-clamp-2 mb-3">{p.descripcion}</p>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-cyan-400">
                    {Number(p.precio) > 0
                      ? p.precio.toLocaleString('es-AR', { style: 'currency', currency: p.moneda, minimumFractionDigits: 0 })
                      : 'Sin precio'}
                  </span>
                  <span className="text-xs text-slate-500">
                    {new Date(p.fecha_inicio).toLocaleDateString('es-AR')}
                    {p.fecha_fin && ` - ${new Date(p.fecha_fin).toLocaleDateString('es-AR')}`}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-900 rounded-2xl border border-slate-700">
            <div className="p-6 border-b border-slate-700 flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                {editando ? 'Editar Promoción' : 'Nueva Promoción'}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => { setModalAbierto(false); resetForm(); }}>
                <X className="w-5 h-5" />
              </Button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-300 mb-1">Título *</label>
                  <Input
                    value={formData.titulo}
                    onChange={(e) => setFormData(prev => ({ ...prev, titulo: e.target.value }))}
                    placeholder="Título de la promoción"
                    required
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-300 mb-1">Descripción *</label>
                  <Textarea
                    value={formData.descripcion}
                    onChange={(e) => setFormData(prev => ({ ...prev, descripcion: e.target.value }))}
                    placeholder="Descripción de la promoción"
                    rows={3}
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Precio * (0 = sin precio)</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.precio}
                    onChange={(e) => setFormData(prev => ({ ...prev, precio: parseFloat(e.target.value) || 0 }))}
                    placeholder="0.00"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Moneda</label>
                  <Select
                    value={formData.moneda}
                    onChange={(e) => setFormData(prev => ({ ...prev, moneda: e.target.value }))}
                    options={[
                      { value: 'ARS', label: 'ARS - Pesos Argentinos' },
                      { value: 'USD', label: 'USD - Dólares' },
                    ]}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-300 mb-1">Imagen (opcional)</label>
                  <div className="relative">
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="cursor-pointer"
                    />
                    {previewUrl && (
                      <div className="mt-2 relative w-32 h-20 rounded-lg overflow-hidden">
                        <Image unoptimized src={previewUrl} alt="Preview" width={128} height={80} className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    JPG, PNG o WebP (se comprime a 760px). Sin imagen, la promo se muestra como tarjeta de texto en el header.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Enlace (opcional)</label>
                  <Input
                    type="url"
                    value={formData.enlace}
                    onChange={(e) => setFormData(prev => ({ ...prev, enlace: e.target.value }))}
                    placeholder="https://ejemplo.com/promocion"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Orden</label>
                  <Input
                    type="number"
                    min="0"
                    value={formData.orden}
                    onChange={(e) => setFormData(prev => ({ ...prev, orden: parseInt(e.target.value) || 0 }))}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Fecha inicio *</label>
                  <Input
                    type="date"
                    value={formData.fecha_inicio}
                    onChange={(e) => setFormData(prev => ({ ...prev, fecha_inicio: e.target.value }))}
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">Fecha fin (opcional)</label>
                  <Input
                    type="date"
                    value={formData.fecha_fin}
                    onChange={(e) => setFormData(prev => ({ ...prev, fecha_fin: e.target.value }))}
                  />
                </div>

                <div className="md:col-span-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="activa"
                    checked={formData.activa}
                    onChange={(e) => setFormData(prev => ({ ...prev, activa: e.target.checked }))}
                    className="w-4 h-4 text-cyan-500 border-slate-600 rounded focus:ring-cyan-500"
                  />
                  <label htmlFor="activa" className="text-sm text-slate-300">Promoción activa</label>
                </div>
              </div>

              {errorForm && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {errorForm}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-700">
                <Button type="button" variant="outline" onClick={() => { setModalAbierto(false); resetForm(); }}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  <Save className="w-4 h-4 mr-2" />
                  {editando ? 'Actualizar' : 'Crear'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}