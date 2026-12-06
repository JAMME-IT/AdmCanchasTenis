import { describe, expect, it } from 'vitest';
import {
  mensajeAltaSocio,
  normalizarWhatsApp,
  urlAltaSocio,
  type UsuarioWhatsApp,
} from '../src/lib/whatsapp';

const usuario: UsuarioWhatsApp = {
  nombre: 'Ana',
  apellido: 'Pérez',
  username: 'ana',
};

describe('normalizarWhatsApp', () => {
  it('deja solo los dígitos del teléfono', () => {
    expect(normalizarWhatsApp('+54 343 555-1234')).toBe('543435551234');
  });

  it('devuelve una cadena vacía cuando no hay teléfono', () => {
    expect(normalizarWhatsApp(undefined)).toBe('');
  });
});

describe('mensajeAltaSocio', () => {
  it('incluye el nombre completo y el usuario', () => {
    const mensaje = mensajeAltaSocio(usuario);

    expect(mensaje).toContain('Ana Pérez');
    expect(mensaje).toContain('@ana');
  });
});

describe('urlAltaSocio', () => {
  it('devuelve null cuando el teléfono es demasiado corto', () => {
    expect(urlAltaSocio('123', usuario)).toBeNull();
  });

  it('devuelve null cuando no hay teléfono', () => {
    expect(urlAltaSocio(undefined, usuario)).toBeNull();
  });

  it('arma el link de WhatsApp con el mensaje ya codificado', () => {
    const url = urlAltaSocio('+54 343 555-1234', usuario);

    expect(url).not.toBeNull();
    expect(url!.startsWith('https://wa.me/543435551234?text=')).toBe(true);
    expect(decodeURIComponent(url!.split('?text=')[1])).toBe(mensajeAltaSocio(usuario));
  });
});
