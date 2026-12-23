/**
 * @jest-environment jsdom
 */
import './setup';
import { render, screen, act, fireEvent } from '@testing-library/react';
import ProveedoresPage from '@/app/proveedores/page';
import api from '@/lib/api';

const apiGetMock = api.get as unknown as jest.Mock;

const proveedorMock = (id: string, nombre: string) => ({
  id_perfil_proveedor: Number(id.replace(/\D/g, '')) || 1,
  id_usuario: id,
  nombre,
  apellido: null,
  rubro_principal: 'Plomería',
  descripcion: 'Servicios de plomería',
  sello_verificado: false,
  proveedor_destacado: false,
  calificacion_promedio: 4.5,
  cantidad_valoraciones: 3,
  tasa_respuesta: null,
  tasa_cumplimiento: 90,
  antiguedad_meses: 6,
});

const respuestaProveedores = (data: ReturnType<typeof proveedorMock>[]) => ({
  data: {
    statusCode: 200,
    timestamp: '',
    data: {
      data,
      meta: {
        total: data.length,
        pagina: 1,
        por_pagina: 20,
        total_paginas: 1,
        total_proveedores: data.length,
        total_registrados: data.length,
        total_rubros: 1,
        promedio_general: 0,
        precio_promedio: null,
      },
    },
  },
});

const respuestaCategorias = () => ({
  data: { statusCode: 200, timestamp: '', data: [] },
});

const respuestaHistorial = () => ({
  data: { statusCode: 200, timestamp: '', data: { busquedas: [] } },
});

describe('ProveedoresPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    apiGetMock.mockResolvedValue({
      data: { statusCode: 200, timestamp: '', data: { data: [], meta: { total: 0 } } },
    });
  });

  it('renders page heading and search input', async () => {
    await act(async () => {
      render(<ProveedoresPage />);
    });
    expect(screen.getByText('Encontrá tu Proveedor')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Buscar proveedores...')).toBeInTheDocument();
  });

  it('shows stats bar', async () => {
    await act(async () => {
      render(<ProveedoresPage />);
    });
    expect(screen.getByText(/registrados/)).toBeInTheDocument();
    expect(screen.getByText(/rubros/)).toBeInTheDocument();
    expect(screen.getByText(/Promedio/)).toBeInTheDocument();
  });

  it('shows empty state with no results', async () => {
    await act(async () => {
      render(<ProveedoresPage />);
    });
    expect(screen.getByText('No se encontraron proveedores')).toBeInTheDocument();
    expect(screen.getByText('Solicitar nuevo rubro')).toBeInTheDocument();
  });

  it('toggles filters panel', async () => {
    await act(async () => {
      render(<ProveedoresPage />);
    });
    const btn = screen.getByLabelText('Filtros avanzados');
    await act(async () => { fireEvent.click(btn); });
    expect(screen.getByText('Filtros Avanzados')).toBeInTheDocument();
  });

  it('shows search history from localStorage', async () => {
    localStorage.setItem('proveedores_historial', JSON.stringify(['Plomero', 'Electricista']));
    await act(async () => {
      render(<ProveedoresPage />);
    });
    expect(screen.getByText('Recientes:')).toBeInTheDocument();
    expect(screen.getByText('Plomero')).toBeInTheDocument();
  });

  it('reports a failed search when no providers match', async () => {
    await act(async () => {
      render(<ProveedoresPage />);
    });
    const input = screen.getByPlaceholderText('Buscar proveedores...');
    await act(async () => {
      fireEvent.change(input, { target: { value: 'gomeria' } });
    });
    expect(api.post).toHaveBeenCalledWith('/catalogo/busquedas-fallidas', {
      consulta: 'gomeria',
      tipo: 'servicio',
    });
  });

  it('usa ordenar_por de la URL en la primera carga sin duplicar pedidos', async () => {
    localStorage.setItem(
      'proveedores_preferencias',
      JSON.stringify({
        filters: {
          busqueda: '',
          categorias: [],
          valoracionMin: 0,
          rangoPrecio: '',
          antiguedad: '',
          distintivo: '',
          disponibilidad: '',
        },
        sortBy: 'nombre',
        sortDir: 'asc',
      })
    );
    window.history.replaceState({}, '', '/proveedores?ordenar_por=ranking');
    apiGetMock.mockImplementation((url: string) => {
      if (url === '/proveedores') {
        return Promise.resolve(respuestaProveedores([proveedorMock('prov-1', 'Proveedor Ranking')]));
      }
      if (url === '/catalogo/categorias') return Promise.resolve(respuestaCategorias());
      if (url === '/perfiles/cliente/historial-busquedas') {
        return Promise.resolve(respuestaHistorial());
      }
      return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: {} } });
    });

    await act(async () => {
      render(<ProveedoresPage />);
    });

    expect(await screen.findByText('Proveedor Ranking')).toBeInTheDocument();
    expect(screen.getByTestId('ranking-indicador')).toHaveTextContent('Ranking');
    expect(screen.getByTestId('ranking-posicion')).toHaveTextContent('#1');

    const llamadasProveedores = apiGetMock.mock.calls.filter(([url]) => url === '/proveedores');
    expect(llamadasProveedores).toHaveLength(1);
    expect(llamadasProveedores[0][1]).toEqual({
      params: expect.objectContaining({ ordenar_por: 'ranking', orden_direccion: 'asc' }),
    });

    const prefs = JSON.parse(localStorage.getItem('proveedores_preferencias') || '{}');
    expect(prefs.sortBy).toBe('ranking');
    expect(prefs.sortDir).toBe('asc');
  });

  it('mantiene los resultados visibles mientras recarga por cambio de orden', async () => {
    let llamadasProveedores = 0;
    let resolverSegundo: ((value: unknown) => void) | undefined;

    apiGetMock.mockImplementation((url: string) => {
      if (url === '/proveedores') {
        llamadasProveedores += 1;
        if (llamadasProveedores === 1) {
          return Promise.resolve(respuestaProveedores([proveedorMock('prov-1', 'Proveedor Inicial')]));
        }
        return new Promise((resolve) => {
          resolverSegundo = resolve;
        });
      }
      if (url === '/catalogo/categorias') return Promise.resolve(respuestaCategorias());
      if (url === '/perfiles/cliente/historial-busquedas') {
        return Promise.resolve(respuestaHistorial());
      }
      return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: {} } });
    });

    await act(async () => {
      render(<ProveedoresPage />);
    });
    expect(await screen.findByText('Proveedor Inicial')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Filtros avanzados'));
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Ordenar por'), { target: { value: 'ranking' } });
    });

    expect(screen.getByText('Proveedor Inicial')).toBeInTheDocument();
    expect(document.querySelectorAll('.animate-pulse')).toHaveLength(0);
    expect(resolverSegundo).toBeDefined();

    await act(async () => {
      resolverSegundo?.(respuestaProveedores([proveedorMock('prov-2', 'Proveedor Reordenado')]));
    });
    expect(await screen.findByText('Proveedor Reordenado')).toBeInTheDocument();
  });

  it('ignora respuestas viejas cuando se cambia el orden varias veces', async () => {
    let llamadasProveedores = 0;
    const pendientes: Array<(value: unknown) => void> = [];

    apiGetMock.mockImplementation((url: string) => {
      if (url === '/proveedores') {
        llamadasProveedores += 1;
        if (llamadasProveedores === 1) {
          return Promise.resolve(respuestaProveedores([proveedorMock('prov-1', 'Proveedor Inicial')]));
        }
        return new Promise((resolve) => {
          pendientes.push(resolve);
        });
      }
      if (url === '/catalogo/categorias') return Promise.resolve(respuestaCategorias());
      if (url === '/perfiles/cliente/historial-busquedas') {
        return Promise.resolve(respuestaHistorial());
      }
      return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: {} } });
    });

    await act(async () => {
      render(<ProveedoresPage />);
    });
    expect(await screen.findByText('Proveedor Inicial')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Filtros avanzados'));
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Ordenar por'), { target: { value: 'ranking' } });
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Ordenar por'), { target: { value: 'nombre' } });
    });
    expect(pendientes).toHaveLength(2);

    await act(async () => {
      pendientes[1](respuestaProveedores([proveedorMock('prov-3', 'Proveedor Nombre')]));
    });
    expect(await screen.findByText('Proveedor Nombre')).toBeInTheDocument();

    await act(async () => {
      pendientes[0](respuestaProveedores([proveedorMock('prov-2', 'Proveedor Ranking')]));
    });
    expect(screen.getByText('Proveedor Nombre')).toBeInTheDocument();
    expect(screen.queryByText('Proveedor Ranking')).not.toBeInTheDocument();
  });
});
