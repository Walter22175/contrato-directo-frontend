import { render, screen, fireEvent } from '@testing-library/react';
import CancelarOperacionModal, {
  MOTIVOS_CANCELACION,
} from '@/components/transacciones/CancelarOperacionModal';

describe('CancelarOperacionModal', () => {
  const onClose = jest.fn();
  const onConfirm = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderModal = (rol: 'cliente' | 'proveedor' = 'cliente') =>
    render(
      <CancelarOperacionModal
        open
        rol={rol}
        servicio="Plomería"
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );

  it('no renderiza nada cuando está cerrado', () => {
    render(
      <CancelarOperacionModal
        open={false}
        rol="cliente"
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );

    expect(
      screen.queryByRole('dialog', { name: /cancelar operación/i }),
    ).not.toBeInTheDocument();
  });

  it('muestra los motivos según el rol', () => {
    const { rerender } = renderModal('cliente');
    expect(
      screen.getByRole('checkbox', { name: MOTIVOS_CANCELACION.cliente[0] }),
    ).toBeInTheDocument();

    rerender(
      <CancelarOperacionModal
        open
        rol="proveedor"
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
    expect(
      screen.getByRole('checkbox', { name: MOTIVOS_CANCELACION.proveedor[0] }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: MOTIVOS_CANCELACION.cliente[0] }),
    ).not.toBeInTheDocument();
  });

  it('exige seleccionar al menos un motivo', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /continuar/i }));

    expect(
      screen.getByText(/seleccioná al menos un motivo/i),
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('exige una explicación de al menos 10 caracteres', () => {
    renderModal();

    fireEvent.click(
      screen.getByRole('checkbox', { name: MOTIVOS_CANCELACION.cliente[0] }),
    );
    fireEvent.change(screen.getByLabelText(/explicación/i), {
      target: { value: 'corto' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continuar/i }));

    expect(
      screen.getByText(/al menos 10 caracteres/i),
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('pide confirmación antes de cancelar y envía motivos y explicación', () => {
    renderModal();

    fireEvent.click(
      screen.getByRole('checkbox', { name: MOTIVOS_CANCELACION.cliente[1] }),
    );
    fireEvent.change(screen.getByLabelText(/explicación/i), {
      target: { value: 'El monto no coincide con lo acordado.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continuar/i }));

    expect(
      screen.getByText(/¿estás seguro de cancelar la operación\?/i),
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-accept'));

    expect(onConfirm).toHaveBeenCalledWith(
      [MOTIVOS_CANCELACION.cliente[1]],
      'El monto no coincide con lo acordado.',
    );
  });
});
