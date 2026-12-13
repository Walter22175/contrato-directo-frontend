'use client';

import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import { ClipboardList } from 'lucide-react';

export const COMO_CONOCIO_OPCIONES = [
  { value: 'amigo', label: 'Un amigo' },
  { value: 'familiar', label: 'Un familiar' },
  { value: 'cliente', label: 'Un cliente tuyo' },
  { value: 'usuario', label: 'Un usuario de Contrato Directo' },
  { value: 'tv', label: 'Por TV' },
  { value: 'radio', label: 'Por radio' },
  { value: 'red_social', label: 'Por Red Social' },
  { value: 'otro', label: 'Otro' },
] as const;

export const MOTIVACION_OPCIONES = [
  { value: 'nuevos_clientes', label: 'Alcanzar nuevos clientes' },
  { value: 'expandir_marca', label: 'Expandir mi marca' },
  { value: 'recomendacion_proveedor', label: 'Me recomendó un amigo proveedor' },
  { value: 'otro', label: 'Otro' },
] as const;

const paso7Schema = z
  .object({
    como_conocio: z
      .array(z.string())
      .min(1, 'Seleccioná al menos una opción'),
    red_social_cual: z.string().trim().max(100).optional(),
    como_conocio_otro: z.string().trim().max(200).optional(),
    motivacion: z
      .array(z.string())
      .min(1, 'Seleccioná al menos una opción'),
    motivacion_otro: z.string().trim().max(300).optional(),
    comentarios: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.como_conocio.includes('red_social') && !data.red_social_cual) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['red_social_cual'],
        message: 'Indicá cuál red social',
      });
    }
    if (data.como_conocio.includes('otro') && !data.como_conocio_otro) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['como_conocio_otro'],
        message: 'Contanos cómo nos conociste',
      });
    }
    if (data.motivacion.includes('otro') && !data.motivacion_otro) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['motivacion_otro'],
        message: 'Contanos brevemente el motivo',
      });
    }
  });

export type Paso7EncuestaForm = z.infer<typeof paso7Schema>;

interface Paso7EncuestaProps {
  onNext: (data: Paso7EncuestaForm) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso7EncuestaForm>;
  disabled?: boolean;
}

export default function Paso7Encuesta({
  onNext,
  onBack,
  initialData,
  disabled,
}: Paso7EncuestaProps) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Paso7EncuestaForm>({
    resolver: zodResolver(paso7Schema),
    defaultValues: {
      como_conocio: initialData?.como_conocio || [],
      red_social_cual: initialData?.red_social_cual || '',
      como_conocio_otro: initialData?.como_conocio_otro || '',
      motivacion: initialData?.motivacion || [],
      motivacion_otro: initialData?.motivacion_otro || '',
      comentarios: initialData?.comentarios || '',
    },
    mode: 'onBlur',
  });

  const comoConocio = useWatch({ control, name: 'como_conocio' }) || [];
  const motivacion = useWatch({ control, name: 'motivacion' }) || [];
  const conocioPorRedSocial = comoConocio.includes('red_social');
  const conocioPorOtro = comoConocio.includes('otro');
  const motivoOtro = motivacion.includes('otro');

  const checkboxClass =
    'mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500';

  const handleSubmitForm = async (data: Paso7EncuestaForm) => {
    await onNext({
      ...data,
      red_social_cual: data.como_conocio.includes('red_social')
        ? data.red_social_cual
        : undefined,
      como_conocio_otro: data.como_conocio.includes('otro')
        ? data.como_conocio_otro
        : undefined,
      motivacion_otro: data.motivacion.includes('otro')
        ? data.motivacion_otro
        : undefined,
    });
  };

  return (
    <form
      onSubmit={handleSubmit(handleSubmitForm)}
      className="space-y-5"
      autoComplete="off"
    >
      <div className="flex items-center justify-between mb-4">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={onBack}
          disabled={disabled || isSubmitting}
        >
          ← Volver
        </Button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-300 text-sm mb-2">
          <ClipboardList className="w-4 h-4" />
          <span>Encuesta obligatoria</span>
        </div>
        <p className="text-xs text-slate-500">
          Queremos conocer cómo llegaste a Contrato Directo y qué te motivó a
          sumarte como proveedor. Podés marcar más de una opción.
        </p>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
        <h3 className="font-medium text-white mb-1">
          ¿Cómo conociste Contrato Directo? *
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Podés marcar más de una opción.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {COMO_CONOCIO_OPCIONES.map((opcion) => (
            <label
              key={opcion.value}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm text-slate-300 transition-colors hover:border-slate-500"
            >
              <input
                type="checkbox"
                value={opcion.value}
                className={checkboxClass}
                disabled={disabled || isSubmitting}
                {...register('como_conocio')}
              />
              <span>{opcion.label}</span>
            </label>
          ))}
        </div>
        {errors.como_conocio && (
          <p className="mt-2 text-sm text-red-400">
            {errors.como_conocio.message}
          </p>
        )}

        {conocioPorRedSocial && (
          <div className="mt-3">
            <Input
              label="¿Cuál red social? *"
              placeholder="Instagram, Facebook, TikTok, LinkedIn..."
              error={errors.red_social_cual?.message}
              disabled={disabled || isSubmitting}
              {...register('red_social_cual')}
            />
          </div>
        )}

        {conocioPorOtro && (
          <div className="mt-3">
            <Input
              label="¿Cómo? *"
              placeholder="Contanos cómo nos conociste"
              error={errors.como_conocio_otro?.message}
              disabled={disabled || isSubmitting}
              maxLength={200}
              {...register('como_conocio_otro')}
            />
          </div>
        )}
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
        <h3 className="font-medium text-white mb-1">
          ¿Qué te motivó a ser Proveedor? *
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Podés marcar más de una opción.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {MOTIVACION_OPCIONES.map((opcion) => (
            <label
              key={opcion.value}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm text-slate-300 transition-colors hover:border-slate-500"
            >
              <input
                type="checkbox"
                value={opcion.value}
                className={checkboxClass}
                disabled={disabled || isSubmitting}
                {...register('motivacion')}
              />
              <span>{opcion.label}</span>
            </label>
          ))}
        </div>
        {errors.motivacion && (
          <p className="mt-2 text-sm text-red-400">
            {errors.motivacion.message}
          </p>
        )}

        {motivoOtro && (
          <div className="mt-3">
            <Input
              label="Breve reseña del motivo *"
              placeholder="Contanos brevemente qué te motivó"
              error={errors.motivacion_otro?.message}
              disabled={disabled || isSubmitting}
              maxLength={300}
              {...register('motivacion_otro')}
            />
          </div>
        )}
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
        <h3 className="font-medium text-white mb-1">
          ¿Algo más que quieras contarnos?
        </h3>
        <p className="text-xs text-slate-500 mb-4">Opcional.</p>
        <Textarea
          id="comentarios"
          label="Comentarios"
          placeholder="Contanos cualquier detalle que consideres pertinente"
          rows={4}
          maxLength={500}
          error={errors.comentarios?.message}
          disabled={disabled || isSubmitting}
          {...register('comentarios')}
        />
        <p className="mt-1 text-right text-xs text-slate-500">
          (máximo 500 caracteres)
        </p>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onBack}
          disabled={disabled || isSubmitting}
        >
          Volver
        </Button>
        <Button type="submit" isLoading={isSubmitting} disabled={disabled}>
          Continuar
        </Button>
      </div>
    </form>
  );
}
