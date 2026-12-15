'use client';

import { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { mensajeError } from '@/lib/config';
import { claseBotonPrimario, claseBotonSecundario, claseCampo, claseEtiqueta } from './estilos';

export function PanelLogin({ onCerrar }: { onCerrar: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setEnviando(false);
      return setError(mensajeError(error, 'No se pudo iniciar sesión.'));
    }
    // Solo la cuenta registrada como administradora puede entrar (migración 005).
    // Si la función aún no existe en la base, se deja pasar para no bloquearte antes de correr el SQL.
    const { data: esAdministradora, error: errorRol } = await supabase.rpc('es_administradora');
    if (!errorRol && esAdministradora === false) {
      await supabase.auth.signOut();
      setEnviando(false);
      return setError('Esta cuenta no tiene permiso para administrar el catálogo.');
    }
    setEnviando(false);
    onCerrar();
  }

  return (
    <section className="border-b border-neutral-200 bg-white">
      <form onSubmit={entrar} className="mx-auto max-w-sm space-y-4 px-4 py-5">
        <div>
          <h2 className="text-base font-semibold">Administrar catálogo</h2>
          <p className="text-sm text-neutral-500">Entra con tu cuenta para publicar artículos.</p>
        </div>

        <div>
          <label htmlFor="email" className={claseEtiqueta}>Correo</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={claseCampo}
            required
          />
        </div>
        <div>
          <label htmlFor="password" className={claseEtiqueta}>Contraseña</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={claseCampo}
            required
          />
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onCerrar} className={claseBotonSecundario}>
            Cancelar
          </button>
          <button type="submit" disabled={enviando} className={claseBotonPrimario}>
            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
            Entrar
          </button>
        </div>
      </form>
    </section>
  );
}
