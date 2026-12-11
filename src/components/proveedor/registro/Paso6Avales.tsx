'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { UserPlus, Trash2 } from 'lucide-react';

const avalSchema = z.object({
  nombre: z.string().min(1, 'Nombre obligatorio').max(100),
  contacto: z.string().min(1, 'Contacto obligatorio').max(100),
  observaciones: z.string().max(200).optional(),
});

const paso6Schema = z.object({
  avales: z.array(avalSchema).min(1, 'Debe agregar al menos un aval'),
});

type Paso6Form = z.infer<typeof paso6Schema>;
type AvalForm = z.infer<typeof avalSchema>;

interface Paso6AvalesProps {
  onNext: (data: Paso6Form) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso6Form>;
  disabled?: boolean;
}

export default function Paso6Avales({
  onNext,
  onBack,
  initialData,
  disabled,
}: Paso6AvalesProps) {
  const [avales, setAvales] = useState<AvalForm[]>(
    initialData?.avales || [{ nombre: '', contacto: '', observaciones: '' }]
  );

  const {
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Paso6Form>({
    resolver: zodResolver(paso6Schema),
    defaultValues: {
      avales,
    },
    mode: 'onBlur',
  });

  const handleSubmitForm = async (data: Paso6Form) => {
    await onNext(data);
  };

  const updateAval = (index: number, field: keyof AvalForm, value: string) => {
    const newAvales = [...avales];
    newAvales[index] = { ...newAvales[index], [field]: value };
    setAvales(newAvales);
    setValue('avales', newAvales, { shouldValidate: true });
  };

  const addAval = () => {
    const newAvales = [...avales, { nombre: '', contacto: '', observaciones: '' }];
    setAvales(newAvales);
    setValue('avales', newAvales, { shouldValidate: true });
  };

  const removeAval = (index: number) => {
    if (avales.length > 1) {
      const newAvales = avales.filter((_, i) => i !== index);
      setAvales(newAvales);
      setValue('avales', newAvales, { shouldValidate: true });
    }
  };

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" type="button" onClick={onBack} disabled={disabled || isSubmitting}>
          ← Volver
        </Button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 mb-4">
        <div className="flex items-center gap-2 text-slate-300 text-sm mb-2">
          <UserPlus className="w-4 h-4" />
          <span>Agregá al menos un aval profesional (cliente anterior, proveedor, colega)</span>
        </div>
        <p className="text-xs text-slate-500">El aval será contactado para validar tu experiencia y confiabilidad.</p>
      </div>

      <div className="space-y-4">
        {avales.map((_, index) => (
          <div key={index} className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-medium text-white">Aval #{index + 1}</h4>
              {avales.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeAval(index)}
                  disabled={disabled || isSubmitting}
                  className="text-red-400 hover:text-red-300"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Nombre *"
                placeholder="Juan Pérez"
                error={errors.avales?.[index]?.nombre?.message}
                value={avales[index]?.nombre || ''}
                onChange={(e) => updateAval(index, 'nombre', e.target.value)}
                disabled={disabled || isSubmitting}
              />
              <Input
                label="Contacto (email o teléfono) *"
                placeholder="juan@email.com o +54 11 1234-5678"
                error={errors.avales?.[index]?.contacto?.message}
                value={avales[index]?.contacto || ''}
                onChange={(e) => updateAval(index, 'contacto', e.target.value)}
                disabled={disabled || isSubmitting}
              />
            </div>

            <Input
              label="Observaciones"
              placeholder="Relación profesional, años de conocimiento, etc."
              value={avales[index]?.observaciones || ''}
              onChange={(e) => updateAval(index, 'observaciones', e.target.value)}
              disabled={disabled || isSubmitting}
              maxLength={200}
            />
            <p className="text-xs text-slate-500 text-right">
              {avales[index]?.observaciones?.length || 0}/200
            </p>
          </div>
        ))}

        {errors.avales && (
          <p className="text-sm text-red-400">{errors.avales.message}</p>
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={addAval}
        disabled={disabled || isSubmitting}
        className="w-full"
      >
        <UserPlus className="w-4 h-4 mr-2" />
        Agregar otro aval
      </Button>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onBack} disabled={disabled || isSubmitting}>
          Volver
        </Button>
        <Button
          type="submit"
          isLoading={isSubmitting}
          disabled={disabled}
        >
          Continuar
        </Button>
      </div>
    </form>
  );
}
