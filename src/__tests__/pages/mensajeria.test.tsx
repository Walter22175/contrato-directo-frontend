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
      mensajes_sin_leer: 0,
      ultimo_mensaje: { fecha_envio: hace100Dias, id_emisor: 'test-user-id' },
    });
    const mensajes = [
      { id_mensaje: 11, id_canal: 1, id_emisor: 'test-user-id', contenido: 'Mensaje propio leído', leido: true, fecha_envio: reciente },
      { id_mensaje: 12, id_canal: 1, id_emisor: 'test-user-id', contenido: 'Mensaje propio pendiente', leido: false, fecha_envio: reciente },
      { id_mensaje: 13, id_canal: 1, id_emisor: 'proveedor-1', contenido: 'Respuesta ajena', leido: false, fecha_envio: reciente },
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
    expect(screen.getAllByText('Consulta de presupuesto').length).toBeGreaterThanOrEqual(2);
  });
});
