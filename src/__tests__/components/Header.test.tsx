/**
 * @jest-environment jsdom
 */
import '../pages/setup';
import { render, screen, act, fireEvent } from '@testing-library/react';
import api from '@/lib/api';
import { useNotificationStore } from '@/store/notifications';
import Header from '@/components/layout/Header';

describe('Header', () => {
  it('renders the brand name', () => {
    render(<Header />);
    expect(screen.getByAltText('Contrato Directo')).toBeInTheDocument();
  });

  it('renders navigation links when authenticated', () => {
    render(<Header />);
    expect(screen.getByText('Servicios')).toBeInTheDocument();
    expect(screen.getByText('Proveedores')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('renders user name when authenticated', () => {
    render(<Header />);
    expect(screen.getByText('Test')).toBeInTheDocument();
  });
});

describe('Header paneles de notificaciones', () => {
  afterEach(async () => {
    await act(async () => {
      useNotificationStore.setState({ notificaciones: [], noLeidas: 0, isLoading: false });
    });
    jest.clearAllMocks();
  });

  it('abre el panel de notificaciones de inmediato aunque la API siga cargando', async () => {
    (api.get as jest.Mock).mockImplementation(() => new Promise(() => {}));
    await act(async () => {
      render(<Header />);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
    });

    expect(screen.getByText('Cargando notificaciones...')).toBeInTheDocument();
  });

  it('abre el panel de mensajes de inmediato aunque la API siga cargando', async () => {
    (api.get as jest.Mock).mockImplementation(() => new Promise(() => {}));
    await act(async () => {
      render(<Header />);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Carrito' }));
    });

    expect(screen.getByText('Cargando mensajes...')).toBeInTheDocument();
  });

  it('abre el panel de comienzo de servicio de inmediato aunque la API siga cargando', async () => {
    (api.get as jest.Mock).mockImplementation(() => new Promise(() => {}));
    await act(async () => {
      render(<Header />);
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Comienzo de servicio pendiente' }),
      );
    });

    expect(screen.getByText('Cargando comienzo de servicio...')).toBeInTheDocument();
  });

  it('cierra el menú de perfil al hacer click fuera', async () => {
    await act(async () => {
      render(<Header />);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Test/i }));
    });

    expect(screen.getByText('Mi Perfil')).toBeInTheDocument();

    await act(async () => {
      fireEvent.mouseDown(document.body);
    });

    expect(screen.queryByText('Mi Perfil')).not.toBeInTheDocument();
  });
});
