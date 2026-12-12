'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import api, { extractData, mensajeError } from '@/lib/api';
import type { Categoria, Servicio } from '@/types';

const paso3Schema = z.object({
  id_categoria: z.string().min(1, 'Seleccioná una categoría'),
  id_servicio: z.string().optional(),
  descripcion: z.string().max(500).optional(),
});

type Paso3FormInput = z.infer<typeof paso3Schema>;

export type Paso3Form = {
  rubro_principal: string;
  id_categoria?: number;
  id_servicio?: number;
  todos_servicios?: boolean;
  descripcion?: string;
  redes_sociales?: Record<string, string>;
};

const REDES_OPTIONS = [
  { key: 'instagram', label: 'Instagram', placeholder: '@usuario' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'usuario' },
  { key: 'facebook', label: 'Facebook', placeholder: 'usuario' },
  { key: 'twitter', label: 'X/Twitter', placeholder: '@usuario' },
  { key: 'web', label: 'Web', placeholder: 'https://...' },
];

interface Paso3RubroDescripcionProps {
  onNext: (data: Paso3Form) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso3Form>;
  disabled?: boolean;
}

interface RespuestaLista<T> {
  data?: T[];
}

function extraerLista<T>(respuesta: { data: unknown }): T[] {
  const raw = extractData<RespuestaLista<T> | T[]>(respuesta);
  if (Array.isArray(raw)) return raw;
  return raw?.data ?? [];
}

export default function Paso3RubroDescripcion({
  onNext,
  onBack,
  initialData,
  disabled,
}: Paso3RubroDescripcionProps) {
  const [redes, setRedes] = useState<Record<string, string>>(
    initialData?.redes_sociales || {},
  );
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [cargandoCategorias, setCargandoCategorias] = useState(true);
  const [cargandoServicios, setCargandoServicios] = useState(false);
  const [errorCategorias, setErrorCategorias] = useState<string | null>(null);
  const [errorServicios, setErrorServicios] = useState<string | null>(null);
  const [reintentoCategorias, setReintentoCategorias] = useState(0);
  const [reintentoServicios, setReintentoServicios] = useState(0);
  const categoriaPrevia = useRef<string>(
    initialData?.id_categoria != null ? String(initialData.id_categoria) : '',
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Paso3FormInput>({
    resolver: zodResolver(paso3Schema),
    defaultValues: {
      id_categoria:
        initialData?.id_categoria != null ? String(initialData.id_categoria) : '',
      id_servicio: initialData?.todos_servicios
        ? 'todas'
        : initialData?.id_servicio != null
          ? String(initialData.id_servicio)
          : '',
      descripcion: initialData?.descripcion || '',
    },
    mode: 'onBlur',
  });

  const idCategoria = useWatch({ control, name: 'id_categoria' });
  const descripcion = useWatch({ control, name: 'descripcion' });

  const cargarCategorias = useCallback(async () => {
    setCargandoCategorias(true);
    setErrorCategorias(null);
    try {
      const res = await api.get('/catalogo/categorias', {
        params: { activa: true },
      });
      setCategorias(extraerLista<Categoria>(res));
    } catch (err) {
      setCategorias([]);
      setErrorCategorias(
        mensajeError(err, 'No se pudieron cargar las categorías'),
      );
    } finally {
      setCargandoCategorias(false);
    }
  }, []);

  useEffect(() => {
    cargarCategorias();
  }, [cargarCategorias, reintentoCategorias]);

  useEffect(() => {
    let activo = true;

    if (categoriaPrevia.current !== idCategoria) {
      categoriaPrevia.current = idCategoria;
      setValue('id_servicio', '');
    }

    if (!idCategoria) {
      setServicios([]);
      setErrorServicios(null);
      return;
    }

    setCargandoServicios(true);
    setErrorServicios(null);

    api
      .get('/servicios', {
        params: { activo: true, id_categoria: Number(idCategoria) },
      })
      .then((res) => {
        if (!activo) return;
        setServicios(extraerLista<Servicio>(res));
      })
      .catch((err) => {
        if (!activo) return;
        setServicios([]);
        setErrorServicios(
          mensajeError(err, 'No se pudieron cargar los servicios'),
        );
      })
      .finally(() => {
        if (activo) setCargandoServicios(false);
      });

    return () => {
      activo = false;
    };
  }, [idCategoria, reintentoServicios, setValue]);

  const handleRedesChange = (key: string, value: string) => {
    setRedes((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmitForm = async (data: Paso3FormInput) => {
    const categoria = categorias.find(
      (c) => String(c.id_categoria) === data.id_categoria,
    );

    if (!categoria) {
      setError('id_categoria', {
        type: 'manual',
        message: 'Seleccioná una categoría válida',
      });
      return;
    }

    if (servicios.length > 0 && !data.id_servicio) {
      setError('id_servicio', {
        type: 'manual',
        message: 'Seleccioná un servicio o "Todas"',
      });
      return;
    }

    const todas = data.id_servicio === 'todas';
    const servicio = todas
      ? undefined
      : servicios.find((s) => String(s.id_servicio) === data.id_servicio);

    if (!todas && servicios.length > 0 && !servicio) {
      setError('id_servicio', {
        type: 'manual',
        message: 'Seleccioná un servicio válido',
      });
      return;
    }

    await onNext({
      rubro_principal: categoria.nombre,
      id_categoria: categoria.id_categoria,
      id_servicio: servicio?.id_servicio,
      todos_servicios: todas || undefined,
      descripcion: data.descripcion,
      redes_sociales: redes,
    });
  };

  const opcionesCategorias = categorias.map((c) => ({
    value: String(c.id_categoria),
    label: c.nombre,
  }));

  const opcionesServicios =
    servicios.length > 0
      ? [
          { value: 'todas', label: 'Todas (todos los servicios de la categoría)' },
          ...servicios.map((s) => ({
            value: String(s.id_servicio),
            label: s.nombre,
          })),
        ]
      : [];

  const placeholderCategoria = cargandoCategorias
    ? 'Cargando categorías...'
    : errorCategorias
      ? 'No se pudieron cargar las categorías'
      : categorias.length === 0
        ? 'No hay categorías disponibles'
        : 'Seleccioná la categoría';

  const placeholderServicio = !idCategoria
    ? 'Seleccioná primero la categoría'
    : cargandoServicios
      ? 'Cargando servicios...'
      : servicios.length === 0
        ? 'Esta categoría todavía no tiene servicios'
        : 'Seleccioná el servicio';

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={disabled || isSubmitting}>
          ← Volver
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Categoría *"
          options={opcionesCategorias}
          placeholder={placeholderCategoria}
          error={errors.id_categoria?.message}
          {...register('id_categoria')}
          disabled={
            disabled ||
            isSubmitting ||
            cargandoCategorias ||
            categorias.length === 0
          }
        />
        <Select
          label="Servicio *"
          options={opcionesServicios}
          placeholder={placeholderServicio}
          error={errors.id_servicio?.message}
          {...register('id_servicio')}
          disabled={
            disabled ||
            isSubmitting ||
            !idCategoria ||
            cargandoServicios ||
            servicios.length === 0
          }
        />
      </div>

      {errorCategorias && (
        <div className="flex items-center gap-3 text-sm text-red-400">
          <span>{errorCategorias}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setReintentoCategorias((valor) => valor + 1)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {errorServicios && (
        <div className="flex items-center gap-3 text-sm text-red-400">
          <span>{errorServicios}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setReintentoServicios((valor) => valor + 1)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {!cargandoServicios &&
        !errorServicios &&
        idCategoria &&
        servicios.length === 0 && (
          <p className="text-sm text-amber-400">
            Todavía no hay servicios cargados para esta categoría. Podés continuar
            igual y completarlos más adelante.
          </p>
        )}

      <div>
        <label className="block text-sm font-medium text-slate-300 mb-1">
          Descripción del perfil
        </label>
        <Textarea
          {...register('descripcion')}
          placeholder="Describí tu experiencia, especialidades, zona de cobertura, años en el rubro..."
          maxLength={500}
          disabled={disabled || isSubmitting}
        />
        <p className="text-xs text-slate-500 mt-1 text-right">
          {descripcion?.length || 0}/500
        </p>
        {errors.descripcion && (
          <p className="mt-1 text-sm text-red-400">{errors.descripcion.message}</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-300 mb-3">
          Redes sociales / Contacto
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {REDES_OPTIONS.map((red) => (
            <div key={red.key} className="relative">
              <Input
                label={red.label}
                placeholder={red.placeholder}
                value={redes[red.key] || ''}
                onChange={(e) => handleRedesChange(red.key, e.target.value)}
                disabled={disabled || isSubmitting}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onBack} disabled={disabled || isSubmitting}>
          Volver
        </Button>
        <Button type="submit" isLoading={isSubmitting} disabled={disabled}>
          Continuar
        </Button>
      </div>
    </form>
  );
}
