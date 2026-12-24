/**
 * @jest-environment jsdom
 */
import '../pages/setup';
import { render, screen, fireEvent } from '@testing-library/react';
import api from '@/lib/api';
import Sidebar from '@/components/layout/Sidebar';
import { useAuthStore } from '@/store/auth';

describe('Sidebar', () => {
  it('renders navigation links', () => {
    render(<Sidebar />);
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('renders navigation links for cliente role', () => {
    render(<Sidebar />);
    expect(screen.getByText('Mis Transacciones')).toBeInTheDocument();
    expect(screen.getByText('Mis Contratos')).toBeInTheDocument();
    expect(screen.getByText('Mis Valoraciones')).toBeInTheDocument();
    expect(screen.getByText('Soporte')).toBeInTheDocument();
    expect(screen.getByText('Configuración')).toBeInTheDocument();
    expect(screen.getByText('Centro de Ayuda')).toBeInTheDocument();
  });

  it('renders the admin Mercado Pago and internal manual links', () => {
    const authStore = useAuthStore as unknown as jest.Mock;
    const implementacionOriginal = authStore.getMockImplementation();

    authStore.mockImplementation(
      (selector?: (state: unknown) => unknown) => {
        const state = {
          user: {
            usuario_roles: [{ activo: true, rol: { nombre: 'super_admin' } }],
          },
          logout: jest.fn(),
        };
        return selector ? selector(state) : state;
      },
    );

    try {
      render(<Sidebar role="admin" />);
      expect(
        screen.getByRole('link', { name: /mercado pago/i }),
      ).toHaveAttribute('href', '/dashboard/admin/mercado-pago');
      expect(
        screen.getByRole('link', { name: /manual de soporte/i }),
      ).toHaveAttribute('href', '/ayuda/interno/manual-soporte');
    } finally {
      if (implementacionOriginal) {
        authStore.mockImplementation(implementacionOriginal);
      }
    }
  });

  it('acompaña al footer y mantiene el menú scrolleable al reducirse', () => {
    const footer = document.createElement('footer');
    footer.getBoundingClientRect = () => ({ top: 700 }) as DOMRect;
    document.body.appendChild(footer);

    const descriptorInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 900,
    });

    try {
      render(<Sidebar />);

      const aside = screen.getByRole('complementary');
      expect(aside.style.bottom).toBe('200px');
      expect(screen.getByRole('navigation')).toHaveClass('overflow-y-auto');

      footer.getBoundingClientRect = () => ({ top: 400 }) as DOMRect;
      fireEvent.scroll(window);

      expect(aside.style.bottom).toBe('500px');
    } finally {
      footer.remove();
      if (descriptorInnerHeight) {
        Object.defineProperty(window, 'innerHeight', descriptorInnerHeight);
      }
    }
  });

  it('muestra el contador rojo en Consultas cuando hay mensajes sin leer', async () => {
    (api.get as jest.Mock).mockImplementation((url: string) => {
      if (url === '/mensajeria/canales') {
        return Promise.resolve({
          data: {
            statusCode: 200,
            timestamp: '',
            data: {
              data: [
                { id_canal: 1, mensajes_sin_leer: 2 },
                { id_canal: 2, mensajes_sin_leer: 1 },
                { id_canal: 3, mensajes_sin_leer: 0 },
              ],
              meta: { total: 3 },
            },
          },
        });
      }
      return Promise.resolve({ data: { statusCode: 200, timestamp: '', data: {} } });
    });

    render(<Sidebar />);

    expect(await screen.findByText('3')).toBeInTheDocument();
  });
});
