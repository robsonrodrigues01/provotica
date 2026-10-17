-- Migration 009: Remocao das tabelas do Better Auth local
-- O login agora utiliza a instancia gerenciada do Neon Auth (schema neon_auth)

DROP TABLE IF EXISTS public.session, public.account, public.verification, public."user" CASCADE;
