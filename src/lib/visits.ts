import { supabase } from './supabase';

/** Cuenta una visita por sesión del navegador (sin guardar datos de la persona). */
export function logVisit(): void {
  try {
    if (!supabase || sessionStorage.getItem('rs_visit')) return;
    sessionStorage.setItem('rs_visit', '1');
  } catch {
    return; // almacenamiento bloqueado: no contamos
  }
  supabase.rpc('log_visit').then(
    () => undefined,
    () => undefined, // si la base aún no tiene la función, no pasa nada
  );
}
