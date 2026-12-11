'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import TelefonoInput from '@/components/ui/TelefonoInput';
import Button from '@/components/ui/Button';
import api, { extractData, mensajeError } from '@/lib/api';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';

const paso7Schema = z.object({
  calle: z.string().min(2, 'Ingresá la calle').max(255),
  numero: z.string().min(1, 'Ingresá el número').max(20),
  piso: z.string().max(20).optional(),
  departamento: z.string().max(50).optional(),
  codigo_postal: z.string().min(3, 'Código postal inválido').max(10),
  provincia: z.string().min(1, 'Seleccioná la provincia'),
  localidad: z.string().min(1, 'Seleccioná la localidad'),
  telefono: z.string().min(8, 'Teléfono inválido').max(20),
  sitio_web: z.string().url('URL inválida').optional().or(z.literal('')),
}).refine(async (data) => {
  const cp = extraerCodigoPostal(data.codigo_postal);
  if (!cp) return true;
  try {
    const res = await api.get('/georef/validar-direccion', {
      params: {
        cp,
        provincia: data.provincia,
        localidad: data.localidad,
      },
    });
    const resultado = extractData<{ valido: boolean; mensaje?: string }>(res);
    return resultado?.valido !== false;
  } catch {
    return true;
  }
}, {
  message: 'La dirección, código postal, provincia y localidad no coinciden. Verificá los datos.',
  path: ['localidad'],
});

export type Paso7Form = {
  direccion: string;
  calle: string;
  numero: string;
  piso?: string;
  departamento?: string;
  codigo_postal: string;
  localidad: string;
  provincia: string;
  telefono: string;
  telefono_verificado?: boolean;
  sitio_web?: string;
};

interface Paso7ContactoProps {
  onNext: (data: Paso7Form) => Promise<void>;
  onBack: () => void;
  initialData?: Partial<Paso7Form>;
  telefonoVerificadoInicial?: boolean;
  disabled?: boolean;
}

interface OpcionGeografica {
  id: string;
  nombre: string;
}

interface RespuestaLista<T> {
  data?: T[];
}

interface ResultadoCodigoPostal {
  codigo_postal: string;
  provincia: string;
  localidad: string;
  municipio?: string | null;
  departamento?: string | null;
}

interface ResultadoValidacionDireccion {
  valido: boolean;
  mensaje?: string;
  verificado?: boolean;
  calle_encontrada?: string | null;
}

function extraerLista<T>(respuesta: { data: unknown }): T[] {
  const raw = extractData<RespuestaLista<T> | T[]>(respuesta);
  if (Array.isArray(raw)) return raw;
  return raw?.data ?? [];
}

function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function buscarOpcion(
  opciones: OpcionGeografica[],
  valor?: string | null,
): string | null {
  if (!valor) return null;
  const objetivo = normalizarTexto(valor);
  if (!objetivo) return null;

  const exacta = opciones.find(
    (opcion) => normalizarTexto(opcion.nombre) === objetivo,
  );
  if (exacta) return exacta.nombre;

  const parcial = opciones.find((opcion) => {
    const nombre = normalizarTexto(opcion.nombre);
    return nombre.includes(objetivo) || objetivo.includes(nombre);
  });
  return parcial?.nombre ?? null;
}

function extraerCodigoPostal(valor: string): string | null {
  const coincidencia = (valor || '').toUpperCase().match(/\d{4}/);
  return coincidencia ? coincidencia[0] : null;
}

function soloDigitos(valor: string): string {
  return (valor || '').replace(/\D/g, '');
}

function componerDireccion(datos: {
  calle: string;
  numero: string;
  piso?: string;
  departamento?: string;
  codigo_postal: string;
  localidad: string;
  provincia: string;
}): string {
  const linea = [`${datos.calle} ${datos.numero}`.trim()];
  if (datos.piso) linea.push(`Piso ${datos.piso}`);
  if (datos.departamento) linea.push(`Dpto ${datos.departamento}`);
  const resto = [datos.localidad, datos.provincia].filter(Boolean).join(', ');
  const codigoPostal = datos.codigo_postal ? ` (CP ${datos.codigo_postal})` : '';
  return `${linea.join(' ')}, ${resto}${codigoPostal}`.slice(0, 255);
}

export default function Paso7Contacto({
  onNext,
  onBack,
  initialData,
  telefonoVerificadoInicial,
  disabled,
}: Paso7ContactoProps) {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof paso7Schema>>({
    resolver: zodResolver(paso7Schema),
    defaultValues: {
      calle: initialData?.calle || '',
      numero: initialData?.numero || '',
      piso: initialData?.piso || '',
      departamento: initialData?.departamento || '',
      codigo_postal: initialData?.codigo_postal || '',
      provincia: initialData?.provincia || '',
      localidad: initialData?.localidad || '',
      telefono: initialData?.telefono || '',
      sitio_web: initialData?.sitio_web || '',
    },
    mode: 'onBlur',
  });

  const provincia = useWatch({ control, name: 'provincia' });
  const localidad = useWatch({ control, name: 'localidad' });
  const codigoPostal = useWatch({ control, name: 'codigo_postal' });
  const telefono = useWatch({ control, name: 'telefono' });
  const calle = useWatch({ control, name: 'calle' });
  const numero = useWatch({ control, name: 'numero' });

  const [provincias, setProvincias] = useState<OpcionGeografica[]>([]);
  const [cargandoProvincias, setCargandoProvincias] = useState(true);
  const [errorProvincias, setErrorProvincias] = useState<string | null>(null);
  const [localidades, setLocalidades] = useState<OpcionGeografica[]>([]);
  const [cargandoLocalidades, setCargandoLocalidades] = useState(false);
  const [errorLocalidades, setErrorLocalidades] = useState<string | null>(null);
  const [reintentoLocalidades, setReintentoLocalidades] = useState(0);
  const [manualLocalidad, setManualLocalidad] = useState(false);
  const [buscandoCp, setBuscandoCp] = useState(false);
  const [avisoCp, setAvisoCp] = useState<string | null>(null);
  const [sugerenciasCp, setSugerenciasCp] = useState<ResultadoCodigoPostal[]>([]);
  const [localidadesPorCp, setLocalidadesPorCp] = useState<ResultadoCodigoPostal[]>([]);
  const [esCaba, setEsCaba] = useState(false);
  const [estadoDireccion, setEstadoDireccion] = useState<'inactivo' | 'valido' | 'invalido' | 'validando' | 'sin_verificar'>('inactivo');
  const [mensajeDireccion, setMensajeDireccion] = useState<string | null>(null);
  const [calleValidada, setCalleValidada] = useState<string | null>(null);
  const [telefonoVerificado, setTelefonoVerificado] = useState(
    Boolean(telefonoVerificadoInicial),
  );
  const [telefonoVerificadoValor, setTelefonoVerificadoValor] = useState<
    string | null
  >(telefonoVerificadoInicial ? initialData?.telefono || '' : null);
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [codigoSms, setCodigoSms] = useState('');
  const [codigoDesarrollo, setCodigoDesarrollo] = useState<string | null>(null);
  const [enviandoCodigo, setEnviandoCodigo] = useState(false);
  const [verificandoCodigo, setVerificandoCodigo] = useState(false);
  const [cooldownSms, setCooldownSms] = useState(0);
  const [errorTelefono, setErrorTelefono] = useState<string | null>(null);
  const [mensajeTelefono, setMensajeTelefono] = useState<string | null>(null);
  const provinciaPrevia = useRef(provincia);
  const provinciaActual = useRef(provincia);
  const codigoPostalActual = useRef(codigoPostal);
  const localidadesActuales = useRef<OpcionGeografica[]>([]);
  const pendienteLocalidad = useRef<string[] | null>(null);
  const cpAutocompletado = useRef<string | null>(null);
  const cpLookupEnCurso = useRef(false);
  const cpLookupToken = useRef(0);
  const localidadLookupToken = useRef(0);
  const validacionDireccionToken = useRef(0);

  const cargarProvincias = useCallback(async () => {
    setCargandoProvincias(true);
    setErrorProvincias(null);
    try {
      const res = await api.get('/georef/provincias');
      setProvincias(extraerLista<OpcionGeografica>(res));
    } catch (err) {
      setProvincias([]);
      setErrorProvincias(
        mensajeError(err, 'No se pudieron cargar las provincias'),
      );
    } finally {
      setCargandoProvincias(false);
    }
  }, []);

  useEffect(() => {
    cargarProvincias();
  }, [cargarProvincias]);

  useEffect(() => {
    provinciaActual.current = provincia;
  }, [provincia]);

  useEffect(() => {
    codigoPostalActual.current = codigoPostal;
  }, [codigoPostal]);

  useEffect(() => {
    setEsCaba(normalizarTexto(provincia) === 'ciudad autonoma de buenos aires');
  }, [provincia]);

  useEffect(() => {
    if (manualLocalidad || cargandoLocalidades || errorLocalidades) return;
    if (!localidad || localidades.length === 0) return;
    if (!buscarOpcion(localidades, localidad)) {
      setManualLocalidad(true);
    }
  }, [
    localidad,
    localidades,
    manualLocalidad,
    cargandoLocalidades,
    errorLocalidades,
  ]);

  useEffect(() => {
    let activo = true;

    if (provinciaPrevia.current !== provincia) {
      provinciaPrevia.current = provincia;
      setManualLocalidad(false);
      setSugerenciasCp([]);
      setLocalidadesPorCp([]);
      setValue('localidad', '');
    }

    if (!provincia) {
      setLocalidades([]);
      localidadesActuales.current = [];
      setErrorLocalidades(null);
      return;
    }

    setCargandoLocalidades(true);
    setErrorLocalidades(null);

    api
      .get('/georef/municipios', { params: { provincia } })
      .then((res) => {
        if (!activo) return;
        const lista = extraerLista<OpcionGeografica>(res);
        setLocalidades(lista);
        localidadesActuales.current = lista;

        const pendientes = pendienteLocalidad.current;
        if (pendientes && pendientes.length > 0) {
          const opcion = pendientes
            .map((candidata) => buscarOpcion(lista, candidata))
            .find((valor): valor is string => Boolean(valor));
          if (opcion) {
            setManualLocalidad(false);
            setValue('localidad', opcion, { shouldValidate: true });
          } else {
            setManualLocalidad(true);
            setValue('localidad', pendientes[0], { shouldValidate: true });
          }
          pendienteLocalidad.current = null;
        }
      })
      .catch((err) => {
        if (!activo) return;
        setLocalidades([]);
        localidadesActuales.current = [];
        setErrorLocalidades(
          mensajeError(err, 'No se pudieron cargar las localidades'),
        );

        const pendientes = pendienteLocalidad.current;
        if (pendientes && pendientes.length > 0) {
          setManualLocalidad(true);
          setValue('localidad', pendientes[0], { shouldValidate: true });
          pendienteLocalidad.current = null;
        }
      })
      .finally(() => {
        if (activo) setCargandoLocalidades(false);
      });

    return () => {
      activo = false;
    };
  }, [provincia, reintentoLocalidades, setValue]);

  const buscarDatosPorCodigoPostal = useCallback(
    async (valorCodigoPostal: string) => {
      const codigo = extraerCodigoPostal(valorCodigoPostal);
      if (!codigo) return;

      const token = ++cpLookupToken.current;
      cpLookupEnCurso.current = true;
      setBuscandoCp(true);
      setAvisoCp(null);
      setSugerenciasCp([]);
      setLocalidadesPorCp([]);

      try {
        const res = await api.get('/georef/codigo-postal', {
          params: { cp: codigo },
        });
        if (token !== cpLookupToken.current) return;

        const resultados = extraerLista<ResultadoCodigoPostal>(res);
        if (resultados.length === 0) {
          setAvisoCp(
            'No encontramos ese código postal. Completá la provincia y la localidad manualmente.',
          );
          return;
        }

        const provinciaNormalizada = normalizarTexto(
          provinciaActual.current || '',
        );

        const resultadosProvincia = resultados.filter(
          (item) => normalizarTexto(item.provincia) === provinciaNormalizada,
        );

        if (esCaba) {
          const resultado = resultados[0];
          setAvisoCp(null);
          setLocalidadesPorCp([]);
          const localidadCaba = resultado.localidad || 'Ciudad Autónoma de Buenos Aires';
          setManualLocalidad(false);
          setValue('localidad', localidadCaba, { shouldValidate: true });
          return;
        }

        if (resultadosProvincia.length === 1) {
          const resultado = resultadosProvincia[0];
          setLocalidadesPorCp([]);
          setAvisoCp(null);

          const candidatas = [resultado.localidad, resultado.municipio].filter(
            (valor): valor is string => Boolean(valor),
          );
          const opcionLocalidad = candidatas
            .map((candidata) =>
              buscarOpcion(localidadesActuales.current, candidata),
            )
            .find((valor): valor is string => Boolean(valor));
          if (opcionLocalidad) {
            setManualLocalidad(false);
            setValue('localidad', opcionLocalidad, { shouldValidate: true });
          } else if (candidatas.length > 0) {
            setManualLocalidad(true);
            setValue('localidad', candidatas[0], { shouldValidate: true });
          }
          return;
        }

        if (resultadosProvincia.length > 1) {
          setLocalidadesPorCp(resultadosProvincia);
          setManualLocalidad(true);
          setAvisoCp(
            `Varias localidades comparten el código ${codigo} en ${provinciaActual.current}. Seleccioná la tuya:`,
          );
          return;
        }

        if (resultados.length > 0) {
          setLocalidadesPorCp(resultados);
          setManualLocalidad(true);
          setAvisoCp(
            `No hay resultados para ${codigo} en ${provinciaActual.current}. Seleccioná una localidad de otra provincia o corregí el código postal:`,
          );
          return;
        }

        setAvisoCp(
          'No encontramos ese código postal. Completá la provincia y la localidad manualmente.',
        );
      } catch (err) {
        if (token !== cpLookupToken.current) return;
        setAvisoCp(
          mensajeError(
            err,
            'No pudimos validar el código postal. Completá provincia y localidad manualmente.',
          ),
        );
      } finally {
        if (token === cpLookupToken.current) {
          setBuscandoCp(false);
          cpLookupEnCurso.current = false;
        }
      }
    },
    [esCaba, setValue],
  );

  const seleccionarLocalidadPorCp = useCallback(
    (seleccionado: ResultadoCodigoPostal) => {
      setLocalidadesPorCp([]);
      setAvisoCp(null);
      setManualLocalidad(false);
      setValue('localidad', seleccionado.localidad, { shouldValidate: true });
      if (seleccionado.provincia && provinciaActual.current !== seleccionado.provincia) {
        setValue('provincia', seleccionado.provincia, { shouldValidate: true });
      }
      if (seleccionado.codigo_postal) {
        cpAutocompletado.current = seleccionado.codigo_postal;
        setValue('codigo_postal', seleccionado.codigo_postal, { shouldValidate: true });
      }
    },
    [setValue],
  );

  useEffect(() => {
    const valor = (codigoPostal || '').trim();
    const codigo = extraerCodigoPostal(valor);
    if (!codigo) {
      setAvisoCp(null);
      setSugerenciasCp([]);
      return;
    }
    if (valor === cpAutocompletado.current) return;

    setAvisoCp(null);
    setSugerenciasCp([]);

    const timeout = window.setTimeout(() => {
      buscarDatosPorCodigoPostal(valor);
    }, 600);
    return () => window.clearTimeout(timeout);
  }, [codigoPostal, buscarDatosPorCodigoPostal]);

  const buscarCodigoPorLocalidad = useCallback(
    async (provinciaSeleccionada: string, localidadSeleccionada: string) => {
      if (cpLookupEnCurso.current) return;

      const token = ++localidadLookupToken.current;
      try {
        const res = await api.get('/georef/codigo-postal', {
          params: {
            provincia: provinciaSeleccionada,
            localidad: localidadSeleccionada,
          },
        });
        if (token !== localidadLookupToken.current) return;

        const resultados = extraerLista<ResultadoCodigoPostal>(res).filter(
          (item) => item.codigo_postal,
        );
        if (resultados.length === 0) {
          setSugerenciasCp([]);
          return;
        }

        const codigoActual = extraerCodigoPostal(
          codigoPostalActual.current || '',
        );
        if (
          codigoActual &&
          resultados.some((item) => item.codigo_postal === codigoActual)
        ) {
          setSugerenciasCp([]);
          return;
        }

        const codigo = resultados[0].codigo_postal;
        cpAutocompletado.current = codigo;
        setValue('codigo_postal', codigo, { shouldValidate: true });

        if (resultados.length === 1) {
          setSugerenciasCp([]);
          setAvisoCp(null);
          return;
        }

        setSugerenciasCp(resultados);
        setAvisoCp(null);
      } catch {
        setSugerenciasCp([]);
      }
    },
    [setValue],
  );

  useEffect(() => {
    if (!provincia || !localidad) return;
    if (cpLookupEnCurso.current) return;

    const timeout = window.setTimeout(() => {
      buscarCodigoPorLocalidad(provincia, localidad);
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [provincia, localidad, buscarCodigoPorLocalidad]);

  useEffect(() => {
    const codigo = extraerCodigoPostal(codigoPostal || '');
    if (
      !codigo ||
      !provincia ||
      !localidad ||
      !calle?.trim() ||
      !numero?.trim()
    ) {
      validacionDireccionToken.current += 1;
      setEstadoDireccion('inactivo');
      setMensajeDireccion(null);
      setCalleValidada(null);
      return;
    }

    const token = ++validacionDireccionToken.current;
    setEstadoDireccion('validando');
    setMensajeDireccion(null);

    const timeout = window.setTimeout(async () => {
      try {
        const res = await api.get('/georef/validar-direccion', {
          params: {
            cp: codigo,
            provincia,
            localidad,
            calle: calle.trim(),
            numero: numero.trim(),
          },
        });
        if (token !== validacionDireccionToken.current) return;

        const resultado = extractData<ResultadoValidacionDireccion>(res);
        if (!resultado) {
          setEstadoDireccion('sin_verificar');
          setMensajeDireccion(
            'No pudimos validar la dirección en este momento. Podés continuar.',
          );
          return;
        }

        if (resultado.valido === false) {
          setEstadoDireccion('invalido');
          setMensajeDireccion(
            resultado.mensaje ||
              'La dirección no coincide con el código postal, la provincia y la localidad.',
          );
          return;
        }

        if (resultado.verificado === false) {
          setEstadoDireccion('sin_verificar');
          setMensajeDireccion(
            resultado.mensaje ||
              'No pudimos verificar la calle y altura con Georef. Podés continuar.',
          );
          setCalleValidada(resultado.calle_encontrada ?? null);
          return;
        }

        setEstadoDireccion('valido');
        setMensajeDireccion(null);
        setCalleValidada(resultado.calle_encontrada ?? null);
      } catch (err) {
        if (token !== validacionDireccionToken.current) return;
        setEstadoDireccion('sin_verificar');
        const estado = (err as { response?: { status?: number } })?.response
          ?.status;
        setMensajeDireccion(
          estado === 404
            ? 'La validación automática de direcciones no está disponible en este entorno. Podés continuar.'
            : 'No pudimos validar la dirección. Podés continuar.',
        );
      }
    }, 600);
    return () => window.clearTimeout(timeout);
  }, [calle, numero, codigoPostal, provincia, localidad]);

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
    const actual = soloDigitos(telefono);
    const verificado = soloDigitos(telefonoVerificadoValor);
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
    const digitos = soloDigitos(telefono || '');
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

  const reescribirDireccion = () => {
    validacionDireccionToken.current += 1;
    setValue('calle', '', { shouldValidate: true });
    setValue('numero', '', { shouldValidate: true });
    setEstadoDireccion('inactivo');
    setMensajeDireccion(null);
    setCalleValidada(null);
  };

  const handleSubmitForm = async (
    data: z.infer<typeof paso7Schema>,
  ) => {
    if (estadoDireccion === 'invalido') {
      setMensajeDireccion(
        mensajeDireccion ||
          'Revisá la dirección o usá "Reescribir dirección" para corregirla.',
      );
      return;
    }
    if (estadoDireccion === 'validando') {
      setMensajeDireccion('Esperá a que terminemos de validar la dirección.');
      return;
    }
    if (!telefonoVerificado) {
      setErrorTelefono(
        'Verificá tu teléfono por SMS antes de continuar.',
      );
      return;
    }

    await onNext({
      ...data,
      piso: data.piso || undefined,
      departamento: data.departamento || undefined,
      sitio_web: data.sitio_web || undefined,
      telefono_verificado: true,
      direccion: componerDireccion(data),
    });
  };

  const opcionesProvincias = provincias.map((p) => ({
    value: p.nombre,
    label: p.nombre,
  }));

  const opcionesLocalidades = localidades.map((l) => ({
    value: l.nombre,
    label: l.nombre,
  }));

  const placeholderProvincia = cargandoProvincias
    ? 'Cargando provincias...'
    : errorProvincias
      ? 'No se pudieron cargar las provincias'
      : 'Seleccioná la provincia';

  const placeholderLocalidad = esCaba
    ? 'Seleccioná la comuna'
    : !provincia
      ? 'Seleccioná primero la provincia'
      : cargandoLocalidades
        ? 'Cargando localidades...'
        : errorLocalidades
          ? 'No se pudieron cargar las localidades'
          : 'Seleccioná la localidad';

  const usarLocalidadManual =
    Boolean(provincia) &&
    !cargandoLocalidades &&
    (Boolean(errorLocalidades) || localidades.length === 0 || manualLocalidad);

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-5" autoComplete="off">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={onBack} disabled={disabled || isSubmitting}>
          ← Volver
        </Button>
      </div>

      <div>
        <p className="text-sm font-medium text-slate-300 mb-3">Dirección</p>
        <div className="grid gap-4 sm:grid-cols-6">
          <div className="sm:col-span-4">
            <Input
              label="Calle *"
              placeholder="Av. Corrientes"
              error={errors.calle?.message}
              {...register('calle')}
              disabled={disabled || isSubmitting}
              maxLength={255}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Número *"
              placeholder="1234"
              error={errors.numero?.message}
              {...register('numero')}
              disabled={disabled || isSubmitting}
              maxLength={20}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Piso"
              placeholder="3"
              error={errors.piso?.message}
              {...register('piso')}
              disabled={disabled || isSubmitting}
              maxLength={20}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Depto"
              placeholder="B"
              error={errors.departamento?.message}
              {...register('departamento')}
              disabled={disabled || isSubmitting}
              maxLength={50}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Código postal *"
              placeholder="1043"
              inputMode="numeric"
              error={errors.codigo_postal?.message}
              {...register('codigo_postal')}
              disabled={disabled || isSubmitting}
              maxLength={10}
            />
            {buscandoCp && (
              <p className="mt-2 pl-4 text-xs text-cyan-300">
                Buscando provincia y localidad...
              </p>
            )}
            {!buscandoCp && avisoCp && (
              <p className="mt-2 pl-4 text-xs text-amber-400">{avisoCp}</p>
            )}
          </div>
        </div>

        {estadoDireccion !== 'inactivo' && (
          <div
            className={`mt-3 rounded-2xl border p-3 text-sm ${
              estadoDireccion === 'valido'
                ? 'border-green-500/20 bg-green-500/10 text-green-400'
                : estadoDireccion === 'invalido'
                  ? 'border-red-500/20 bg-red-500/10 text-red-400'
                  : estadoDireccion === 'validando'
                    ? 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300'
                    : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
            }`}
          >
            <div className="flex items-start gap-2">
              {estadoDireccion === 'validando' ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
              ) : estadoDireccion === 'valido' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div className="flex-1">
                <p className="font-medium">
                  {estadoDireccion === 'validando'
                    ? 'Validando dirección...'
                    : estadoDireccion === 'valido'
                      ? 'Dirección validada'
                      : estadoDireccion === 'invalido'
                        ? 'La dirección no coincide'
                        : 'No pudimos verificar la dirección'}
                </p>
                {estadoDireccion === 'validando' ? (
                  <p className="mt-1 text-xs opacity-90">
                    Estamos comprobando que la calle y la altura existan en la localidad.
                  </p>
                ) : (
                  mensajeDireccion && (
                    <p className="mt-1 text-xs opacity-90">{mensajeDireccion}</p>
                  )
                )}
                {estadoDireccion === 'valido' &&
                  calleValidada &&
                  normalizarTexto(calleValidada) !==
                    normalizarTexto(calle || '') && (
                    <p className="mt-1 text-xs opacity-90">
                      Georef encontró: {calleValidada}
                    </p>
                  )}
                {estadoDireccion === 'invalido' && (
                  <button
                    type="button"
                    onClick={reescribirDireccion}
                    className="mt-2 text-xs font-medium underline hover:opacity-80"
                  >
                    Reescribir dirección
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {sugerenciasCp.length > 0 && (
          <div className="mt-3">
            <p className="mb-2 text-xs text-amber-400">
              Encontramos varios códigos postales para esa localidad. Elegí el que corresponda:
            </p>
            <select
              className="w-full rounded-[35px] border border-inkline-violet bg-deep-indigo/80 px-5 py-3 text-base font-light text-pure-white focus:border-pulse-cobalt focus:outline-none focus:ring-2 focus:ring-pulse-cobalt/40"
              value={
                sugerenciasCp.some(
                  (sugerencia) => sugerencia.codigo_postal === codigoPostal,
                )
                  ? codigoPostal ?? ''
                  : ''
              }
              onChange={(event) => {
                const seleccionado = sugerenciasCp.find(
                  (sugerencia) =>
                    sugerencia.codigo_postal === event.target.value,
                );
                if (!seleccionado) return;
                cpAutocompletado.current = seleccionado.codigo_postal;
                setValue('codigo_postal', seleccionado.codigo_postal, {
                  shouldValidate: true,
                });
                setSugerenciasCp([]);
                setAvisoCp(null);
              }}
            >
              <option value="">Seleccioná un código postal</option>
              {sugerenciasCp.map((sugerencia) => (
                <option
                  key={`${sugerencia.codigo_postal}-${sugerencia.localidad}-${sugerencia.municipio ?? ''}`}
                  value={sugerencia.codigo_postal}
                >
                  {sugerencia.codigo_postal} · {sugerencia.localidad}
                </option>
              ))}
            </select>
          </div>
        )}

        {localidadesPorCp.length > 0 && (
          <div className="mt-3">
            <p className="mb-2 text-xs text-amber-400">
              Varias localidades comparten este código postal. Elegí la tuya:
            </p>
            <select
              className="w-full rounded-[35px] border border-inkline-violet bg-deep-indigo/80 px-5 py-3 text-base font-light text-pure-white focus:border-pulse-cobalt focus:outline-none focus:ring-2 focus:ring-pulse-cobalt/40"
              value={localidad}
              onChange={(event) => {
                const valor = event.target.value;
                if (!valor) return;
                const seleccionado = localidadesPorCp.find(
                  (s) => s.localidad === valor,
                );
                if (!seleccionado) return;
                seleccionarLocalidadPorCp(seleccionado);
              }}
            >
              <option value="">Seleccioná una localidad</option>
              {localidadesPorCp.map((sugerencia) => (
                <option key={sugerencia.localidad} value={sugerencia.localidad}>
                  {sugerencia.localidad}
                  {sugerencia.municipio ? ` (${sugerencia.municipio})` : ''}
                  · {sugerencia.provincia}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Provincia *"
          options={opcionesProvincias}
          placeholder={placeholderProvincia}
          error={errors.provincia?.message}
          {...register('provincia')}
          disabled={disabled || isSubmitting || cargandoProvincias || provincias.length === 0}
        />
        <div>
          {usarLocalidadManual ? (
            <Input
              label="Localidad / Comuna / Departamento *"
              placeholder="Ingresala manualmente"
              error={errors.localidad?.message}
              {...register('localidad')}
              disabled={disabled || isSubmitting}
              maxLength={100}
            />
          ) : (
            <Select
              label={`Localidad / Comuna / Departamento *`}
              options={opcionesLocalidades}
              placeholder={placeholderLocalidad}
              error={errors.localidad?.message}
              {...register('localidad')}
              disabled={
                disabled ||
                isSubmitting ||
                !provincia ||
                cargandoLocalidades ||
                localidades.length === 0
              }
            />
          )}

          {provincia &&
            !cargandoLocalidades &&
            !errorLocalidades &&
            localidades.length > 0 && (
              <div className="mt-2 pl-1">
                <button
                  type="button"
                  className="text-xs text-cyan-400 underline hover:text-cyan-300"
                  onClick={() => {
                    setManualLocalidad((valor) => !valor);
                    setValue('localidad', '');
                  }}
                >
                  {manualLocalidad
                    ? 'Elegir la localidad de la lista'
                    : '¿No encontrás tu localidad? Ingresala manualmente'}
                </button>
              </div>
            )}
        </div>
      </div>

      {errorProvincias && (
        <div className="flex items-center gap-3 text-sm text-red-400">
          <span>{errorProvincias}</span>
          <Button type="button" variant="ghost" size="sm" onClick={cargarProvincias}>
            Reintentar
          </Button>
        </div>
      )}

      {errorLocalidades && (
        <div className="flex items-center gap-3 text-sm text-red-400">
          <span>{errorLocalidades}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setReintentoLocalidades((valor) => valor + 1)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {!cargandoLocalidades &&
        !errorLocalidades &&
        provincia &&
        localidades.length === 0 &&
        !disabled && (
          <p className="text-sm text-amber-400">
            No encontramos localidades para la provincia seleccionada.
          </p>
        )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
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
        <Input
          label="Sitio web"
          placeholder="https://miservicios.com"
          error={errors.sitio_web?.message}
          {...register('sitio_web')}
          disabled={disabled || isSubmitting}
          maxLength={255}
        />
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
