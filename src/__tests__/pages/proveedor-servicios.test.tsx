/**
 * @jest-environment jsdom
 */
import './setup';
import { render, screen, act } from '@testing-library/react';
import ServiciosDelProveedorPage from '@/app/proveedores/[id]/servicios/page';
import api from '@/lib/api';

const apiGetMock = api.get as unknown as jest.Mock;

describe('ServiciosDelProveedorPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    apiGetMock.mockResolvedValue({
      data: {
        statusCode: 200,
        timestamp: '',
        data: {
          id_usuario: 'proveedor-1',
          nombre: 'Ana',
          apellido: 'Pérez',
          sello_verificado: true,
          proveedor_destacado: false,
          cantidad_valoraciones: 2,
          servicios: [
            {
              id_servicio_proveedor: 1,
              id_servicio: 2,
              nombre: 'Limpieza de hogar',
              categoria: 'Hogar',
              precio_estimado: 15000,
              moneda: 'ARS',
              unidad_medida: 'semana',
              descripcion_personalizada: 'Limpieza profunda',
              disponible: true,
            },
            {
              id_servicio_proveedor: 2,
              id_servicio: 3,
              nombre: 'Pintura',
              categoria: 'Construcción',
              precio_estimado: 2500,
              moneda: 'USD',
              unidad_medida: 'm2',
              descripcion_personalizada: 'Pintura interior',
              disponible: true,
            },
          ],
        },
      },
    });
  });

  it('muestra la unidad de medida en cada servicio', async () => {
    await act(async () => {
      render(<ServiciosDelProveedorPage />);
    });

    expect(screen.getByText('ARS · Por Semana')).toBeInTheDocument();
    expect(screen.getByText('USD · Por m2')).toBeInTheDocument();
  });
});
