export interface Usuario {
  id_usuario: string;
  email: string;
  nombre: string;
  apellido?: string;
  tipo_persona: 'fisica' | 'juridica';
  cuit_cuil?: string;
  dni?: string;
  telefono?: string;
  telefono_verificado?: boolean;
  direccion?: string;
  calle?: string;
  numero?: string;
  piso?: string;
  departamento?: string;
  codigo_postal?: string;
  localidad?: string;
  provincia?: string;
  estado: 'activo' | 'suspendido' | 'cancelado' | 'pendiente';
  email_verificado: boolean;
  fecha_registro: string;
  usuario_roles?: UsuarioRol[];
  perfil_proveedor?: PerfilProveedor;
}

export interface UsuarioRol {
  id_usuario_rol: number;
  id_usuario: string;
  id_rol: number;
  activo: boolean;
  rol: Rol;
  /** Ids de categorías asignadas al asignar el rol (ej. proveedor). null/ausente = sin restricción. */
  categorias?: number[] | null;
}

export interface Rol {
  id_rol: number;
  nombre: string;
  descripcion?: string;
}

export interface AuthResponse {
  usuario: Partial<Usuario>;
  access_token: string;
  refresh_token: string;
  email_verificacion_enviada?: boolean;
}

export interface RegisterResponse {
  usuario: Partial<Usuario>;
  email_verificacion_enviada: boolean;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  email: string;
  password: string;
  nombre: string;
  apellido?: string;
  tipo_persona: 'fisica' | 'juridica';
  cuit_cuil?: string;
  dni?: string;
  telefono?: string;
  direccion?: string;
}

export interface ForgotPasswordDto {
  email: string;
}

export interface ResetPasswordDto {
  token: string;
  nuevaPassword: string;
}

export interface Categoria {
  id_categoria: number;
  nombre: string;
  descripcion?: string;
  icono_url?: string;
  activa: boolean;
  orden: number;
  servicios?: Servicio[];
}

export interface Servicio {
  id_servicio: number;
  id_categoria: number;
  nombre: string;
  descripcion?: string;
  palabras_clave?: string[];
  activo: boolean;
  categoria?: Categoria;
  servicios_proveedor?: ServicioProveedor[];
}

export interface ServicioProveedor {
  id_servicio_proveedor: number;
  id_usuario: string;
  id_servicio: number;
  precio_estimado?: number;
  moneda: string;
  unidad_medida?: 'hora' | 'm2' | 'm3' | 'boca' | 'sitio' | 'dia' | 'semana' | 'mes';
  descripcion_personalizada?: string;
  disponible: boolean;
  servicio?: Servicio;
  usuario?: Partial<Usuario>;
  proveedor?: Partial<Usuario>;
}

export interface PerfilProveedor {
  id_perfil_proveedor: number;
  id_usuario: string;
  rubro_principal?: string;
  descripcion?: string;
  sitio_web?: string;
  sello_verificado: boolean;
  calificacion_promedio?: number;
  cantidad_valoraciones: number;
  proveedor_destacado: boolean;
  tasa_respuesta?: number;
  tasa_cumplimiento?: number;
  antiguedad_meses: number;
}

export interface Transaccion {
  id_transaccion: string;
  id_cliente: string;
  id_proveedor: string;
  id_servicio: number;
  descripcion?: string;
  monto_acordado: number;
  moneda: string;
  comision_porcentaje: number;
  comision_monto: number;
  estado: string;
  tipo_transaccion: 'servicio' | 'producto';
  fecha_creacion: string;
  cliente?: Partial<Usuario>;
  proveedor?: Partial<Usuario>;
  servicio?: Servicio;
  fecha_fin_servicio?: string | null;
  fecha_limite_conformidad?: string | null;
  fecha_conformidad?: string | null;
  conformidad_porcentaje?: number | null;
  fecha_liberacion_programada?: string | null;
  fecha_liberacion?: string | null;
  monto_liberado?: number | null;
  fondos_retenidos?: boolean;
  fecha_inicio_servicio_cliente?: string | null;
  fecha_inicio_servicio_proveedor?: string | null;
  fecha_inicio_servicio_at?: string | null;
  fecha_liberacion_anticipada_at?: string | null;
  fecha_fin_estimada?: string | null;
  tipo_servicio?: 'rapido' | 'max';
  hitos?: HitoCuota[];
}

export interface HitoCuota {
  id_hito: number;
  id_transaccion?: string;
  numero_hito: number;
  descripcion?: string | null;
  monto: number;
  estado: string;
  fecha_limite?: string | null;
  fecha_conformidad?: string | null;
  fecha_liberacion?: string | null;
  monto_liberado?: number | null;
  monto_anticipo?: number | null;
  comision_anticipo?: number | null;
  fecha_anticipo?: string | null;
  pagado?: boolean;
  estado_pago?: string | null;
}

export interface EstadoInicioServicio {
  fecha_inicio_servicio_cliente: string | null;
  fecha_inicio_servicio_proveedor: string | null;
  fecha_inicio_servicio_at: string | null;
  fecha_liberacion_anticipada_estimada: string | null;
}

export interface Contrato {
  id_contrato: string;
  id_transaccion: string;
  tipo_contrato: string;
  incluye_iva: boolean;
  url_pdf_borrador?: string;
  url_pdf_firmado?: string;
  hash_documento?: string;
  estado: 'borrador' | 'pendiente_firma' | 'firmado' | 'cancelado';
  fecha_generacion: string;
  fecha_firma_cliente?: string;
  fecha_firma_proveedor?: string;
  transaccion?: Transaccion;
  firmas?: FirmaDigital[];
}

export interface FirmaDigital {
  id_firma: string;
  id_contrato: string;
  id_usuario: string;
  proveedor_firma: string;
  fecha_firma: string;
  ip_firma?: string;
  hash_documento?: string;
  certificado_url?: string;
  estado: 'exitosa' | 'fallida' | 'pendiente';
}

export interface Valoracion {
  id_valoracion: number;
  id_transaccion: string;
  id_evaluador: string;
  id_evaluado: string;
  tipo_evaluador: 'cliente' | 'proveedor';
  puntuacion: number;
  comentario?: string;
  fecha_valoracion: string;
  estado: string;
}

export interface Reclamo {
  id_reclamo: string;
  id_transaccion: string;
  id_reclamante: string;
  id_reclamado: string;
  tipo_reclamo: string;
  descripcion: string;
  fecha_incidente: string;
  estado: string;
  fecha_apertura: string;
  fecha_cierre?: string;
  motivo_cierre?: string | null;
  id_acuerdo_confirmado_por?: string | null;
  fecha_limite_contestacion?: string;
  fecha_limite_apelacion?: string;
  prorroga_solicitada: boolean;
  mediacion_voluntaria_ofrecida: boolean;
  reclamante?: Partial<Usuario>;
  reclamado?: Partial<Usuario>;
  transaccion?: Transaccion;
  contestacion?: ContestacionReclamo;
  mediacion?: Mediacion;
  documentos?: DocumentoReclamo[];
  solicitudes_info?: SolicitudInfoReclamo[];
}

export interface SolicitudInfoReclamo {
  id_solicitud: number;
  id_reclamo: string;
  id_destinatario: string;
  pregunta: string;
  fecha_solicitud: string;
  fecha_limite: string;
  estado: 'pendiente' | 'respondida';
  respuesta?: string | null;
  fecha_respuesta?: string | null;
  destinatario?: Partial<Usuario>;
}

export interface ContestacionReclamo {
  id_contestacion: number;
  id_reclamo: string;
  id_contestante: string;
  descripcion: string;
  fecha_contestacion: string;
  prorroga_solicitada: boolean;
  contestante?: Partial<Usuario>;
}

export interface DocumentoReclamo {
  id_documento: number;
  id_reclamo: string;
  nombre_archivo: string;
  url_archivo: string;
  tipo_archivo?: string;
  tamano_bytes: number;
  fecha_subida: string;
}

export interface Mediacion {
  id_mediacion: string;
  id_reclamo: string;
  id_mediador?: string;
  estado: string;
  fecha_asignacion: string;
  fecha_resolucion?: string;
  audiencia_virtual: boolean;
  fecha_audiencia?: string;
  duracion_audiencia_minutos?: number;
  acta_audiencia_url?: string;
  fecha_limite_resolucion?: string;
  prorroga_solicitada: boolean;
  mediacion_voluntaria_ofrecida: boolean;
  reclamo?: Reclamo;
  mediador?: Partial<Usuario>;
  resolucion?: ResolucionMediacion;
  sanciones?: Sancion[];
}

export interface ResolucionMediacion {
  id_resolucion: number;
  id_mediacion: string;
  tipo_resolucion: string;
  fundamentos: string;
  plazo_cumplimiento_dias: number;
  fecha_emision: string;
  fecha_seguimiento?: string | null;
  notificado_incumplimiento?: boolean;
  estado: string;
  apelaciones?: ApelacionMediacion[];
}

export interface ApelacionMediacion {
  id_apelacion: number;
  id_resolucion: number;
  id_apelante: string;
  motivo: string;
  estado: string;
  id_mediador_supervisor?: string;
  fecha_apelacion: string;
  fecha_resolucion?: string;
  resolucion_final?: string;
  apelante?: Partial<Usuario>;
  mediador_supervisor?: Partial<Usuario>;
}

export interface Sancion {
  id_sancion: number;
  id_usuario: string;
  id_mediacion?: string;
  tipo_sancion: string;
  descripcion: string;
  fecha_inicio: string;
  fecha_fin?: string;
  activa: boolean;
  id_aplicador: string;
  usuario?: Partial<Usuario>;
  aplicador?: Partial<Usuario>;
}

export interface Reembolso {
  id_reembolso: number;
  id_transaccion: string;
  id_solicitante: string;
  monto_solicitado: number;
  monto_aprobado?: number;
  motivo: string;
  estado: string;
  fecha_solicitud: string;
  fecha_resolucion?: string;
  id_resolutor?: string;
}

export interface Ticket {
  id_ticket: string;
  id_usuario: string;
  asunto: string;
  descripcion: string;
  nivel: string;
  canal: string;
  estado: string;
  prioridad: string;
  fecha_creacion: string;
  numero_seguimiento?: string;
}

export interface Faq {
  id_faq: number;
  categoria: string;
  pregunta: string;
  respuesta: string;
  orden: number;
  activo: boolean;
  veces_consultado: number;
}

export interface Notificacion {
  id_notificacion: string;
  id_usuario: string;
  id_ticket?: string;
  id_canal?: number;
  tipo: string;
  evento: string;
  titulo: string;
  mensaje: string;
  canal: string;
  leida: boolean;
  fecha_envio: string;
  fecha_lectura?: string;
}

export interface PreferenciaNotificacion {
  id_preferencia: string;
  id_usuario: string;
  tipo_notificacion: string;
  canal_preferido: string;
  habilitada: boolean;
  frecuencia_resumen: string;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface CreateReclamoDto {
  id_transaccion: string;
  id_reclamante: string;
  id_reclamado: string;
  tipo_reclamo: string;
  descripcion: string;
  fecha_incidente: string;
}

export interface ContestarReclamoDto {
  id_contestante: string;
  descripcion: string;
}

export interface IniciarMediacionDto {
  id_mediador: string;
  audiencia_virtual?: boolean;
  fecha_audiencia?: string;
}

export interface ResolverMediacionDto {
  tipo_resolucion: string;
  fundamentos?: string;
  acta_audiencia_url?: string;
  plazo_cumplimiento_dias?: number;
}

export interface AgregarDocumentoDto {
  nombre_archivo: string;
  url_archivo: string;
  tipo_archivo?: string;
  tamano_bytes: number;
}

export interface AsignarMediadorDto {
  id_mediador: string;
}

export interface ConvocarAudienciaDto {
  fecha_audiencia: string;
  audiencia_virtual?: boolean;
  duracion_audiencia_minutos?: number;
}

export interface CrearApelacionDto {
  id_resolucion: number;
  id_apelante: string;
  motivo: string;
}

export interface ResolverApelacionDto {
  id_mediador_supervisor: string;
  resolucion_final: string;
}

export interface CrearSancionDto {
  id_usuario: string;
  id_mediacion?: string;
  tipo_sancion: string;
  descripcion: string;
  fecha_fin?: string;
  id_aplicador?: string;
}

export type SlaNivel = 'nivel_1' | 'nivel_2' | 'nivel_3' | 'nivel_4' | 'nivel_5';

export type SlaCanal = 'whatsapp' | 'email' | 'telefono' | 'centro_ayuda' | 'redes_sociales' | 'formulario';

export interface SlaConfig {
  nivel: SlaNivel;
  nombre: string;
  descripcion: string;
  tiempo_primera_respuesta_min: number;
  tiempo_resolucion_min: number;
  canales_recomendados: SlaCanal[];
}

export interface SlaTracking {
  id_ticket: string;
  nivel: SlaNivel;
  canal: SlaCanal;
  fecha_creacion: string;
  fecha_primera_respuesta?: string;
  fecha_resolucion?: string;
  estado_sla: 'cumplido' | 'en_riesgo' | 'vencido' | 'pendiente';
  tiempo_limite_primera_respuesta: string;
  tiempo_limite_resolucion: string;
}

export interface Feriado {
  id_feriado: number;
  fecha: string;
  nombre: string;
  repetir_anualmente: boolean;
  fecha_creacion: string;
}

export interface Tutorial {
  id_tutorial: number;
  categoria: string;
  titulo: string;
  descripcion: string;
  url_video?: string | null;
  url_thumbnail?: string | null;
  duracion_segundos?: number | null;
  tags?: string[] | null;
  orden: number;
  activo: boolean;
  veces_visto: number;
  tipo_contenido: string;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface CreateTutorialDto {
  categoria: string;
  titulo: string;
  descripcion: string;
  url_video?: string;
  url_thumbnail?: string;
  duracion_segundos?: number;
  tags?: string[];
  orden?: number;
  tipo_contenido?: string;
  activo?: boolean;
}

export interface PlantillaNotificacion {
  id_plantilla: number;
  evento: string;
  asunto: string;
  cuerpo_html: string;
  cuerpo_texto?: string | null;
  variables_disponibles?: string[] | null;
  canal: string;
  idioma: string;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion?: string | null;
}

export interface CreatePlantillaDto {
  evento: string;
  asunto: string;
  cuerpo_html: string;
  cuerpo_texto?: string;
  variables_disponibles?: string[];
  canal?: string;
  idioma?: string;
  activo?: boolean;
}

export interface PreviewPlantilla {
  asunto: string;
  cuerpo_html: string;
  cuerpo_texto: string;
}

export interface MetricaAtencion {
  periodo: string;
  tpr_whatsapp_min: number;
  tpr_email_min: number;
  tr_whatsapp_min: number;
  tr_email_min: number;
  csat: number;
  nps: number;
  fcr_porcentaje: number;
  uso_centro_ayuda_porcentaje: number;
  derivacion_chatbot_porcentaje: number;
  espera_telefono_min: number;
  tickets_por_agente_simple: number;
  tickets_por_agente_complejo: number;
}

export interface MetricaAgente {
  id_agente: string;
  nombre: string;
  email: string;
  tickets_resueltos: number;
  tiempo_promedio_respuesta_min: number;
  tiempo_promedio_resolucion_min: number;
  csat_promedio: number;
  activo: boolean;
}

export interface EncuestaSatisfaccion {
  id_encuesta: number;
  id_ticket: string;
  id_usuario: string;
  puntuacion: number;
  comentario?: string;
  fecha_encuesta: string;
  tipo: 'post_ticket' | 'post_reclamo' | 'post_mediacion';
}

export interface ChatbotMensaje {
  id_mensaje: number;
  sessionId: string;
  remitente: 'usuario' | 'bot';
  contenido: string;
  fecha: string;
}

export interface FeedbackAyuda {
  id_feedback: number;
  id_faq: number;
  id_usuario: string;
  util: boolean;
  comentario?: string;
  fecha: string;
}

export interface ReporteTrimestral {
  id_reporte: number;
  periodo: string;
  fecha_generacion: string;
  metricas: MetricaAtencion;
  temas_frecuentes: { tema: string; cantidad: number }[];
  areas_mejora: string[];
}

export interface AgenteSoporte {
  id_agente: string;
  id_usuario: string;
  nivel: number;
  especialidades: string[];
  tickets_asignados: number;
  max_tickets: number;
  activo: boolean;
  usuario?: Partial<Usuario>;
}

export interface AsignacionTicket {
  id_asignacion: number;
  id_ticket: string;
  id_agente: string;
  fecha_asignacion: string;
  agente?: AgenteSoporte;
}

export interface Escalamiento {
  id_escalamiento: number;
  id_ticket: string;
  nivel_anterior: SlaNivel;
  nivel_nuevo: SlaNivel;
  motivo: string;
  fecha: string;
  id_agente_origen?: string;
  id_agente_destino?: string;
}

export interface Promocion {
  id_promocion: number;
  titulo: string;
  descripcion: string;
  precio: number;
  moneda: string;
  imagen_url: string;
  enlace?: string;
  activa: boolean;
  orden: number;
  fecha_inicio: string;
  fecha_fin?: string;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface CreatePromocionDto {
  titulo: string;
  descripcion: string;
  precio: number;
  moneda?: string;
  imagen_url: string;
  enlace?: string;
  activa?: boolean;
  orden?: number;
  fecha_inicio: string;
  fecha_fin?: string;
}

export interface UpdatePromocionDto {
  titulo?: string;
  descripcion?: string;
  precio?: number;
  moneda?: string;
  imagen_url?: string;
  enlace?: string;
  activa?: boolean;
  orden?: number;
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface EstadoMercadoPagoProveedor {
  conectado: boolean;
  mp_user_id: string | null;
  mp_scopes: string | null;
  mp_token_expires_at: string | null;
  marketplace_habilitado: boolean;
  token_valido: boolean | null;
  ultimo_error_token: string | null;
}

export interface ConexionMercadoPago {
  url: string;
  state: string;
}

export interface ResultadoCallbackMercadoPago {
  ok: boolean;
  mp_user_id: string | null;
}

export type EstadoCronRetencionMp =
  | 'a_la_espera_de_entrega'
  | 'en_plazo'
  | 'pendiente_de_captura'
  | 'captura_encolada'
  | 'capturado';

export interface RetencionDashboardMp {
  id_pago: string;
  monto: number;
  mp_status: string;
  entrega_proveedor_at: string | null;
  liberacion_estimada: string | null;
  minutos_habiles_restantes: number | null;
  estado_cron: EstadoCronRetencionMp;
}

export type TipoAlertaDashboardMp =
  | 'token_invalido'
  | 'marketplace_deshabilitado'
  | 'captura_demorada'
  | 'operacion_fallida';

export interface AlertaDashboardMp {
  tipo: TipoAlertaDashboardMp;
  mensaje: string;
}

export interface DashboardMercadoPagoProveedor {
  generado_en: string;
  pagos_en_curso: {
    autorizados: number;
    retenidos: number;
    capturados: number;
    cancelados: number;
    auto_capturas_programadas: number;
  };
  retenciones: RetencionDashboardMp[];
  alertas: AlertaDashboardMp[];
}

export interface AlertaCuentaMercadoPago {
  id_usuario: string;
  mp_user_id: string | null;
  email: string | null;
  nombre: string | null;
  marketplace_habilitado: boolean;
}

export interface AlertaInicioServicio {
  id_transaccion: string;
  detalle: string;
}

export interface MetricasInicioServicio {
  generado_en: string;
  inicio_servicio: {
    solo_notificacion: number;
    ambas_notificaciones: number;
    inicio_forzado: number;
    tiempo_promedio_entre_notificaciones_horas: number | null;
  };
  anticipo: {
    liberados: number;
    pendientes: number;
    no_aplicables: number;
    monto_bruto_total: number;
    monto_neto_total: number;
    monto_descontado_en_liberaciones: number;
  };
  cron: {
    ultima_ejecucion: string;
    proxima_ejecucion: string;
    candidatas: number;
    liberadas: number;
    excluidas_hitos: number;
    excluidas_retencion: number;
  };
  alertas: {
    solo_notificacion_72h: AlertaInicioServicio[];
    demorados_por_horario: AlertaInicioServicio[];
    inconsistencias: AlertaInicioServicio[];
  };
  salud: 'saludable' | 'atencion' | 'critico';
}

export interface SerieDiariaPagoMp {
  fecha: string;
  creados: number;
  capturados: number;
  cancelados: number;
  capturas_solicitadas: number;
}

export interface MetricasMercadoPago {
  generado_en: string;
  cuentas: {
    total: number;
    conectadas: number;
    habilitadas_marketplace: number;
    token_invalido: number;
  };
  pagos: {
    por_mp_status: Record<string, number>;
    capturados: number;
    cancelados: number;
    capturas_solicitadas: number;
    auto_capturas_disparadas: number;
    serie_diaria: {
      desde: string;
      hasta: string;
      dias: SerieDiariaPagoMp[];
    };
  };
  fallas_token: {
    ultimas_24h: number;
    ultimos_30d: number;
    por_tipo: Record<string, number>;
    rango?: {
      desde: string;
      hasta: string;
      total: number;
      por_tipo: Record<string, number>;
    };
  };
  alertas: {
    token_invalido: AlertaCuentaMercadoPago[];
    sin_refresh_token: AlertaCuentaMercadoPago[];
    habilitado_token_roto: AlertaCuentaMercadoPago[];
  };
}

export interface CanalComunicacion {
  id_canal: number;
  id_transaccion: string | null;
  id_contrato?: string | null;
  estado_contrato?: string | null;
  id_cliente: string;
  id_proveedor: string;
  tipo_canal: 'transaccion' | 'consulta';
  estado: string;
  fecha_creacion: string;
  id_servicio?: number | null;
  presupuesto_monto?: string | null;
  presupuesto_moneda?: string | null;
  presupuesto_unidad?: string | null;
  presupuesto_descripcion?: string | null;
  presupuesto_enviado_en?: string | null;
  presupuesto_enviado_por?: string | null;
  presupuesto_aceptado_en?: string | null;
  presupuesto_ajuste?: boolean;
  presupuesto_numero_cuotas?: number | null;
  servicio?: { id_servicio: number; nombre?: string } | null;
  valor_publicado?: {
    monto: number;
    moneda: string;
    unidad?: string | null;
  } | null;
  ultimo_mensaje?: MensajePrivado | null;
  mensajes_sin_leer?: number;
  transaccion?: Transaccion | null;
  cliente?: Partial<Usuario>;
  proveedor?: Partial<Usuario>;
}

export interface Presupuesto {
  id_presupuesto: number;
  id_canal: number;
  monto: string;
  moneda: string;
  unidad?: string | null;
  descripcion?: string | null;
  enviado_en: string;
  enviado_por: string;
  aceptado_en?: string | null;
  id_transaccion?: string | null;
}

export interface MensajePrivado {
  id_mensaje: number;
  id_canal: number;
  id_emisor: string;
  emisor?: { nombre?: string; apellido?: string };
  contenido: string;
  leido: boolean;
  fecha_lectura: string | null;
  fecha_envio: string;
}
