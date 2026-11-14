/**
 * Conexão com o Supabase.
 * Em produção, defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na Vercel.
 * Os valores abaixo são a chave pública (anon) do projeto "techcell": ela
 * pode ficar no navegador, porque o acesso aos dados é controlado pelas
 * regras de segurança (RLS) do banco. Nunca coloque a service_role aqui.
 */
const env = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {})

export const SUPABASE_URL = env.VITE_SUPABASE_URL || 'https://vfitbkhitdbxziptlrvc.supabase.co'
export const SUPABASE_ANON_KEY =
  env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmaXRia2hpdGRieHppcHRscnZjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2MTQ4OTAsImV4cCI6MjExMDE5MDg5MH0.Ypi3HKmnTtD54DcHbWMmBC3aYEsrPCuZxKOH-mHLnro'

export const MEDIA_BUCKET = 'media'
