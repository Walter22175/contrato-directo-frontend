'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { useAuthStore } from '@/store/auth';
import api from '@/lib/api';
import {
  guardarDestinoPostLogin,
  limpiarDestinoPostLogin,
} from '@/lib/postLoginRedirect';
import Paso1DatosPersonales from '@/components/proveedor/registro/Paso1DatosPersonales';
import Paso2DatosFiscales from '@/components/proveedor/registro/Paso2DatosFiscales';
import Paso3RubroDescripcion from '@/components/proveedor/registro/Paso3RubroDescripcion';
import Paso4Direccion from '@/components/proveedor/registro/Paso4Direccion';
import Paso5DocumentacionFiscal from '@/components/proveedor/registro/Paso5DocumentacionFiscal';
import Paso6SegundoEmailTelefono from '@/components/proveedor/registro/Paso6SegundoEmailTelefono';
import Paso7Encuesta, {
  type Paso7EncuestaForm,
} from '@/components/proveedor/registro/Paso7Encuesta';
import Paso8Terminos from '@/components/proveedor/registro/Paso8Terminos';
import { Check, ArrowLeft, Clock, LayoutDashboard } from 'lucide-react';
import SUSModal from '@/components/ui/SUSModal';
import type { Usuario } from '@/types';

const STEPS = [
  { key: 1, label: 'Datos Personales', icon: 'user' },
  { key: 2, label: 'Datos Fiscales', icon: 'file-text' },
  { key: 3, label: 'Rubro y Categoría', icon: 'briefcase' },
  { key: 4, label: 'Dirección', icon: 'map-pin' },
  { key: 5, label: 'Documentación', icon: 'file-check' },
  { key: 6, label: 'Email y Teléfono', icon: 'mail' },
  { key: 7, label: 'Encuesta', icon: 'clipboard' },
  { key: 8, label: 'Términos', icon: 'file-text' },
];

type PasoActual = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

type CategoriaIva = 'responsable_inscripto' | 'monotributo' | 'no_categorizado';
type TipoComercio = 'servicio' | 'producto' | 'mixto';

interface Paso1Data {
  nombre?: string;
  apellido?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  tipo_persona?: 'fisica' | 'juridica';
}

interface Paso2Data {
  dni?: string;
  cuit_cuil?: string;
  categoria_iva?: CategoriaIva;
  tipo_comercio?: TipoComercio;
}

interface Paso3Data {
  rubro_principal?: string;
  id_categoria?: number;
  id_servicio?: number;
  todos_servicios?: boolean;
  descripcion?: string;
  redes_sociales?: Record<string, string>;
}

interface Paso4Data {
  direccion?: string;
  calle?: string;
  numero?: string;
  piso?: string;
  departamento?: string;
  codigo_postal?: string;
  localidad?: string;
  provincia?: string;
  sitio_web?: string;
}

interface Paso5Data {
  documentacion_fiscal_url?: string;
  documentacion_fiscal_pdf?: 'url' | 'pdf';
  observaciones?: string;
}

interface Paso6Data {
  email_secundario?: string;
  telefono?: string;
  telefono_verificado?: boolean;
}

interface Paso7Data {
  como_conocio?: string[];
  red_social_cual?: string;
  como_conocio_otro?: string;
  motivacion?: string[];
  motivacion_otro?: string;
  comentarios?: string;
}

interface Paso8Data {
  acepta_terminos?: boolean;
  autoriza_verificacion_fiscal?: boolean;
  declara_informacion_veraz?: boolean;
}

type DatosPaso =
  | Paso1Data
  | Paso2Data
  | Paso3Data
  | Paso4Data
  | Paso5Data
  | Paso6Data
  | Paso7Data
  | Paso8Data;

interface WizardState {
  paso1?: Paso1Data;
  paso2?: Paso2Data;
  paso3?: Paso3Data;
  paso4?: Paso4Data;
  paso5?: Paso5Data;
  paso6?: Paso6Data;
  paso7?: Paso7Data;
  paso8?: Paso8Data;
}

interface RespuestaUsuario {
  data?: Partial<Usuario>;
}

interface RespuestaError {
  message?: string | string[];
  data?: { message?: string | string[] };
}

interface RespuestasSUS {
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  q6: number;
  q7: number;
  q8: number;
  q9: number;
  q10: number;
  comentarios?: string;
}

export default function ConvertirProveedorPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, loadUser, proveedorEstado, cambiarContexto } = useAuthStore();

  const [pasoActual, setPasoActual] = useState<PasoActual>(1);
  const [wizardData, setWizardData] = useState<WizardState>({});
  const [saving, setSaving] = useState(false);
  const [showSUS, setShowSUS] = useState(false);
  const [errorCompleting, setErrorCompleting] = useState<string | null>(null);
  const [prefillListo, setPrefillListo] = useState(false);
  const wizardRef = useRef<WizardState>({});

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('paso') === '2') {
      setPasoActual(2);
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      const nextPath = `/proveedores/convertir${window.location.search || ''}`;
      guardarDestinoPostLogin(nextPath);
      router.replace(`/auth/login?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    limpiarDestinoPostLogin();
    const idUsuario = user?.id_usuario;
    if (!idUsuario) {
      setPrefillListo(true);
      return;
    }

    const buildPrefilledData = (data: Partial<Usuario>) => {
      const prefilled: WizardState = {
        paso1: {
          nombre: data.nombre || '',
          apellido: data.apellido || '',
          email: data.email || '',
          password: '',
          confirmPassword: '',
          tipo_persona: (data.tipo_persona || '').toLowerCase() === 'fisica' ? 'fisica' : 'juridica',
        },
        paso2: {
          dni: (data.dni || '').replace(/\D/g, ''),
          cuit_cuil: (data.cuit_cuil || '').replace(/\D/g, ''),
        },
        paso3: {
          rubro_principal: '',
          descripcion: '',
          redes_sociales: {},
        },
        paso4: {
          direccion: data.direccion || '',
          calle: data.calle || '',
          numero: data.numero || '',
          piso: data.piso || '',
          departamento: data.departamento || '',
          codigo_postal: data.codigo_postal || '',
          localidad: data.localidad || '',
          provincia: data.provincia || '',
          sitio_web: '',
        },
        paso5: {
          documentacion_fiscal_url: '',
          documentacion_fiscal_pdf: 'url',
          observaciones: '',
        },
        paso6: {
          email_secundario: '',
          telefono: data.telefono || '',
          telefono_verificado: Boolean(data.telefono_verificado),
        },
        paso7: {
          como_conocio: [],
          red_social_cual: '',
          como_conocio_otro: '',
          motivacion: [],
          motivacion_otro: '',
          comentarios: '',
        },
        paso8: {
          acepta_terminos: false,
          autoriza_verificacion_fiscal: false,
          declara_informacion_veraz: false,
        },
      };
      setWizardData(prefilled);
    };

    const fetchClientData = async () => {
      try {
        const res = await api.get<Partial<Usuario> & RespuestaUsuario>(`/usuarios/${idUsuario}`);
        const data = res.data?.data || res.data;
        buildPrefilledData(data);
      } catch (err) {
        console.error('Error fetching client data:', err);
      } finally {
        setPrefillListo(true);
      }
    };

    fetchClientData();
  }, [isAuthenticated, isLoading, router, user?.id_usuario]);

  useEffect(() => {
    wizardRef.current = wizardData;
  }, [wizardData]);

  const handleBack = useCallback(() => {
    setPasoActual(prev => Math.max(1, prev - 1) as PasoActual);
  }, []);

  const handleNext = useCallback(async (paso: PasoActual, data: DatosPaso) => {
    setSaving(true);
    try {
      setWizardData(prev => ({ ...prev, [`paso${paso}`]: data }));
      if (paso < 8) setPasoActual((paso + 1) as PasoActual);
    } catch (err) {
      console.error('Error guardando paso:', err);
    } finally {
      setSaving(false);
    }
  }, []);

  const handleComplete = useCallback(async (data: Paso8Data) => {
    if (!user?.id_usuario) return;
    setErrorCompleting(null);
    try {
      const w = wizardRef.current;
      const dniLimpio = (w.paso2?.dni || '').replace(/\D/g, '');
      const sitioWeb = w.paso4?.sitio_web?.trim();
      const documentacionFiscalUrl = w.paso5?.documentacion_fiscal_url?.trim();
      const telefono = w.paso6?.telefono?.trim();
      const dto: Record<string, unknown> = {
        rubro_principal: w.paso3?.rubro_principal || '',
        id_categoria: w.paso3?.id_categoria,
        id_servicio: w.paso3?.id_servicio,
        todos_servicios: w.paso3?.todos_servicios,
        descripcion: w.paso3?.descripcion || '',
        redes_sociales: w.paso3?.redes_sociales,
        cuit_cuil: (w.paso2?.cuit_cuil || '').replace(/\D/g, ''),
        direccion: w.paso4?.direccion,
        calle: w.paso4?.calle,
        numero: w.paso4?.numero,
        piso: w.paso4?.piso,
        departamento: w.paso4?.departamento,
        codigo_postal: w.paso4?.codigo_postal,
        localidad: w.paso4?.localidad,
        provincia: w.paso4?.provincia,
        documentacion_fiscal_pdf: w.paso5?.documentacion_fiscal_pdf || 'url',
        telefono_verificado: w.paso6?.telefono_verificado,
        email_secundario: w.paso6?.email_secundario,
        encuesta_proveedor: w.paso7 || {},
        acepta_terminos: data.acepta_terminos,
        autoriza_verificacion_fiscal: data.autoriza_verificacion_fiscal,
        declara_informacion_veraz: data.declara_informacion_veraz,
      };
      if (dniLimpio.length >= 7) dto.dni = dniLimpio;
      if (sitioWeb) dto.sitio_web = sitioWeb;
      if (documentacionFiscalUrl) dto.documentacion_fiscal_url = documentacionFiscalUrl;
      if (telefono) dto.telefono = telefono;
      await api.post('/usuarios/convertir-proveedor', dto);
      setShowSUS(true);
    } catch (err) {
      console.error('Error completando conversión:', err);
      const cuerpo = (err as { response?: { data?: RespuestaError } } | undefined)?.response?.data;
      const msg =
        cuerpo?.message ||
        cuerpo?.data?.message ||
        'No se pudo completar la conversión. Verificá los datos e intentá nuevamente.';
      setErrorCompleting(Array.isArray(msg) ? msg.join(' — ') : msg);
    }
  }, [user?.id_usuario]);

  const handleSUSSubmit = async (score: number, responses: RespuestasSUS) => {
    try {
      await api.post('/metricas/sus/registro', {
        ...responses,
        sus_score: score,
        flujo: 'registro_proveedor',
        id_usuario: user?.id_usuario,
      });
    } catch (e) {
      console.error('Error enviando SUS:', e);
    }
    await loadUser();
    router.push('/proveedores/verificacion');
  };

  const handleIrDashboardProveedor = async () => {
    try {
      await cambiarContexto('proveedor');
      await loadUser();
      router.push('/dashboard');
    } catch {
      // El store muestra el error correspondiente.
    }
  };

  const progress = (pasoActual / 8) * 100;

  if (isLoading || !isAuthenticated || !prefillListo) {
    return (
      <main className="flex-1">
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
        </div>
      </main>
    );
  }

  if (proveedorEstado === 'pendiente') {
    return (
      <main className="flex-1">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center py-12">
            <Clock className="w-16 h-16 text-cyan-400 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-white">Solicitud en revisión</h1>
            <p className="text-slate-400 mt-2 max-w-xl mx-auto">
              Tu solicitud para ser proveedor está siendo revisada. Mientras tanto,
              tu cuenta sigue funcionando normalmente como cliente.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button onClick={() => router.push('/proveedores/verificacion')} size="lg">
                Ver estado de la solicitud
              </Button>
              <Button variant="outline" onClick={() => router.push('/dashboard')} size="lg">
                Ir a mi dashboard de cliente
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (proveedorEstado === 'aprobado') {
    return (
      <main className="flex-1">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center py-12">
            <Check className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-white">Ya eres Proveedor</h1>
            <p className="text-slate-400 mt-2">Tu cuenta ya tiene el rol de proveedor activo.</p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button onClick={handleIrDashboardProveedor} size="lg">
                <LayoutDashboard className="w-4 h-4 mr-2" />
                Ir al dashboard de proveedor
              </Button>
              <Button variant="outline" onClick={() => router.push('/proveedores/verificacion')} size="lg">
                Ver estado de verificación
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="flex-1">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => router.push('/perfil')}>
                  <ArrowLeft className="w-4 h-4" />
                </Button>
                <div>
                  <h1 className="text-3xl font-bold text-white">Convertirme en Proveedor</h1>
                  <p className="text-slate-400 mt-1">Completa los datos adicionales para ofrecer tus servicios</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Tu documentación será revisada por nuestro equipo en un plazo máximo de 72 horas hábiles.
                  </p>
                </div>
              </div>
            </div>

            <div className="relative h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-cyan-400 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs text-slate-500">
              {STEPS.map((step, i) => (
                <div key={step.key} className="text-center w-full">
                  <span className={`font-medium ${
                    i + 1 < pasoActual ? 'text-cyan-400' :
                    i + 1 === pasoActual ? 'text-white' : 'text-slate-500'
                  }`}>
                    Paso {step.key}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
                {STEPS.map((step, i) => (
                  <div key={step.key} className="flex items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-all ${
                      i + 1 < pasoActual
                        ? 'bg-green-500 text-white'
                        : i + 1 === pasoActual
                        ? 'bg-cyan-500 text-white'
                        : 'bg-slate-800 text-slate-500 border border-slate-700'
                    }`}>
                      {i + 1 < pasoActual ? <Check className="w-4 h-4" /> : step.key}
                    </div>
                    {i < STEPS.length - 1 && (
                      <div className={`w-16 h-0.5 mx-2 ${
                        i + 1 < pasoActual ? 'bg-green-500' : 'bg-slate-800'
                      }`} />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {errorCompleting && (
              <div className="mb-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-sm">
                {errorCompleting}
              </div>
            )}

            {pasoActual === 1 && (
              <Paso1DatosPersonales
                onNext={(data) => handleNext(1, data)}
                initialData={wizardData.paso1}
                disabled={saving}
                ocultarPassword
              />
            )}

            {pasoActual === 2 && (
              <Paso2DatosFiscales
                onNext={(data) => handleNext(2, data)}
                onBack={handleBack}
                initialData={wizardData.paso2}
                disabled={saving}
                onValidarCuit={async (cuit: string) => {
                  try {
                    const res = await api.get(`/afip-validation/cuit/${cuit}`);
                    return res.data?.data || res.data;
                  } catch {
                    return null;
                  }
                }}
                onValidarDni={async (dni: string) => {
                  try {
                    const res = await api.get(`/afip-validation/dni/${dni}`);
                    return res.data?.data || res.data;
                  } catch {
                    return null;
                  }
                }}
              />
            )}

            {pasoActual === 3 && (
              <Paso3RubroDescripcion
                onNext={(data) => handleNext(3, data)}
                onBack={handleBack}
                initialData={wizardData.paso3}
                disabled={saving}
              />
            )}

            {pasoActual === 4 && (
              <Paso4Direccion
                onNext={(data) => handleNext(4, data)}
                onBack={handleBack}
                initialData={wizardData.paso4}
                disabled={saving}
              />
            )}

            {pasoActual === 5 && (
              <Paso5DocumentacionFiscal
                onNext={(data) => handleNext(5, data)}
                onBack={handleBack}
                initialData={wizardData.paso5}
                disabled={saving}
              />
            )}

            {pasoActual === 6 && (
              <Paso6SegundoEmailTelefono
                onNext={(data) => handleNext(6, data)}
                onBack={handleBack}
                initialData={wizardData.paso6}
                disabled={saving}
              />
            )}

            {pasoActual === 7 && (
              <Paso7Encuesta
                onNext={(data: Paso7EncuestaForm) => handleNext(7, data)}
                onBack={handleBack}
                initialData={wizardData.paso7}
                disabled={saving}
              />
            )}

            {pasoActual === 8 && (
              <Paso8Terminos
                onComplete={(data) => handleComplete(data)}
                onBack={handleBack}
                initialData={wizardData.paso8}
                disabled={saving}
              />
            )}
          </div>
        </div>
      </main>

      <SUSModal
        open={showSUS}
        onClose={() => {
          setShowSUS(false);
          router.push('/proveedores/verificacion');
        }}
        onSubmit={handleSUSSubmit}
        context="proveedor"
      />
    </>
  );
}
