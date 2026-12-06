/**
 * @jest-environment jsdom
 */
import './setup';
import { render, screen, act } from '@testing-library/react';
import { getPublic } from '@/lib/sdk-public';
import VerificarContratoPage from '@/app/verificar/[id]/page-client';

const HASH = 'a'.repeat(64);

const resultadoFirmado = {
  id_contrato: 'test-id',
  tipo_contrato: 'servicio',
  nombre_servicio: 'Adiestramiento',
  categoria_servicio: 'Mascotas',
  estado: 'firmado',
  fecha_generacion: '2026-10-01T00:00:00Z',
  fecha_firma_cliente: '2026-10-25T00:00:00Z',
  fecha_firma_proveedor: '2026-10-26T00:00:00Z',
  hash_documento: HASH,
  url_pdf_firmado: null,
  firmas_registradas: 2,
  autentico: true,
  verificado_en: '2026-10-26T15:00:00Z',
};

describe('VerificarContratoPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('muestra el servicio contratado y permite descargar el PDF firmado', async () => {
    (getPublic as jest.Mock).mockResolvedValue(resultadoFirmado);

    await act(async () => {
      render(<VerificarContratoPage />);
    });

    expect(await screen.findByText('Contrato Válido')).toBeInTheDocument();
    expect(screen.getByText('Adiestramiento')).toBeInTheDocument();
    expect(screen.getByText('Mascotas')).toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: /Descargar PDF firmado/i }),
    ).toHaveAttribute(
      'href',
      `http://localhost:3001/api/v1/contratos/verificar/test-id/pdf?hash=${HASH}`,
    );
  });

  it('usa la URL almacenada cuando está disponible', async () => {
    (getPublic as jest.Mock).mockResolvedValue({
      ...resultadoFirmado,
      url_pdf_firmado: 'https://s3.test/firmado.pdf',
    });

    await act(async () => {
      render(<VerificarContratoPage />);
    });

    expect(
      await screen.findByRole('link', { name: /Descargar PDF firmado/i }),
    ).toHaveAttribute('href', 'https://s3.test/firmado.pdf');
  });

  it('no ofrece descargar el PDF si el contrato no está firmado', async () => {
    (getPublic as jest.Mock).mockResolvedValue({
      ...resultadoFirmado,
      estado: 'pendiente_firma',
      autentico: false,
    });

    await act(async () => {
      render(<VerificarContratoPage />);
    });

    expect(
      await screen.findByText('Contrato sin firmas completas'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Descargar PDF firmado/i }),
    ).not.toBeInTheDocument();
  });
});
