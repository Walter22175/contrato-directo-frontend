'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Image from 'next/image';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import api, { extractData, mensajeError } from '@/lib/api';
import {
  FileText,
  Upload,
  Eye,
  CheckCircle,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

const paso5Schema = z.object({
  documentacion_fiscal_url: z
    .string()
    .min(1, 'La documentación fiscal es obligatoria')
    .url('URL inválida'),
  observaciones: z.string().max(500).optional(),
});

type Paso5FormValues = z.infer<typeof paso5Schema>;

export type Paso5Form = {
  documentacion_fiscal_url: string;
  documentacion_fiscal_pdf: 'url' | 'pdf';
  observaciones?: string;
};

interface Paso5DocumentacionFiscalProps {
  onNext: (data: Paso5Form) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso5Form>;
  disabled?: boolean;
}

export default function Paso5DocumentacionFiscal({
  onNext,
  onBack,
  initialData,
  disabled,
}: Paso5DocumentacionFiscalProps) {
  const [modo, setModo] = useState<'url' | 'pdf'>(
    initialData?.documentacion_fiscal_pdf === 'pdf' ? 'pdf' : 'url',
  );
  const [archivoNombre, setArchivoNombre] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [errorSubida, setErrorSubida] = useState<string | null>(null);
  const [previewFirmada, setPreviewFirmada] = useState<{
    url: string;
    firmada: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Paso5FormValues>({
    resolver: zodResolver(paso5Schema),
    defaultValues: {
      documentacion_fiscal_url: initialData?.documentacion_fiscal_url || '',
      observaciones: initialData?.observaciones || '',
    },
    mode: 'onBlur',
  });

  const url = useWatch({ control, name: 'documentacion_fiscal_url' });
  const observaciones = useWatch({ control, name: 'observaciones' });

  const esPdf = /\.pdf($|\?)/i.test(url || '');
  const esUrlS3 = /\.amazonaws\.com\//i.test(url || '');
  const previewHref = esUrlS3
    ? previewFirmada?.url === url
      ? previewFirmada.firmada
      : null
    : url || null;

  useEffect(() => {
    if (!url || !esUrlS3) return;

    let vigente = true;
    api
      .get('/registro-proveedor/documentacion-fiscal/preview', {
        params: { url },
      })
      .then((res) => {
        if (!vigente) return;
        const data = extractData<{ url?: string }>(res);
        if (data?.url) {
          setPreviewFirmada({ url, firmada: data.url });
        }
      })
      .catch(() => {
        if (vigente) setPreviewFirmada(null);
      });

    return () => {
      vigente = false;
    };
  }, [url, esUrlS3]);

  const cambiarModo = (nuevo: 'url' | 'pdf') => {
    if (nuevo === modo) return;
    setModo(nuevo);
    setArchivoNombre(null);
    setErrorSubida(null);
    setValue('documentacion_fiscal_url', '', { shouldValidate: false });
  };

  const handleArchivoChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const archivo = event.target.files?.[0];
    event.target.value = '';
    if (!archivo) return;

    const esPdfValido =
      archivo.type === 'application/pdf' ||
      archivo.name.toLowerCase().endsWith('.pdf');
    if (!esPdfValido) {
      setErrorSubida('El archivo debe ser un PDF');
      return;
    }
    if (archivo.size > MAX_PDF_BYTES) {
      setErrorSubida('El PDF no puede superar los 10 MB');
      return;
    }

    setSubiendo(true);
    setErrorSubida(null);
    try {
      const formData = new FormData();
      formData.append('archivo', archivo);
      const res = await api.post(
        '/registro-proveedor/documentacion-fiscal/archivo',
        formData,
      );
      const data = extractData<{ url?: string; nombre_archivo?: string }>(res);
      if (!data?.url) {
        throw new Error('El servidor no devolvió la URL del archivo');
      }
      setValue('documentacion_fiscal_url', data.url, { shouldValidate: true });
      setArchivoNombre(data.nombre_archivo || archivo.name);
    } catch (err) {
      setErrorSubida(mensajeError(err, 'No se pudo subir el PDF'));
    } finally {
      setSubiendo(false);
    }
  };

  const handleSubmitForm = async (data: Paso5FormValues) => {
    await onNext({
      documentacion_fiscal_url: data.documentacion_fiscal_url,
      documentacion_fiscal_pdf: modo,
      observaciones: data.observaciones || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={disabled || isSubmitting}>
          ← Volver
        </Button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
        <div className="flex items-center gap-2 text-slate-300 text-sm mb-2">
          <FileText className="w-4 h-4" />
          <span>Documentación fiscal requerida: constancia de inscripción de ARCA (ex AFIP) o constancia de ANSES.</span>
        </div>
        <p className="text-xs text-slate-500">
          Subí el PDF directamente (máximo 10 MB) o pegá el enlace público donde lo tengas alojado.
        </p>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={modo === 'url' ? 'primary' : 'outline'}
          onClick={() => cambiarModo('url')}
          disabled={disabled || isSubmitting || subiendo}
        >
          Pegar enlace
        </Button>
        <Button
          type="button"
          size="sm"
          variant={modo === 'pdf' ? 'primary' : 'outline'}
          onClick={() => cambiarModo('pdf')}
          disabled={disabled || isSubmitting || subiendo}
        >
          Subir PDF
        </Button>
      </div>

      {modo === 'url' ? (
        <>
          <div className="relative">
            <Input
              label="URL de documentación fiscal *"
              placeholder="https://drive.google.com/... o https://dropbox.com/..."
              error={errors.documentacion_fiscal_url?.message}
              {...register('documentacion_fiscal_url')}
              disabled={disabled || isSubmitting}
            />
            {url && !errors.documentacion_fiscal_url && (
              <div className="absolute right-4 top-10 text-green-400">
                <CheckCircle className="w-5 h-5" />
              </div>
            )}
          </div>

          {url && esPdf && (
            <div className="border border-slate-700 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between p-3 bg-slate-800 border-b border-slate-700">
                <span className="text-sm text-slate-300">Vista previa</span>
                <a
                  href={previewHref ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:text-cyan-300 text-sm flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Abrir PDF
                </a>
              </div>
              <div className="aspect-video bg-slate-900 flex items-center justify-center">
                <FileText className="w-16 h-16 text-red-500" />
              </div>
            </div>
          )}

          {url && !esPdf && /\.(jpg|jpeg|png|webp)($|\?)/i.test(url) && (
            <div className="border border-slate-700 rounded-lg overflow-hidden">
              <Image
                src={url}
                alt="Vista previa de la documentación"
                width={800}
                height={450}
                unoptimized
                className="max-w-full max-h-[400px] w-auto h-auto object-contain mx-auto"
              />
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleArchivoChange}
            disabled={disabled || isSubmitting || subiendo}
          />

          <div className="rounded-[28px] border border-dashed border-inkline-violet bg-deep-indigo/40 p-6 text-center space-y-3">
            {subiendo ? (
              <div className="flex flex-col items-center gap-2 text-slate-300">
                <Upload className="w-6 h-6 animate-spin" />
                <span className="text-sm">Subiendo PDF...</span>
              </div>
            ) : (
              <>
                <FileText className="w-8 h-8 text-cyan-400 mx-auto" />
                <p className="text-sm text-slate-300">
                  {archivoNombre || (url ? 'PDF cargado' : 'Adjuntá la constancia en PDF')}
                </p>
                <p className="text-xs text-slate-500">Formato PDF, hasta 10 MB</p>
              </>
            )}

            <div className="flex items-center justify-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled || isSubmitting || subiendo}
              >
                <Upload className="w-4 h-4 mr-2" />
                {url ? 'Reemplazar PDF' : 'Seleccionar PDF'}
              </Button>
              {url && !subiendo && (
                <a
                  href={previewHref ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:text-cyan-300 text-sm flex items-center gap-1"
                >
                  <ExternalLink className="w-4 h-4" />
                  Ver PDF
                </a>
              )}
            </div>
          </div>

          {errors.documentacion_fiscal_url && (
            <p className="text-sm text-red-400 pl-4">
              {errors.documentacion_fiscal_url.message}
            </p>
          )}
        </div>
      )}

      {errorSubida && (
        <div className="flex items-center gap-2 text-sm text-red-400">
          <AlertCircle className="w-4 h-4" />
          <span>{errorSubida}</span>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-slate-300 mb-1">
          Observaciones
        </label>
        <Textarea
          {...register('observaciones')}
          placeholder="Observaciones adicionales (opcional)..."
          maxLength={500}
          disabled={disabled || isSubmitting}
        />
        <p className="text-xs text-slate-500 text-right">
          {observaciones?.length || 0}/500
        </p>
        {errors.observaciones && (
          <p className="text-sm text-red-400">{errors.observaciones.message}</p>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onBack} disabled={disabled || isSubmitting}>
          Volver
        </Button>
        <Button
          type="submit"
          isLoading={isSubmitting || subiendo}
          disabled={disabled || subiendo || !url}
        >
          Continuar
        </Button>
      </div>
    </form>
  );
}
