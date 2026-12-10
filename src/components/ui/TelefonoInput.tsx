'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PaisTelefono {
  iso: string;
  codigo: string;
  nombre: string;
}

const PAISES: PaisTelefono[] = (
  [
    ['AR', '54', 'Argentina'],
    ['UY', '598', 'Uruguay'],
    ['PY', '595', 'Paraguay'],
    ['BO', '591', 'Bolivia'],
    ['BR', '55', 'Brasil'],
    ['CL', '56', 'Chile'],
    ['PE', '51', 'Perú'],
    ['CO', '57', 'Colombia'],
    ['EC', '593', 'Ecuador'],
    ['VE', '58', 'Venezuela'],
    ['MX', '52', 'México'],
    ['US', '1', 'Estados Unidos'],
    ['CA', '1', 'Canadá'],
    ['GT', '502', 'Guatemala'],
    ['BZ', '501', 'Belice'],
    ['HN', '504', 'Honduras'],
    ['SV', '503', 'El Salvador'],
    ['NI', '505', 'Nicaragua'],
    ['CR', '506', 'Costa Rica'],
    ['PA', '507', 'Panamá'],
    ['DO', '1', 'República Dominicana'],
    ['CU', '53', 'Cuba'],
    ['PR', '1', 'Puerto Rico'],
    ['HT', '509', 'Haití'],
    ['ES', '34', 'España'],
    ['IT', '39', 'Italia'],
    ['PT', '351', 'Portugal'],
    ['FR', '33', 'Francia'],
    ['DE', '49', 'Alemania'],
    ['GB', '44', 'Reino Unido'],
    ['IE', '353', 'Irlanda'],
    ['NL', '31', 'Países Bajos'],
    ['BE', '32', 'Bélgica'],
    ['CH', '41', 'Suiza'],
    ['AT', '43', 'Austria'],
    ['SE', '46', 'Suecia'],
    ['NO', '47', 'Noruega'],
    ['DK', '45', 'Dinamarca'],
    ['FI', '358', 'Finlandia'],
    ['PL', '48', 'Polonia'],
    ['RU', '7', 'Rusia'],
    ['UA', '380', 'Ucrania'],
    ['TR', '90', 'Turquía'],
    ['IL', '972', 'Israel'],
    ['IN', '91', 'India'],
    ['CN', '86', 'China'],
    ['JP', '81', 'Japón'],
    ['KR', '82', 'Corea del Sur'],
    ['AU', '61', 'Australia'],
    ['NZ', '64', 'Nueva Zelanda'],
    ['ZA', '27', 'Sudáfrica'],
    ['EG', '20', 'Egipto'],
    ['MA', '212', 'Marruecos'],
  ] as const
).map(([iso, codigo, nombre]) => ({ iso, codigo, nombre }));

const PAIS_DEFAULT = PAISES[0];
const MAX_DIGITOS_LOCALES = 14;

function detectarPais(valor: string): PaisTelefono | null {
  const limpio = (valor || '').trim();
  if (!limpio.startsWith('+')) return null;

  const candidatos = [...PAISES].sort(
    (a, b) => b.codigo.length - a.codigo.length,
  );
  return (
    candidatos.find((pais) => limpio.startsWith(`+${pais.codigo}`)) ?? null
  );
}

function extraerNumeroLocal(valor: string, codigo: string): string {
  const prefijo = `+${codigo}`;
  if ((valor || '').startsWith(prefijo)) {
    return valor.slice(prefijo.length).replace(/^\s+/, '');
  }
  return (valor || '').replace(/\D/g, '');
}

function filtrarNumeroLocal(texto: string): string {
  let digitos = 0;
  let resultado = '';
  for (const caracter of texto) {
    if (/\d/.test(caracter)) {
      if (digitos >= MAX_DIGITOS_LOCALES) continue;
      digitos += 1;
      resultado += caracter;
    } else if (/[\s()-]/.test(caracter)) {
      resultado += caracter;
    }
  }
  return resultado.trimStart().slice(0, MAX_DIGITOS_LOCALES + 6);
}

function longitudMaximaLocal(codigo: string): number {
  return 20 - (codigo.length + 2);
}

function Bandera({ iso, className }: { iso: string; className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex h-4 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[2px] bg-slate-700',
        className,
      )}
    >
      <span className="text-[9px] font-semibold uppercase tracking-tight text-slate-200">
        {iso}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://flagcdn.com/w40/${iso.toLowerCase()}.png`}
        alt=""
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover"
        onError={(event) => {
          event.currentTarget.remove();
        }}
      />
    </span>
  );
}

interface TelefonoInputProps {
  label?: string;
  error?: string;
  value?: string;
  onChange: (valor: string) => void;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
}

export default function TelefonoInput({
  label,
  error,
  value = '',
  onChange,
  disabled,
  id,
  placeholder = '11 1234 5678',
}: TelefonoInputProps) {
  const [pais, setPais] = useState<PaisTelefono>(
    () => detectarPais(value) ?? PAIS_DEFAULT,
  );
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const detectado = detectarPais(value);
    if (detectado && detectado.codigo !== pais.codigo) {
      setPais(detectado);
    }
  }, [value, pais.codigo]);

  useEffect(() => {
    if (!abierto) return;

    const handleClickFuera = (event: MouseEvent) => {
      if (!contenedorRef.current?.contains(event.target as Node)) {
        setAbierto(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAbierto(false);
    };

    document.addEventListener('mousedown', handleClickFuera);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickFuera);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [abierto]);

  const numeroLocal = useMemo(
    () => extraerNumeroLocal(value, pais.codigo),
    [value, pais.codigo],
  );

  const seleccionarPais = (nuevo: PaisTelefono) => {
    setPais(nuevo);
    setAbierto(false);
    const digitos = numeroLocal
      .replace(/\D/g, '')
      .slice(0, MAX_DIGITOS_LOCALES);
    onChange(`+${nuevo.codigo} ${digitos}`.trim());
  };

  const handleNumeroChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const local = filtrarNumeroLocal(event.target.value).slice(
      0,
      longitudMaximaLocal(pais.codigo),
    );
    onChange(`+${pais.codigo} ${local}`.trim());
  };

  const inputClasses =
    'rounded-[35px] border border-inkline-violet bg-deep-indigo/80 py-3 text-base font-light text-pure-white placeholder:text-mist-lilac transition-colors focus:border-pulse-cobalt focus:outline-none focus:ring-2 focus:ring-pulse-cobalt/40';

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-[10px] font-normal uppercase tracking-[0.22em] text-quartz-lavender"
        >
          {label}
        </label>
      )}
      <div className="flex gap-2">
        <div ref={contenedorRef} className="relative shrink-0">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={abierto}
            aria-label={`País y código de área: ${pais.nombre} +${pais.codigo}`}
            title={pais.nombre}
            onClick={() => setAbierto((valorAbierto) => !valorAbierto)}
            disabled={disabled}
            className={cn(
              inputClasses,
              'flex w-[8.5rem] items-center justify-between gap-2 px-4 text-left',
              error && 'border-red-500 focus:border-red-500 focus:ring-red-500/30',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <span className="flex items-center gap-2">
              <Bandera iso={pais.iso} />
              <span className="text-sm">+{pais.codigo}</span>
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-slate-400 transition-transform',
                abierto && 'rotate-180',
              )}
            />
          </button>

          {abierto && (
            <div
              role="listbox"
              aria-label="Seleccionar país"
              className="absolute left-0 top-full z-50 mt-2 max-h-64 w-64 overflow-y-auto rounded-2xl border border-inkline-violet bg-deep-indigo p-1 shadow-xl"
            >
              {PAISES.map((opcion) => (
                <button
                  key={opcion.iso}
                  type="button"
                  role="option"
                  aria-selected={opcion.iso === pais.iso}
                  onClick={() => seleccionarPais(opcion)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors',
                    opcion.iso === pais.iso
                      ? 'bg-pulse-cobalt/20 text-pure-white'
                      : 'text-mist-lilac hover:bg-inkline-violet/40',
                  )}
                >
                  <Bandera iso={opcion.iso} />
                  <span className="w-10 shrink-0 text-pure-white">
                    +{opcion.codigo}
                  </span>
                  <span className="truncate">{opcion.nombre}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <input
          id={id}
          type="tel"
          inputMode="tel"
          value={numeroLocal}
          onChange={handleNumeroChange}
          placeholder={placeholder}
          disabled={disabled}
          className={cn(
            inputClasses,
            'min-w-0 flex-1 px-5',
            error && 'border-red-500 focus:border-red-500 focus:ring-red-500/30',
            disabled && 'cursor-not-allowed opacity-60',
          )}
        />
      </div>
      {error && <p className="mt-2 pl-4 text-sm text-red-400">{error}</p>}
    </div>
  );
}
