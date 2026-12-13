'use client';

import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import axios from 'axios';
import { z } from 'zod';
import Input from '@/components/ui/Input';
import TelefonoInput from '@/components/ui/TelefonoInput';
import Button from '@/components/ui/Button';
import api, { extractData, mensajeError } from '@/lib/api';
import { Mail, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';

const paso6Schema = z.object({
  email_secundario: z.string().email('Email inválido').optional().or(z.literal('')),
  telefono: z.string().min(8, 'Teléfono inválido').max(20),
});

type Paso6Form = z.infer<typeof paso6Schema>;

interface Paso6SegundoEmailTelefonoProps {
  onNext: (data: Paso6Form & { telefono_verificado: boolean }) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso6Form & { telefono_verificado?: boolean }>;
  disabled?: boolean;
}

export default function Paso6SegundoEmailTelefono({
  onNext,
  onBack,
  initialData,
  disabled,
}: Paso6SegundoEmailTelefonoProps) {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Paso6Form>({
    resolver: zodResolver(paso6Schema),
    defaultValues: {
      email_secundario: initialData?.email_secundario || '',
      telefono: initialData?.telefono || '',
    },
    mode: 'onBlur',
  });

  const telefono = useWatch({ control, name: 'telefono' });

  const [telefonoVerificado, setTelefonoVerificado] = useState(
    Boolean(initialData?.telefono_verificado),
  );
  const [telefonoVerificadoValor, setTelefonoVerificadoValor] = useState<
    string | null
  >(initialData?.telefono_verificado ? initialData?.telefono || null : null);
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [codigoSms, setCodigoSms] = useState('');
  const [codigoDesarrollo, setCodigoDesarrollo] = useState<string | null>(null);
  const [enviandoCodigo, setEnviandoCodigo] = useState(false);
  const [verificandoCodigo, setVerificandoCodigo] = useState(false);
  const [cooldownSms, setCooldownSms] = useState(0);
  const [errorTelefono, setErrorTelefono] = useState<string | null>(null);
  const [mensajeTelefono, setMensajeTelefono] = useState<string | null>(null);
  const [emailVerificado, setEmailVerificado] = useState(false);
  const [verificandoEmail, setVerificandoEmail] = useState(false);

  useEffect(() => {
    if (cooldownSms <= 0) return;
    const timer = window.setTimeout(
      () => setCooldownSms((valor) => Math.max(0, valor - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldownSms]);

  useEffect(() => {
    if (!telefonoVerificadoValor || !telefono) return;
    const actual = (telefono || '').replace(/\D/g, '');
    const verificado = telefonoVerificadoValor.replace(/\D/g, '');
    if (
      actual.length >= 8 &&
      verificado.length >= 8 &&
      actual.slice(-10) !== verificado.slice(-10)
    ) {
      setTelefonoVerificado(false);
      setTelefonoVerificadoValor(null);
      setCodigoEnviado(false);
      setCodigoSms('');
      setCodigoDesarrollo(null);
      setMensajeTelefono(null);
      setErrorTelefono(null);
    }
  }, [telefono, telefonoVerificadoValor]);

  const enviarCodigoSms = async () => {
    setErrorTelefono(null);
    setMensajeTelefono(null);
    setCodigoDesarrollo(null);
    const digitos = (telefono || '').replace(/\D/g, '');
    if (digitos.length < 8) {
      setErrorTelefono('Ingresá un teléfono válido antes de verificar.');
      return;
    }

    setEnviandoCodigo(true);
    try {
      const res = await api.post('/telefono-verificacion/enviar', {
        telefono,
      });
      const data = extractData<{ reintentar_en_segundos?: number; codigo_desarrollo?: string }>(res);
      setCodigoEnviado(true);
      setCodigoSms('');
      setCooldownSms(data?.reintentar_en_segundos ?? 45);
      if (data?.codigo_desarrollo) {
        setCodigoDesarrollo(data.codigo_desarrollo);
        setMensajeTelefono(
          `Modo desarrollo: el código de verificación es ${data.codigo_desarrollo}.`,
        );
      } else {
        setMensajeTelefono(
          'Te enviamos un código por SMS. Ingresalo para verificar tu teléfono.',
        );
      }
    } catch (err) {
      setErrorTelefono(
        mensajeError(err, 'No pudimos enviar el código. Intentá nuevamente.'),
      );
      // Si la falla es del servidor o de red, el SMS puede haber salido igual
      // (por ejemplo, timeout del backend después de que Twilio encoló el
      // envío). Habilitamos el ingreso del código para no bloquear al usuario.
      const errorIncierto =
        axios.isAxiosError(err) &&
        (!err.response || err.response.status >= 500);
      if (errorIncierto) {
        setCodigoEnviado(true);
        setCodigoSms('');
        setMensajeTelefono(
          'Si ya recibiste el código por SMS, ingresalo igualmente.',
        );
      }
    } finally {
      setEnviandoCodigo(false);
    }
  };

  const verificarCodigoSms = async () => {
    setErrorTelefono(null);
    if (!/^\d{6}$/.test(codigoSms)) {
      setErrorTelefono('Ingresá el código de 6 dígitos.');
      return;
    }

    setVerificandoCodigo(true);
    try {
      await api.post('/telefono-verificacion/verificar', {
        telefono,
        codigo: codigoSms,
      });
      setTelefonoVerificado(true);
      setTelefonoVerificadoValor(telefono);
      setCodigoEnviado(false);
      setCodigoSms('');
      setCodigoDesarrollo(null);
      setMensajeTelefono('Teléfono verificado correctamente.');
    } catch (err) {
      setErrorTelefono(
        mensajeError(err, 'El código no es correcto o expiró.'),
      );
    } finally {
      setVerificandoCodigo(false);
    }
  };

  const soloDigitos = (valor: string): string => (valor || '').replace(/\D/g, '');

  const handleSubmitForm = async (data: Paso6Form) => {
    setErrorTelefono(null);
    if (!telefonoVerificado) {
      setErrorTelefono(
        'Verificá tu teléfono por SMS antes de continuar.',
      );
      return;
    }

    setVerificandoEmail(true);
    try {
      await onNext({
        ...data,
        telefono_verificado: telefonoVerificado,
      });
      setEmailVerificado(true);
    } finally {
      setVerificandoEmail(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={disabled || isSubmitting || verificandoEmail || enviandoCodigo || verificandoCodigo}>
          ← Volver
        </Button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
        <div className="flex items-center gap-3 mb-4">
          <Mail className="w-5 h-5 text-cyan-400" />
          <h2 className="text-lg font-semibold text-white">Segundo email y teléfono</h2>
        </div>

        <p className="text-slate-400 text-sm mb-6">
          Agregá un correo secundario opcional y verificá tu teléfono por SMS.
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
              isLoading={verificandoEmail || isSubmitting}
              disabled={disabled || verificandoEmail || isSubmitting}
              className="w-full"
            >
              {verificandoEmail ? 'Verificando...' : emailVerificado ? 'Verificado ✓' : 'Guardar y continuar'}
            </Button>
          </div>
        </div>

        {emailVerificado && (
          <div className="mt-4 p-3 rounded-lg border border-green-500/30 bg-green-500/10 text-green-400">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 mt-0.5" />
              <div>
                <p className="font-medium">Datos guardados</p>
                <p className="text-sm text-green-300">
                  Tu correo secundario y teléfono quedaron registrados.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 border-t border-slate-700 pt-6">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base font-semibold text-white">Verificación telefónica por SMS</h3>
          </div>

          <TelefonoInput
            label="Teléfono *"
            placeholder="11 1234 5678"
            value={telefono || ''}
            onChange={(valor) => {
              setValue('telefono', valor, {
                shouldValidate: Boolean(errors.telefono),
              });
              setErrorTelefono(null);
              const digitosNuevo = soloDigitos(valor);
              const digitosPrevios = telefonoVerificadoValor
                ? soloDigitos(telefonoVerificadoValor)
                : '';
              if (
                telefonoVerificado &&
                digitosNuevo.length >= 8 &&
                digitosPrevios.length >= 8 &&
                digitosNuevo.slice(-10) !== digitosPrevios.slice(-10)
              ) {
                setTelefonoVerificado(false);
                setTelefonoVerificadoValor(null);
                setMensajeTelefono(null);
                setErrorTelefono(null);
                setCodigoEnviado(false);
                setCodigoSms('');
                setCodigoDesarrollo(null);
              } else if (!telefonoVerificado && codigoEnviado) {
                setCodigoEnviado(false);
                setCodigoSms('');
                setMensajeTelefono(null);
                setCodigoDesarrollo(null);
              }
            }}
            error={errors.telefono?.message}
            disabled={disabled || isSubmitting}
          />

          {telefonoVerificado ? (
            <div className="mt-2 flex items-center gap-2 pl-1 text-xs text-green-400">
              <ShieldCheck className="h-4 w-4" />
              <span>Teléfono verificado</span>
              <button
                type="button"
                className="underline hover:opacity-80"
                onClick={() => {
                  setTelefonoVerificado(false);
                  setTelefonoVerificadoValor(null);
                  setMensajeTelefono(null);
                  setErrorTelefono(null);
                  setCodigoEnviado(false);
                  setCodigoSms('');
                }}
              >
                Cambiar número
              </button>
            </div>
          ) : codigoEnviado ? (
            <div className="mt-3 space-y-2 pl-1">
              {mensajeTelefono && (
                <p className="text-xs text-cyan-300">{mensajeTelefono}</p>
              )}
              {codigoDesarrollo && (
                <p className="text-xs text-amber-300">
                  Código de desarrollo: <strong>{codigoDesarrollo}</strong>
                </p>
              )}
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Código SMS"
                    placeholder="123456"
                    inputMode="numeric"
                    value={codigoSms}
                    onChange={(event) =>
                      setCodigoSms(
                        event.target.value.replace(/\D/g, '').slice(0, 6),
                      )
                    }
                    disabled={
                      disabled || isSubmitting || verificandoCodigo
                    }
                    maxLength={6}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={verificarCodigoSms}
                  isLoading={verificandoCodigo}
                  disabled={
                    disabled ||
                    isSubmitting ||
                    verificandoCodigo ||
                    codigoSms.length !== 6
                  }
                >
                  Verificar
                </Button>
              </div>
              <button
                type="button"
                className="text-xs text-cyan-400 underline hover:text-cyan-300 disabled:opacity-50"
                onClick={enviarCodigoSms}
                disabled={
                  disabled ||
                  isSubmitting ||
                  enviandoCodigo ||
                  cooldownSms > 0
                }
              >
                {enviandoCodigo
                  ? 'Enviando...'
                  : cooldownSms > 0
                    ? `Reenviar código (${cooldownSms}s)`
                    : 'Reenviar código'}
              </button>
              {errorTelefono && (
                <p className="text-xs text-red-400">{errorTelefono}</p>
              )}
            </div>
          ) : (
            <div className="mt-2 space-y-1 pl-1">
              <button
                type="button"
                className="text-xs font-medium text-cyan-400 underline hover:text-cyan-300 disabled:opacity-50"
                onClick={enviarCodigoSms}
                disabled={disabled || isSubmitting || enviandoCodigo}
              >
                {enviandoCodigo
                  ? 'Enviando código...'
                  : 'Verificar teléfono por SMS'}
              </button>
              {mensajeTelefono && (
                <p className="text-xs text-cyan-300">{mensajeTelefono}</p>
              )}
              {errorTelefono && (
                <p className="text-xs text-red-400">{errorTelefono}</p>
              )}
            </div>
          )}
        </div>

        {errors.email_secundario && (
          <div className="mt-2 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
            <AlertCircle className="w-5 h-5 mt-0.5" />
            {errors.email_secundario.message}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onBack} disabled={disabled || isSubmitting || verificandoEmail || enviandoCodigo || verificandoCodigo}>
          Volver
        </Button>
        <Button
          type="submit"
          isLoading={verificandoEmail || isSubmitting}
          disabled={disabled || verificandoEmail || isSubmitting}
        >
          Continuar
        </Button>
      </div>
    </form>
  );
}
