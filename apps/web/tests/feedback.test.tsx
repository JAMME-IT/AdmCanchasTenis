import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CuotaProgress, ErrorCard, StatusPill } from '../src/components/Feedback';

describe('StatusPill', () => {
  it.each([
    ['confirmado', 'bg-[#DDF0E3]'],
    ['cancelado', 'bg-[#ECEEEB]'],
    ['adeudada', 'bg-[#FDF0D5]'],
    ['no_asistio', 'bg-[#FBE3E3]'],
    ['raro', 'bg-whisper'],
  ])('muestra el estado %s con el tono %s', (estado, clase) => {
    render(<StatusPill estado={estado} />);

    const pill = screen.getByText(estado);
    expect(pill).toHaveClass(clase);
  });
});

describe('CuotaProgress', () => {
  it('calcula el porcentaje pagado y lo expone en la progressbar', () => {
    render(<CuotaProgress pagado={50} total={100} />);

    const barra = screen.getByRole('progressbar');
    expect(barra).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('50 % pagado')).toBeInTheDocument();
  });

  it('clampea el porcentaje a 100 cuando se paga de más', () => {
    render(<CuotaProgress pagado={150} total={100} />);

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('clampea el porcentaje a 0 cuando el pago es negativo', () => {
    render(<CuotaProgress pagado={-10} total={100} />);

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('queda en 0 cuando el total es 0', () => {
    render(<CuotaProgress pagado={0} total={0} />);

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});

describe('ErrorCard', () => {
  it('muestra el mensaje y dispara onRetry al reintentar', () => {
    const onRetry = vi.fn();
    render(<ErrorCard message="No pudimos cargar los turnos" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar los turnos');

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
