import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ signUp: vi.fn(), resend: vi.fn(), oauth: vi.fn(), reset: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: m.replace }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/supabase/browser-client', () => ({
  getBrowserSupabaseClient: () => ({ auth: { signUp: m.signUp, resend: m.resend, signInWithOAuth: m.oauth, resetPasswordForEmail: m.reset } }),
}));
import RegisterPage from '@/app/auth/register/page';
import RecuperarPage from '@/app/auth/recuperar/page';

const escribir = (etiqueta: string, value: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } });
function completar() {
  escribir('Nombre y apellido', 'Ana Prueba');
  escribir('Correo electrónico', 'ana@correo.test');
  escribir('Contraseña', 'una-clave-larga');
  escribir('Repetí la contraseña', 'una-clave-larga');
}
beforeEach(() => { vi.clearAllMocks(); m.signUp.mockResolvedValue({ data: { session: null, user: {} }, error: null }); m.reset.mockResolvedValue({ error: null }); });

it('muestra los errores al lado de cada campo y no envía', () => {
  render(<RegisterPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  expect(screen.getByText('Escribí tu nombre.')).toBeTruthy();
  expect(screen.getByLabelText('Correo electrónico').getAttribute('aria-describedby')).toBe('correo-error');
  expect(screen.getByText(/tenés que aceptar los términos/)).toBeTruthy();
  expect(m.signUp).not.toHaveBeenCalled();
});

it('pide aceptar los términos también con Google', () => {
  render(<RegisterPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrarme con Google' }));
  expect(m.oauth).not.toHaveBeenCalled();
});

it('crea la cuenta, guarda la aceptación y avisa que revise el correo', async () => {
  render(<RegisterPage />);
  completar();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  expect(await screen.findByText('Revisá tu correo')).toBeTruthy();
  const pedido = m.signUp.mock.calls[0][0];
  expect(pedido.options.data.terms_accepted_at).toBeTruthy();
  expect(pedido.options.data).not.toHaveProperty('role');
  expect(pedido.options.emailRedirectTo).toContain('/auth/callback');
});

it('si no hace falta confirmar el correo, sigue a elegir perfil', async () => {
  m.signUp.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
  render(<RegisterPage />);
  completar();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  await waitFor(() => expect(m.replace).toHaveBeenCalledWith('/auth/select-role'));
});

it('recuperar no revela si el correo existe', async () => {
  render(<RecuperarPage />);
  escribir('Correo electrónico', 'ana@correo.test');
  fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
  expect(await screen.findByText(/Si ese correo tiene una cuenta/)).toBeTruthy();
  expect(m.reset.mock.calls[0][1].redirectTo).toContain('/auth/nueva-clave');
});
