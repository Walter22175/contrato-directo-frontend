/**
 * @jest-environment jsdom
 */
import './setup';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import api from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import ContratoDetallePage from '@/app/dashboard/contratos/[id]/page-client';

const contratoPendiente = {
  id_contrato: 'uuid-test-12345678',
  id_transaccion: 'tx-1',
  tipo_contrato: 'servicio',
  incluye_iva: true,
  estado: 'pendiente_firma',
  fecha_generacion: '2026-01-01T00:00:00Z',
  hash_documento: 'abc123hashsha256',
  firmas: [],
};

function mockGetContrato(contrato: Record<string, unknown>) {
  (api.get as jest.Mock).mockImplementation(() =>
    Promise.resolve({
      data: { statusCode: 200, timestamp: '', data: contrato },
    }),
  );
}

describe('ContratoDetallePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('muestra el detalle del contrato con su hash', async () => {
    mockGetContrato(contratoPendiente);

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    expect(await screen.findByText('Contrato #uuid-tes')).toBeInTheDocument();
    expect(screen.getByText('pendiente firma')).toBeInTheDocument();
    expect(screen.getByText('abc123hashsha256')).toBeInTheDocument();
  });

  it('muestra el nombre del servicio contratado en el detalle', async () => {
    mockGetContrato({
      ...contratoPendiente,
      transaccion: {
        servicio: { nombre: 'Adiestramiento' },
      },
    });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    expect(await screen.findByText(/Tipo de servicio:/)).toBeInTheDocument();
    expect(screen.getByText('Adiestramiento')).toBeInTheDocument();
  });

  it('ofrece firmar electrónicamente con modal de confirmación', async () => {
    mockGetContrato(contratoPendiente);

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    await act(async () => {
      fireEvent.click(await screen.findByText('Firmar electrónicamente'));
    });

    expect(screen.getByRole('dialog', { name: 'Confirmar firma' })).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    (api.post as jest.Mock).mockResolvedValue({
      data: {
        statusCode: 201,
        timestamp: '',
        data: {
          id_firma: 'firma-1',
          id_contrato: 'uuid-test-12345678',
          id_usuario: 'test-user-id',
          proveedor_firma: 'docusign',
          fecha_firma: '2026-10-26T12:00:00Z',
          ip_firma: '127.0.0.1',
          hash_documento: 'abc123hashsha256',
          estado: 'exitosa',
        },
      },
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-accept'));
    });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/contratos/test-id/firmar', {
        proveedor_firma: 'docusign',
      });
    });

    // Pantalla de éxito integrada con evidencia
    expect(await screen.findByText('Contrato firmado correctamente')).toBeInTheDocument();
    expect(screen.getByText(/Se registró tu firma electrónica y se envió un email/)).toBeInTheDocument();
    expect(screen.getByText(/127\.0\.0\.1/)).toBeInTheDocument();
  });

  it('permite ver el PDF del acuerdo aunque no haya URL almacenada', async () => {
    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/contratos/test-id/pdf-borrador') {
        return Promise.resolve({
          data: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
        });
      }
      return Promise.resolve({
        data: { statusCode: 200, timestamp: '', data: contratoPendiente },
      });
    });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    const boton = await screen.findByRole('button', { name: /Ver PDF del acuerdo/i });
    expect(boton).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(boton);
      await Promise.resolve();
    });

    expect(api.get).toHaveBeenCalledWith(
      '/contratos/test-id/pdf-borrador',
      { responseType: 'blob' },
    );
  });

  it('descarga el PDF borrador regenerado aunque exista una URL almacenada', async () => {
    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
    const createObjectURL = jest.fn(() => 'blob:pdf');
    const revokeObjectURL = jest.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/contratos/test-id/pdf-borrador') {
        return Promise.resolve({
          data: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
        });
      }
      return Promise.resolve({
        data: {
          statusCode: 200,
          timestamp: '',
          data: {
            ...contratoPendiente,
            url_pdf_borrador: 'https://viejo.example/contrato.pdf',
          },
        },
      });
    });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    const boton = await screen.findByRole('button', {
      name: /Descargar PDF borrador/i,
    });
    await act(async () => {
      fireEvent.click(boton);
      await Promise.resolve();
    });

    expect(api.get).toHaveBeenCalledWith('/contratos/test-id/pdf-borrador', {
      responseType: 'blob',
    });
    expect(createObjectURL).toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalledWith(
      'https://viejo.example/contrato.pdf',
      '_blank',
      'noopener,noreferrer',
    );

    clickSpy.mockRestore();
    openSpy.mockRestore();
  });

  it('descarga el PDF firmado regenerado en vez de la URL almacenada', async () => {
    Object.defineProperty(URL, 'createObjectURL', {
      value: jest.fn(() => 'blob:pdf'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: jest.fn(),
      configurable: true,
    });
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/contratos/test-id/pdf-firmado') {
        return Promise.resolve({
          data: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
        });
      }
      return Promise.resolve({
        data: {
          statusCode: 200,
          timestamp: '',
          data: {
            ...contratoPendiente,
            estado: 'firmado',
            url_pdf_firmado: 'https://viejo.example/firmado-con-css.pdf',
            fecha_firma_cliente: '2026-01-01T14:35:00Z',
            fecha_firma_proveedor: '2026-01-02T09:05:00Z',
          },
        },
      });
    });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    const boton = await screen.findByRole('button', {
      name: /Descargar PDF firmado/i,
    });
    await act(async () => {
      fireEvent.click(boton);
      await Promise.resolve();
    });

    expect(api.get).toHaveBeenCalledWith('/contratos/test-id/pdf-firmado', {
      responseType: 'blob',
    });
    expect(
      screen.getByText(
        `Firmado por cliente el ${formatDateTime('2026-01-01T14:35:00Z')}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `Firmado por proveedor el ${formatDateTime('2026-01-02T09:05:00Z')}`,
      ),
    ).toBeInTheDocument();

    clickSpy.mockRestore();
  });

  it('carga mensajes cuando la API devuelve lista paginada', async () => {
    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/contratos/test-id') {
        return Promise.resolve({
          data: {
            statusCode: 200,
            timestamp: '',
            data: {
              ...contratoPendiente,
              transaccion: {
                id_cliente: 'test-user-id',
                id_proveedor: 'otro-usuario',
              },
            },
          },
        });
      }
      if (url === '/mensajeria/canales/7/mensajes') {
        return Promise.resolve({
          data: {
            statusCode: 200,
            timestamp: '',
            data: {
              data: [
                {
                  id_mensaje: 1,
                  id_canal: 7,
                  id_emisor: 'test-user-id',
                  contenido: 'Mensaje paginado',
                  leido: true,
                  fecha_envio: '2026-01-01T00:00:00Z',
                },
              ],
              meta: { total: 1 },
            },
          },
        });
      }
      return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: {} } });
    });
    (api.post as jest.Mock).mockResolvedValue({
      data: { statusCode: 201, timestamp: '', data: { id_canal: 7 } },
    });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    expect(await screen.findByText('Mensaje paginado')).toBeInTheDocument();
  });

  it('no ofrece firmar si el contrato ya está firmado', async () => {
    mockGetContrato({ ...contratoPendiente, estado: 'firmado' });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    expect(await screen.findByText('Este contrato fue firmado por ambas partes.')).toBeInTheDocument();
    expect(screen.queryByText('Firmar electrónicamente')).not.toBeInTheDocument();
  });

  it('indica que el usuario ya firmó cuando su firma está registrada', async () => {
    mockGetContrato({
      ...contratoPendiente,
      firmas: [
        {
          id_firma: 'f-1',
          id_contrato: 'uuid-test-12345678',
          id_usuario: 'test-user-id',
          proveedor_firma: 'docusign',
          fecha_firma: '2026-10-26T12:00:00Z',
          estado: 'exitosa',
        },
      ],
    });

    await act(async () => {
      render(<ContratoDetallePage />);
    });

    expect(
      await screen.findByText('Ya firmaste este contrato. Esperamos la firma de la otra parte.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Firmar electrónicamente')).not.toBeInTheDocument();
  });
});
