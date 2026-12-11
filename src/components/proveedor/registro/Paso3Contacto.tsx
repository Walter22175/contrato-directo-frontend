'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { Mail, AlertCircle, CheckCircle2 } from 'lucide-react';

const paso3Schema = z.object({
  email_secundario: z.string().email('Email inválido').optional().or(z.literal('')),
});

type Paso3Form = z.infer<typeof paso3Schema>;

interface Paso3ContactoProps {
  onNext: (data: Paso3Form) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso3Form>;
  disabled?: boolean;
}

export default function Paso3Contacto({
  onNext,
  onBack,
  initialData,
  disabled,
}: Paso3ContactoProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Paso3Form>({
    resolver: zodResolver(paso3Schema),
    defaultValues: {
      email_secundario: initialData?.email_secundario || '',
    },
    mode: 'onBlur',
  });

  const [verificandoEmail, setVerificandoEmail] = useState(false);
  const [emailVerificado, setEmailVerificado] = useState(false);

  const handleSubmitForm = async (data: Paso3Form) => {
    setVerificandoEmail(true);
    try {
      await onNext(data);
      setEmailVerificado(true);
    } finally {
      setVerificandoEmail(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={disabled || isSubmitting || verificandoEmail}>
          ← Volver
        </Button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
        <div className="flex items-center gap-3 mb-4">
          <Mail className="w-5 h-5 text-cyan-400" />
          <h2 className="text-lg font-semibold text-white">Verificación de correo</h2>
        </div>

        <p className="text-slate-400 text-sm mb-6">
          Tu email principal ya está registrado. Podés agregar un correo
          secundario opcional para recibir notificaciones y verificaciones.
        </p>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Correo secundario (opcional)"
            placeholder="correo@ejemplo.com"
            type="email"
            error={errors.email_secundario?.message}
            {...register('email_secundario')}
            disabled={disabled || isSubmitting || verificandoEmail}
            maxLength={255}
          />
          <div className="flex items-end">
            <Button
              type="submit"
              isLoading={verificandoEmail}
              disabled={disabled || verificandoEmail}
              className="w-full"
            >
              {verificandoEmail ? 'Verificando...' : emailVerificado ? 'Verificado ✓' : 'Verificar correo'}
            </Button>
          </div>
        </div>

        {emailVerificado && (
          <div className="mt-4 p-3 rounded-lg border border-green-500/30 bg-green-500/10 text-green-400">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 mt-0.5" />
              <div>
                <p className="font-medium">Correo secundario verificado</p>
                <p className="text-sm text-green-300">
                  Recibirás notificaciones en esta dirección.
                </p>
              </div>
            </div>
          </div>
        )}

        {errors.email_secundario && (
          <div className="mt-2 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
            <AlertCircle className="w-5 h-5 mt-0.5" />
            {errors.email_secundario.message}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onBack} disabled={disabled || isSubmitting || verificandoEmail}>
          Volver
        </Button>
        <Button
          type="submit"
          isLoading={verificandoEmail}
          disabled={disabled || verificandoEmail}
        >
          Continuar sin correo secundario
        </Button>
      </div>
    </form>
  );
}
