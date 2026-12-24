/**
 * @jest-environment jsdom
 */
import './setup';
import { render, act, screen } from '@testing-library/react';
import ServicioDetailPage from '@/app/servicios/[id]/page';
import api from '@/lib/api';

const apiGetMock = api.get as unknown as jest.Mock;

describe('ServicioDetailPage', () => {
  it('renders without crashing', async () => {
    await act(async () => {
      const { container } = render(<ServicioDetailPage />);
      expect(container).toBeTruthy();
    });
  });

  it('muestra la unidad de medida junto al precio del proveedor', async () => {
    apiGetMock.mockResolvedValue({
      data: {
        statusCode: 200,
        timestamp: '',
        data: {
          id_servicio: 1,
          id_categoria: 2,
          nombre: 'Limpieza de hogar',
          activo: true,
          categoria: { id_categoria: 2, nombre: 'Hogar' },
          servicios_proveedor: [
            {
              id_servicio_proveedor: 3,
              id_usuario: 'proveedor-1',
              id_servicio: 1,
              precio_estimado: 15000,
              moneda: 'ARS',
              unidad_medida: 'dia',
              descripcion_personalizada: 'Limpieza completa',
              disponible: true,
              usuario: {
                id_usuario: 'proveedor-1',
                nombre: 'Ana',
                apellido: 'Pérez',
              },
            },
          ],
        },
      },
    });

    await act(async () => {
      render(<ServicioDetailPage />);
    });

    expect(screen.getByText('Por Día')).toBeInTheDocument();
    expect(screen.getByText('Limpieza de hogar')).toBeInTheDocument();
  });
});
