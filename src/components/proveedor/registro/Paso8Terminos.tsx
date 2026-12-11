'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Button from '@/components/ui/Button';
import { FileText, ShieldCheck } from 'lucide-react';

const paso8Schema = z.object({
  acepta_terminos: z.boolean().refine(v => v === true, {
    message: 'Debés aceptar los Términos y Condiciones para continuar',
  }),
  autoriza_verificacion_fiscal: z.boolean().refine(v => v === true, {
    message: 'Debés autorizar la verificación fiscal con AFIP',
  }),
  declara_informacion_veraz: z.boolean().refine(v => v === true, {
    message: 'Debés declarar que la información es veraz y completa',
  }),
});

type Paso8Form = z.infer<typeof paso8Schema>;

interface Paso8TerminosProps {
  onComplete: (data: Paso8Form) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso8Form>;
  disabled?: boolean;
}

export default function Paso8Terminos({
  onComplete,
  onBack,
  initialData,
  disabled,
}: Paso8TerminosProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Paso8Form>({
    resolver: zodResolver(paso8Schema),
    defaultValues: {
      acepta_terminos: initialData?.acepta_terminos || false,
      autoriza_verificacion_fiscal: initialData?.autoriza_verificacion_fiscal || false,
      declara_informacion_veraz: initialData?.declara_informacion_veraz || false,
    },
    mode: 'onBlur',
  });

  const handleSubmitForm = async (data: Paso8Form) => {
    setIsSubmitting(true);
    try {
      await onComplete(data);
    } finally {
      setIsSubmitting(false);
    }
  };

  const checkboxProps = {
    className: 'mt-1 w-4 h-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500',
    disabled,
  };

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={disabled || isSubmitting}>
          ← Volver
        </Button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
        <div className="flex items-center gap-3 mb-6">
          <FileText className="w-6 h-6 text-cyan-400" />
          <div>
            <h2 className="text-lg font-semibold text-white">Términos y Condiciones</h2>
            <p className="text-slate-400 text-sm">
              Revisá y aceptá los términos para completar tu registro como proveedor.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              {...register('acepta_terminos')}
              {...checkboxProps}
            />
            <div className="text-sm text-slate-300 leading-relaxed">
              <label className="flex items-start gap-2 cursor-pointer">
                <span>
                  Acepto los
                  <a href="/terminos" target="_blank" rel="noopener" className="text-cyan-400 hover:underline">
                    Términos y Condiciones
                  </a>
                  y la{' '}
                  <a href="/privacidad" target="_blank" rel="noopener" className="text-cyan-400 hover:underline">
                    Política de Privacidad
                  </a>
                  de Contrato Directo.
                </span>
              </label>
            </div>
          </div>
          {errors.acepta_terminos && (
            <p className="text-sm text-red-400 ml-6">{errors.acepta_terminos.message}</p>
          )}

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              {...register('autoriza_verificacion_fiscal')}
              {...checkboxProps}
            />
            <div className="text-sm text-slate-300 leading-relaxed">
              <label className="flex items-start gap-2 cursor-pointer">
                <span>
                  Autorizo la verificación de mis datos fiscales con AFIP y la consulta de mi CUIT en el padrón público.
                </span>
              </label>
            </div>
          </div>
          {errors.autoriza_verificacion_fiscal && (
            <p className="text-sm text-red-400 ml-6">{errors.autoriza_verificacion_fiscal.message}</p>
          )}

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              {...register('declara_informacion_veraz')}
              {...checkboxProps}
            />
            <div className="text-sm text-slate-300 leading-relaxed">
              <label className="flex items-start gap-2 cursor-pointer">
                <span>
                  Declaro que la información proporcionada es veraz y completa. Entiendo que datos falsos pueden derivar en la cancelación de mi cuenta.
                </span>
              </label>
            </div>
          </div>
          {errors.declara_informacion_veraz && (
            <p className="text-sm text-red-400 ml-6">{errors.declara_informacion_veraz.message}</p>
          )}
        </div>

        <div className="mt-6 p-4 rounded-lg border border-slate-700 bg-slate-900/50">
          <ShieldCheck className="w-5 h-5 text-cyan-400 mr-2" />
          <span className="text-sm text-slate-300">
            Al continuar, tu solicución será revisada por nuestro equipo en un plazo máximo de 72 horas hábiles.
          </span>
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onBack} disabled={disabled || isSubmitting}>
          Volver
        </Button>
        <Button
          type="submit"
          isLoading={isSubmitting}
          disabled={disabled || isSubmitting}
        >
          Completar Registro
        </Button>
      </div>
    </form>
  );
}
