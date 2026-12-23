/**
 * @jest-environment jsdom
 */
import './setup';
import { render, screen, act, fireEvent } from '@testing-library/react';
import api from '@/lib/api';
import MensajeriaPage from '@/app/mensajeria/page';
import { useNotificationStore } from '@/store/notifications';

const reciente = new Date().toISOString();
const hace100Dias = new Date(Date.now() - 100 * 86_400_000).toISOString();

const baseCanal = (id: number, extra: Record<string, unknown> = {}) => ({
  id_canal: id,
  id_transaccion: null,
  id_cliente: 'test-user-id',
  id_proveedor: `proveedor-${id}`,
  tipo_canal: 'consulta',
  estado: 'activo',
  fecha_creacion: reciente,
  cliente: { id_usuario: 'test-user-id', nombre: 'Ana', apellido: 'Lopez' },
  proveedor: { id_usuario: `proveedor-${id}`, nombre: `Contacto${id}`, apellido: 'Prueba' },
  ...extra,
});

const mockearCanales = (canales: unknown[]) => {
  (api.get as jest.Mock).mockImplementation((url: string) => {
    if (url === '/mensajeria/canales') {
      return Promise.resolve({
        data: {
          statusCode: 200,
          timestamp: '',
          data: { data: canales, meta: { total: canales.length } },
        },
      });
    }
    return Promise.resolve({
      data: { statusCode: 200, timestamp: '', data: { data: [], meta: { total: 0 } } },
    });
  });
};

const filaDe = (nombre: string) =>
  screen.getAllByText(nombre)[0].closest('button') as HTMLElement;

describe('MensajeriaPage (resaltado de mensajes sin leer)', () => {
  beforeEach(() => {
    localStorage.setItem('access_token', 'test-access-token');
    mockearCanales([]);
  });

  afterEach(async () => {
    localStorage.removeItem('access_token');
    await act(async () => {
      useNotificationStore.setState({ notificaciones: [], noLeidas: 0, isLoading: false });
    });
    jest.clearAllMocks();
  });

  it('resalta con color de bisel las conversaciones con mensajes sin leer', async () => {
    mockearCanales([
      baseCanal(1, { mensajes_sin_leer: 3, ultimo_mensaje: { fecha_envio: reciente } }),
      baseCanal(2, { mensajes_sin_leer: 0, ultimo_mensaje: { fecha_envio: reciente } }),
    ]);

    await act(async () => {
      render(<MensajeriaPage />);
    });

    const sinLeer = filaDe('Contacto1 Prueba');
    const sinMensajes = filaDe('Contacto2 Prueba');

    expect(sinLeer).toHaveClass('bg-emerald-500/20');
    expect(sinLeer).toHaveClass('border-emerald-400');
    expect(sinMensajes).toHaveClass('bg-slate-800/50');
    expect(sinMensajes).not.toHaveClass('border-emerald-400');
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('mantiene el resaltado al leer y cambiar de conversación', async () => {
    mockearCanales([
      baseCanal(1, { mensajes_sin_leer: 2, ultimo_mensaje: { fecha_envio: reciente } }),
      baseCanal(2, { mensajes_sin_leer: 0, ultimo_mensaje: { fecha_envio: reciente } }),
    ]);

    await act(async () => {
      render(<MensajeriaPage />);
    });

    await act(async () => {
      fireEvent.click(filaDe('Contacto1 Prueba'));
    });
    // Al abrir se limpia el contador, pero el resaltado de la sesión permanece.
    expect(filaDe('Contacto1 Prueba')).toHaveClass('bg-cyan-500/15');

    await act(async () => {
      fireEvent.click(filaDe('Contacto2 Prueba'));
    });

    expect(filaDe('Contacto1 Prueba')).toHaveClass('bg-emerald-500/20');
    expect(screen.queryByText('2')).not.toBeInTheDocument();
  });

  it('no resalta conversaciones cuyo último mensaje tiene más de 90 días', async () => {
    mockearCanales([
      baseCanal(1, { mensajes_sin_leer: 1, ultimo_mensaje: { fecha_envio: hace100Dias } }),
    ]);

    await act(async () => {
      render(<MensajeriaPage />);
    });

    const fila = filaDe('Contacto1 Prueba');
    expect(fila).not.toHaveClass('border-emerald-400');
    expect(fila).toHaveClass('bg-slate-800/50');
  });

  it('resalta un mensaje nuevo que llegó durante la sesión aunque ya esté leído', async () => {
    // Llega después del montaje (t0) y de un emisor distinto: aunque
    // mensajes_sin_leer sea 0, la fila debe resaltarse mientras la página siga abierta.
    const llegoAhora = new Date(Date.now() + 5000).toISOString();
    mockearCanales([
      baseCanal(1, {
        mensajes_sin_leer: 0,
        ultimo_mensaje: { fecha_envio: llegoAhora, id_emisor: 'otro-usuario' },
      }),
      baseCanal(2, { mensajes_sin_leer: 0, ultimo_mensaje: { fecha_envio: hace100Dias } }),
    ]);

    await act(async () => {
      render(<MensajeriaPage />);
    });

    const filaNueva = filaDe('Contacto1 Prueba');
    expect(filaNueva).toHaveClass('border-emerald-400');
    expect(filaNueva).toHaveClass('nuevo-flash');

    const filaVieja = filaDe('Contacto2 Prueba');
    expect(filaVieja).not.toHaveClass('border-emerald-400');
  });

  it('resalta la fila cuando el mensaje llega con la página ya abierta', async () => {
    // Estado inicial: canal sin mensajes nuevos (último mensaje viejo, leído).
    let canalesResp: unknown[] = [
      baseCanal(1, { mensajes_sin_leer: 0, ultimo_mensaje: { fecha_envio: hace100Dias, id_emisor: 'otro-usuario' } }),
    ];
    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve({
          data: {
            statusCode: 200,
            timestamp: '',
            data: { data: canalesResp, meta: { total: canalesResp.length } },
          },
        });
      }
      return Promise.resolve({
        data: { statusCode: 200, timestamp: '', data: { data: [], meta: { total: 0 } } },
      });
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });

    const fila = filaDe('Contacto1 Prueba');
    expect(fila).not.toHaveClass('border-emerald-400');

    // Llega un mensaje nuevo: el backend ya reporta sin leer y fecha reciente.
    canalesResp = [
      baseCanal(1, { mensajes_sin_leer: 1, ultimo_mensaje: { fecha_envio: new Date().toISOString(), id_emisor: 'otro-usuario' } }),
    ];
    await act(async () => {
      useNotificationStore.getState().addNotificacion({
        id_notificacion: 'notif-nueva-1',
        id_usuario: 'test-user-id',
        tipo: 'mensaje',
        evento: 'nuevo_mensaje',
        titulo: 'Nuevo mensaje',
        mensaje: 'Presupuesto disponible',
        canal: 'interno',
        leida: false,
        fecha_envio: new Date().toISOString(),
      });
    });

    const filaActualizada = filaDe('Contacto1 Prueba');
    expect(filaActualizada).toHaveClass('border-emerald-400');
    expect(filaActualizada).toHaveClass('nuevo-flash');
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('muestra "Enviado" y "Visto" en los mensajes propios según su estado de lectura', async () => {
    const canal = baseCanal(1, {
      tipo_canal: 'transaccion',
      id_transaccion: 'tx-1',
      mensajes_sin_leer: 0,
      ultimo_mensaje: { fecha_envio: hace100Dias, id_emisor: 'test-user-id' },
    });
    const mensajes = [
      { id_mensaje: 11, id_canal: 1, id_emisor: 'test-user-id', contenido: 'Mensaje propio leído', leido: true, fecha_envio: reciente },
      { id_mensaje: 12, id_canal: 1, id_emisor: 'test-user-id', contenido: 'Mensaje propio pendiente', leido: false, fecha_envio: reciente },
      { id_mensaje: 13, id_canal: 1, id_emisor: 'proveedor-1', emisor: { nombre: 'Carlos', apellido: 'Perez' }, contenido: 'Respuesta ajena', leido: false, fecha_envio: reciente },
    ];
    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve({
          data: { statusCode: 200, timestamp: '', data: { data: [canal], meta: { total: 1 } } },
        });
      }
      if (url === '/mensajeria/canales/1/mensajes') {
        return Promise.resolve({
          data: { statusCode: 200, timestamp: '', data: { data: mensajes, meta: { total: mensajes.length } } },
        });
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: canal } });
      }
      return Promise.resolve({
        data: { statusCode: 200, timestamp: '', data: { data: [], meta: { total: 0 } } },
      });
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });

    await act(async () => {
      fireEvent.click(filaDe('Contacto1 Prueba'));
      await Promise.resolve();
    });

    expect(screen.getByText('Mensaje propio leído')).toBeInTheDocument();
    expect(screen.getByText('Mensaje propio pendiente')).toBeInTheDocument();
    expect(screen.getByText('Respuesta ajena')).toBeInTheDocument();

    // El estado de lectura solo se muestra en mensajes enviados por mí.
    expect(screen.getAllByText('Visto')).toHaveLength(1);
    expect(screen.getAllByText('Enviado')).toHaveLength(1);

    // Cada globo identifica al hablante y si el mensaje fue enviado o recibido.
    expect(
      screen.getAllByTestId('mensaje-remitente').map((el) => el.textContent)
    ).toEqual(['Vos', 'Vos', 'Carlos Perez']);
    expect(
      screen.getAllByTestId('mensaje-rol').map((el) => el.textContent)
    ).toEqual(['Cliente', 'Cliente', 'Proveedor']);
    expect(
      screen.getAllByTestId('mensaje-direccion').map((el) => el.textContent?.trim())
    ).toEqual(['Enviaste', 'Enviaste', 'Recibiste']);
  });

  it('agrupa en un solo contenedor los chats con el mismo usuario', async () => {
    const proveedor = { id_usuario: 'proveedor-9', nombre: 'Mismo', apellido: 'Proveedor' };
    mockearCanales([
      baseCanal(1, {
        id_proveedor: 'proveedor-9',
        proveedor,
        mensajes_sin_leer: 2,
        ultimo_mensaje: { fecha_envio: reciente, id_emisor: 'proveedor-9' },
      }),
      baseCanal(2, {
        id_proveedor: 'proveedor-9',
        proveedor,
        mensajes_sin_leer: 1,
        ultimo_mensaje: { fecha_envio: reciente, id_emisor: 'proveedor-9' },
      }),
    ]);

    await act(async () => {
      render(<MensajeriaPage />);
    });

    // Un solo contenedor con el nombre, resaltado y con el contador sumado.
    expect(screen.getAllByText('Mismo Proveedor')).toHaveLength(1);
    const fila = filaDe('Mismo Proveedor');
    expect(fila).toHaveClass('border-emerald-400');
    expect(fila).toHaveTextContent('3');
    expect(fila).toHaveTextContent('2 conversaciones');

    // Al hacer clic se despliegan todas las conversaciones de esa persona.
    await act(async () => {
      fireEvent.click(fila);
    });
    expect(screen.getAllByText(/Consulta de presupuesto/).length).toBeGreaterThanOrEqual(2);
  });

  it('muestra el nombre del servicio en la conversación con color propio', async () => {
    mockearCanales([
      baseCanal(1, { servicio: { id_servicio: 3, nombre: 'Plomería' } }),
    ]);

    await act(async () => {
      render(<MensajeriaPage />);
    });

    expect(screen.getByText(/Consulta de presupuesto/)).toBeInTheDocument();
    expect(screen.getByText('Plomería')).toHaveClass('text-cyan-300');
  });

  it('muestra "Firmar y Enviar" y pide confirmación al proveedor cuando supera el tope Express', async () => {
    const canal = baseCanal(1, {
      id_cliente: 'cliente-2',
      id_proveedor: 'test-user-id',
      cliente: { id_usuario: 'cliente-2', nombre: 'Cliente', apellido: 'Dos' },
      proveedor: { id_usuario: 'test-user-id', nombre: 'Test', apellido: 'User' },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      return Promise.resolve(respuesta({}));
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Cliente Dos'));
      await Promise.resolve();
    });

    const inputMonto = screen.getByRole('spinbutton');
    await act(async () => {
      fireEvent.change(inputMonto, { target: { value: '250000' } });
    });

    const boton = screen.getByRole('button', { name: /Firmar y Enviar/i });
    expect(boton).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(boton);
    });
    expect(
      screen.getByRole('dialog', { name: 'Firmar y enviar presupuesto' }),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-accept'));
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith('/mensajeria/canales/1/presupuesto', {
      monto: 250000,
      moneda: 'ARS',
    });
  });

  it('permite al proveedor previsualizar el PDF del acuerdo antes de firmar', async () => {
    const canal = baseCanal(1, {
      id_cliente: 'cliente-2',
      id_proveedor: 'test-user-id',
      cliente: { id_usuario: 'cliente-2', nombre: 'Cliente', apellido: 'Dos' },
      proveedor: { id_usuario: 'test-user-id', nombre: 'Test', apellido: 'User' },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      return Promise.resolve(respuesta({}));
    });
    (api.post as jest.Mock).mockResolvedValue({
      data: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Cliente Dos'));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.change(screen.getByRole('spinbutton'), {
        target: { value: '250000' },
      });
    });

    const boton = screen.getByRole('button', { name: /Ver PDF del acuerdo/i });
    expect(boton).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(boton);
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith(
      '/mensajeria/canales/1/acuerdo-previsualizacion',
      { monto: 250000, moneda: 'ARS' },
      { responseType: 'blob' },
    );
  });

  it('mantiene "Enviar presupuesto" cuando el monto no supera el tope', async () => {
    const canal = baseCanal(1, {
      id_cliente: 'cliente-2',
      id_proveedor: 'test-user-id',
      cliente: { id_usuario: 'cliente-2', nombre: 'Cliente', apellido: 'Dos' },
      proveedor: { id_usuario: 'test-user-id', nombre: 'Test', apellido: 'User' },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      return Promise.resolve(respuesta({}));
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Cliente Dos'));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.change(screen.getByRole('spinbutton'), {
        target: { value: '150000' },
      });
    });

    expect(
      screen.getByRole('button', { name: /Enviar presupuesto/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Firmar y Enviar/i })).not.toBeInTheDocument();
  });

  it('permite firmar el acuerdo desde el chat cuando supera el tope Express', async () => {
    const contratoPendiente = {
      id_contrato: 'contrato-1',
      id_transaccion: 'tx-1',
      tipo_contrato: 'servicio',
      incluye_iva: false,
      estado: 'pendiente_firma',
      fecha_generacion: reciente,
      transaccion: {
        id_transaccion: 'tx-1',
        id_cliente: 'test-user-id',
        id_proveedor: 'proveedor-1',
        monto_acordado: 250000,
        moneda: 'ARS',
        comision_porcentaje: 8,
        comision_monto: 20000,
        estado: 'en_proceso',
        tipo_transaccion: 'servicio',
        fecha_creacion: reciente,
        servicio: { id_servicio: 3, nombre: 'Plomería' },
      },
      firmas: [],
    };
    let contratoActual: Record<string, unknown> = contratoPendiente;

    const canal = baseCanal(1, {
      presupuesto_monto: '250000.00',
      presupuesto_moneda: 'ARS',
      presupuesto_enviado_en: reciente,
      servicio: { id_servicio: 3, nombre: 'Plomería' },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      if (url === '/contratos') {
        return Promise.resolve(respuesta({ data: [contratoActual], meta: { total: 1 } }));
      }
      return Promise.resolve(respuesta({}));
    });

    (api.post as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales/1/transaccion') {
        return Promise.resolve(respuesta({ id_transaccion: 'tx-1', id_contrato: 'contrato-1' }));
      }
      if (url === '/contratos/contrato-1/firmar') {
        contratoActual = {
          ...contratoPendiente,
          firmas: [
            {
              id_firma: 'firma-1',
              id_contrato: 'contrato-1',
              id_usuario: 'test-user-id',
              proveedor_firma: 'docusign',
              fecha_firma: reciente,
              estado: 'exitosa',
            },
          ],
        };
        return Promise.resolve(respuesta({}));
      }
      return Promise.resolve(respuesta({}));
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Contacto1 Prueba'));
      await Promise.resolve();
    });

    const botonFirmarPagar = screen.getByRole('button', { name: /Firmar y Pagar/i });
    expect(botonFirmarPagar).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(botonFirmarPagar);
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith(
      '/mensajeria/canales/1/transaccion',
      {},
    );
    expect(screen.getByRole('dialog', { name: 'Acuerdo digital' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Firmar acuerdo/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-accept'));
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith('/contratos/contrato-1/firmar', {
      proveedor_firma: 'docusign',
    });
    expect(
      screen.getByText(/Firmaste el acuerdo\. Esperando la firma del proveedor/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver detalle/i })).toHaveAttribute(
      'href',
      '/dashboard/contratos/contrato-1',
    );
    expect(
      screen.getByRole('button', { name: /Ver PDF Borrador/i }),
    ).toBeInTheDocument();
  });

  it('muestra Ver detalle y Ver PDF al proveedor de un Servicio Max', async () => {
    const contrato = {
      id_contrato: 'contrato-prov',
      id_transaccion: 'tx-prov',
      tipo_contrato: 'servicio',
      incluye_iva: false,
      estado: 'pendiente_firma',
      fecha_generacion: reciente,
      url_pdf_borrador: 'https://viejo.example/contrato.pdf',
      firmas: [
        {
          id_firma: 'firma-prov',
          id_contrato: 'contrato-prov',
          id_usuario: 'test-user-id',
          proveedor_firma: 'docusign',
          fecha_firma: reciente,
          estado: 'exitosa',
        },
      ],
    };
    const canal = baseCanal(1, {
      id_cliente: 'cliente-2',
      id_proveedor: 'test-user-id',
      cliente: { id_usuario: 'cliente-2', nombre: 'Cliente', apellido: 'Dos' },
      proveedor: { id_usuario: 'test-user-id', nombre: 'Test', apellido: 'User' },
      id_transaccion: 'tx-prov',
      presupuesto_monto: '250000.00',
      presupuesto_moneda: 'ARS',
      presupuesto_enviado_en: reciente,
      servicio: { id_servicio: 3, nombre: 'Plomería' },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      if (url === '/contratos') {
        return Promise.resolve(respuesta({ data: [contrato], meta: { total: 1 } }));
      }
      return Promise.resolve(respuesta({}));
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Cliente Dos'));
      await Promise.resolve();
    });

    expect(await screen.findByRole('link', { name: /Ver detalle/i })).toHaveAttribute(
      'href',
      '/dashboard/contratos/contrato-prov',
    );
    expect(
      screen.getByRole('button', { name: /Ver PDF Borrador/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ya firmaste el contrato\. Falta la firma del cliente/i),
    ).toBeInTheDocument();
  });

  it('permite cancelar la operación antes del pago desde el chat', async () => {
    const contrato = {
      id_contrato: 'contrato-cancel',
      id_transaccion: 'tx-cancel',
      tipo_contrato: 'servicio',
      incluye_iva: false,
      estado: 'pendiente_firma',
      fecha_generacion: reciente,
      transaccion: {
        id_transaccion: 'tx-cancel',
        id_cliente: 'test-user-id',
        id_proveedor: 'proveedor-1',
        monto_acordado: 250000,
        moneda: 'ARS',
        estado: 'en_proceso',
        tipo_servicio: 'max',
        servicio: { id_servicio: 3, nombre: 'Plomería' },
      },
      firmas: [
        {
          id_firma: 'firma-prov',
          id_contrato: 'contrato-cancel',
          id_usuario: 'proveedor-1',
          proveedor_firma: 'docusign',
          fecha_firma: reciente,
          estado: 'exitosa',
        },
      ],
    };
    const canal = baseCanal(1, {
      id_transaccion: 'tx-cancel',
      presupuesto_monto: '250000.00',
      presupuesto_moneda: 'ARS',
      presupuesto_enviado_en: reciente,
      servicio: { id_servicio: 3, nombre: 'Plomería' },
      transaccion: {
        id_transaccion: 'tx-cancel',
        estado: 'en_proceso',
        monto_acordado: '250000.00',
        tipo_servicio: 'max',
      },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      if (url === '/contratos') {
        return Promise.resolve(respuesta({ data: [contrato], meta: { total: 1 } }));
      }
      return Promise.resolve(respuesta({}));
    });
    (api.post as jest.Mock).mockResolvedValue(respuesta({}));

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Contacto1 Prueba'));
      await Promise.resolve();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Cancelar operación/i }));
    });
    expect(screen.getByRole('dialog', { name: 'Cancelar operación' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Ya no necesito el servicio'));
      fireEvent.change(screen.getByLabelText(/Explicación/i), {
        target: { value: 'El proveedor y yo acordamos no continuar con el trabajo.' },
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-accept'));
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith(
      '/transacciones/tx-cancel/cancelar-operacion',
      {
        motivos: ['Ya no necesito el servicio'],
        explicacion: 'El proveedor y yo acordamos no continuar con el trabajo.',
      },
    );
  });

  it('regenera el PDF firmado en vez de abrir la URL almacenada', async () => {
    const contrato = {
      id_contrato: 'contrato-firmado',
      id_transaccion: 'tx-firmado',
      tipo_contrato: 'servicio',
      incluye_iva: false,
      estado: 'firmado',
      fecha_generacion: reciente,
      url_pdf_firmado: 'https://viejo.example/firmado-con-css.pdf',
      firmas: [
        {
          id_firma: 'firma-cliente',
          id_contrato: 'contrato-firmado',
          id_usuario: 'test-user-id',
          proveedor_firma: 'docusign',
          fecha_firma: reciente,
          estado: 'exitosa',
        },
      ],
    };
    const canal = baseCanal(1, {
      id_transaccion: 'tx-firmado',
      presupuesto_monto: '250000.00',
      presupuesto_moneda: 'ARS',
      presupuesto_enviado_en: reciente,
      servicio: { id_servicio: 3, nombre: 'Plomería' },
    });
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      if (url === '/contratos') {
        return Promise.resolve(respuesta({ data: [contrato], meta: { total: 1 } }));
      }
      if (url === '/contratos/contrato-firmado/pdf-firmado') {
        return Promise.resolve({ data: new Blob(['%PDF-1.7'], { type: 'application/pdf' }) });
      }
      return Promise.resolve(respuesta({}));
    });

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Contacto1 Prueba'));
      await Promise.resolve();
    });

    const boton = await screen.findByRole('button', { name: /Ver PDF Firmado/i });
    await act(async () => {
      fireEvent.click(boton);
      await Promise.resolve();
    });

    expect(api.get).toHaveBeenCalledWith('/contratos/contrato-firmado/pdf-firmado', {
      responseType: 'blob',
    });
  });

  it('permite al cliente cancelar una cuota no vencida desde el acuerdo', async () => {
    const futura = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const contrato = {
      id_contrato: 'contrato-1',
      id_transaccion: 'tx-1',
      tipo_contrato: 'servicio',
      incluye_iva: false,
      estado: 'firmado',
      fecha_generacion: reciente,
      firmas: [
        {
          id_firma: 'firma-cliente',
          id_contrato: 'contrato-1',
          id_usuario: 'test-user-id',
          proveedor_firma: 'docusign',
          fecha_firma: reciente,
          estado: 'exitosa',
        },
        {
          id_firma: 'firma-proveedor',
          id_contrato: 'contrato-1',
          id_usuario: 'proveedor-1',
          proveedor_firma: 'docusign',
          fecha_firma: reciente,
          estado: 'exitosa',
        },
      ],
    };
    const transaccion = {
      id_transaccion: 'tx-1',
      id_cliente: 'test-user-id',
      id_proveedor: 'proveedor-1',
      monto_acordado: 250000,
      moneda: 'ARS',
      comision_porcentaje: 8,
      comision_monto: 20000,
      estado: 'en_custodia',
      tipo_transaccion: 'servicio',
      fecha_creacion: reciente,
      servicio: { id_servicio: 3, nombre: 'Plomería' },
    };
    const canal = baseCanal(1, {
      id_transaccion: 'tx-1',
      transaccion,
      presupuesto_monto: '250000.00',
      presupuesto_moneda: 'ARS',
      presupuesto_enviado_en: reciente,
      servicio: { id_servicio: 3, nombre: 'Plomería' },
    });
    const hitos = [
      {
        id_hito: 101,
        id_transaccion: 'tx-1',
        numero_hito: 1,
        monto: 125000,
        estado: 'pendiente',
        fecha_limite: futura,
        pagado: false,
      },
      {
        id_hito: 102,
        id_transaccion: 'tx-1',
        numero_hito: 2,
        monto: 125000,
        estado: 'pendiente',
        fecha_limite: futura,
        pagado: false,
      },
    ];
    const respuesta = (payload: unknown) => ({
      data: { statusCode: 200, timestamp: '', data: payload },
    });

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve(respuesta({ data: [canal], meta: { total: 1 } }));
      }
      if (url === '/mensajeria/canales/1') {
        return Promise.resolve(respuesta(canal));
      }
      if (url === '/mensajeria/canales/1/mensajes' || url === '/mensajeria/canales/1/presupuestos') {
        return Promise.resolve(respuesta({ data: [], meta: { total: 0 } }));
      }
      if (url === '/contratos') {
        return Promise.resolve(respuesta({ data: [contrato], meta: { total: 1 } }));
      }
      if (url === '/hitos/transaccion/tx-1') {
        return Promise.resolve(respuesta(hitos));
      }
      return Promise.resolve(respuesta({}));
    });
    (api.post as jest.Mock).mockResolvedValue(respuesta({}));

    await act(async () => {
      render(<MensajeriaPage />);
    });
    await act(async () => {
      fireEvent.click(filaDe('Contacto1 Prueba'));
      await Promise.resolve();
    });

    expect(await screen.findByText('Cuotas del acuerdo')).toBeInTheDocument();

    const botonesCancelar = screen.getAllByRole('button', { name: /^Cancelar$/i });
    expect(botonesCancelar).toHaveLength(2);

    fireEvent.click(botonesCancelar[0]);
    expect(
      screen.getByRole('dialog', { name: 'Cancelar cuota #1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/también se cancelarán las cuotas posteriores: #2/i),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-accept'));
      await Promise.resolve();
    });

    expect(api.post).toHaveBeenCalledWith('/hitos/101/cancelar');
  });
});
