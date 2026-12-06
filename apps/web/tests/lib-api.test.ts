import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../src/lib/api';

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api.me', () => {
  it('pega al endpoint de auth y manda el bearer token', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'u1' }),
    });

    await api.me('tok');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3000/api/auth/me');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('convierte el envelope de error en un ApiError con el mensaje unido', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ message: ['campo a', 'campo b'] }),
    });

    await expect(api.me('tok')).rejects.toMatchObject({
      status: 422,
      message: 'campo a, campo b',
    });
    await expect(api.me('tok')).rejects.toBeInstanceOf(ApiError);
  });

  it('usa el mensaje genérico cuando el error no trae JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error('no json');
      },
    });

    await expect(api.me('tok')).rejects.toMatchObject({ message: 'Error 500' });
  });
});

describe('api.historialTarifas', () => {
  it('serializa los filtros como query params', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => [],
    });

    await api.historialTarifas('tok', { tipo: 'turno', montoMin: 0 });

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toContain('?tipo=turno&montoMin=0');
  });
});

describe('api.health', () => {
  it('pega al health del origen, sin el prefijo /api, y devuelve el JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ok' }),
    });

    const result = await api.health();

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe('http://localhost:3000/health');
    expect(result).toEqual({ status: 'ok' });
  });
});
