/**
 * @jest-environment jsdom
 */
import './setup';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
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
    expect(screen.getByPlaceholderText('Buscar por nombre, categoría o servicio...')).toBeInTheDocument();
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
    const input = screen.getByPlaceholderText('Buscar por nombre, categoría o servicio...');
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
      params: expect.objectContaining({ ordenar_por: 'ranking', orden_direccion: 'desc' }),
    });

    const prefs = JSON.parse(localStorage.getItem('proveedores_preferencias') || '{}');
    expect(prefs.sortBy).toBe('ranking');
    expect(prefs.sortDir).toBe('desc');
  });

  it('ignora filtros guardados al entrar desde un enlace de ranking', async () => {
    localStorage.setItem(
      'proveedores_preferencias',
      JSON.stringify({
        filters: {
          busqueda: 'inexistente',
          categorias: [99],
          valoracionMin: 5,
          rangoPrecio: 'alto',
          antiguedad: '12+',
          distintivo: 'destacado',
          disponibilidad: 'si',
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
    const llamadaProveedores = apiGetMock.mock.calls.find(([url]) => url === '/proveedores');
    const params = llamadaProveedores?.[1]?.params as Record<string, unknown>;
    expect(params).toEqual(expect.objectContaining({ ordenar_por: 'ranking', orden_direccion: 'desc' }));
    expect(params.q).toBeUndefined();
    expect(params.id_categorias).toBeUndefined();
    expect(params.valoracion_minima).toBeUndefined();
    expect(params.rango_precio).toBeUndefined();
    expect(params.antiguedad_min_meses).toBeUndefined();
    expect(params.destacado).toBeUndefined();
    expect(params.disponible).toBeUndefined();

    const prefs = JSON.parse(localStorage.getItem('proveedores_preferencias') || '{}');
    expect(prefs.filters.busqueda).toBe('');
    expect(prefs.filters.categorias).toEqual([]);
    expect(prefs.filters.valoracionMin).toBe(0);
    expect(prefs.filters.disponibilidad).toBe('');
  });

  it('sanea preferencias guardadas con formato inválido', async () => {
    localStorage.setItem(
      'proveedores_preferencias',
      JSON.stringify({
        filters: {
          busqueda: 123,
          categorias: 'no-es-lista',
          valoracionMin: 'cinco',
          rangoPrecio: 'desconocido',
          antiguedad: 'siempre',
          distintivo: 'otro',
          disponibilidad: 'tal vez',
        },
        sortBy: 'invalido',
        sortDir: 'arriba',
      })
    );
    apiGetMock.mockImplementation((url: string) => {
      if (url === '/proveedores') {
        return Promise.resolve(respuestaProveedores([proveedorMock('prov-1', 'Proveedor Saneado')]));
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

    expect(await screen.findByText('Proveedor Saneado')).toBeInTheDocument();
    const llamadaProveedores = apiGetMock.mock.calls.find(([url]) => url === '/proveedores');
    const params = llamadaProveedores?.[1]?.params as Record<string, unknown>;
    expect(params).toEqual(expect.objectContaining({ ordenar_por: 'valoracion', orden_direccion: 'desc' }));
    expect(params.q).toBeUndefined();
    expect(params.id_categorias).toBeUndefined();
    expect(params.valoracion_minima).toBeUndefined();
  });

  it('conserva filtros guardados válidos cuando no hay orden en la URL', async () => {
    localStorage.setItem(
      'proveedores_preferencias',
      JSON.stringify({
        filters: {
          busqueda: 'plomero',
          categorias: [3],
          valoracionMin: 4,
          rangoPrecio: 'medio',
          antiguedad: '6-12',
          distintivo: 'verificado',
          disponibilidad: 'si',
        },
        sortBy: 'nombre',
        sortDir: 'asc',
      })
    );
    apiGetMock.mockImplementation((url: string) => {
      if (url === '/proveedores') {
        return Promise.resolve(respuestaProveedores([proveedorMock('prov-1', 'Proveedor Filtrado')]));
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

    expect(await screen.findByText('Proveedor Filtrado')).toBeInTheDocument();
    const llamadaProveedores = apiGetMock.mock.calls.find(([url]) => url === '/proveedores');
    expect(llamadaProveedores?.[1]).toEqual({
      params: expect.objectContaining({
        q: 'plomero',
        id_categorias: '3',
        valoracion_minima: 4,
        rango_precio: 'medio',
        antiguedad_min_meses: 6,
        antiguedad_max_meses: 12,
        verificado: true,
        disponible: true,
        ordenar_por: 'nombre',
        orden_direccion: 'asc',
      }),
    });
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

  it('sugiere categorías y servicios al escribir en el buscador', async () => {
    apiGetMock.mockImplementation((url: string) => {
      if (url === '/proveedores') {
        return Promise.resolve(respuestaProveedores([proveedorMock('prov-1', 'Proveedor Base')]));
      }
      if (url === '/catalogo/categorias') {
        return Promise.resolve({
          data: {
            statusCode: 200,
            timestamp: '',
            data: { data: [{ id_categoria: 3, nombre: 'Mascotas' }], meta: { total: 1 } },
          },
        });
      }
      if (url === '/servicios') {
        return Promise.resolve({
          data: {
            statusCode: 200,
            timestamp: '',
            data: {
              data: [
                { id_servicio: 21, nombre: 'Peluquería Canina', id_categoria: 3 },
                { id_servicio: 25, nombre: 'Paseos', id_categoria: 3 },
              ],
              meta: { total: 2 },
            },
          },
        });
      }
      return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: {} } });
    });

    await act(async () => {
      render(<ProveedoresPage />);
    });

    const input = screen.getByPlaceholderText('Buscar por nombre, categoría o servicio...');

    await act(async () => {
      fireEvent.change(input, { target: { value: 'pelu' } });
    });
    expect(screen.getByRole('button', { name: 'Peluquería Canina' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.change(input, { target: { value: 'masc' } });
    });
    expect(screen.getByRole('button', { name: 'Mascotas' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.change(input, { target: { value: 'peluqueria' } });
    });
    expect(screen.getByRole('button', { name: 'Peluquería Canina' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('button', { name: 'Peluquería Canina' }));
    });
    expect(input).toHaveValue('Peluquería Canina');

    await waitFor(() => {
      const ultimaLlamada = apiGetMock.mock.calls
        .filter(([url]) => url === '/proveedores')
        .at(-1);
      expect(ultimaLlamada?.[1]).toEqual({
        params: expect.objectContaining({ q: 'Peluquería Canina' }),
      });
    });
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
