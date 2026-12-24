import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const UNIDADES_MEDIDA = [
  { valor: 'hora', etiqueta: 'Por Hora' },
  { valor: 'm2', etiqueta: 'Por m2' },
  { valor: 'm3', etiqueta: 'Por m3' },
  { valor: 'boca', etiqueta: 'Por Boca' },
  { valor: 'sitio', etiqueta: 'Acordado en Sitio' },
  { valor: 'dia', etiqueta: 'Por Día' },
  { valor: 'semana', etiqueta: 'Por Semana' },
  { valor: 'mes', etiqueta: 'Por Mes' },
] as const;

export function etiquetaUnidadMedida(unidad?: string | null): string {
  if (!unidad) return '';
  return UNIDADES_MEDIDA.find((u) => u.valor === unidad)?.etiqueta ?? unidad;
}

export function formatCurrency(amount: number, currency = 'ARS'): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date));
}

export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}

export function truncate(str: string, length: number): string {
  return str.length > length ? str.slice(0, length) + '...' : str;
}
