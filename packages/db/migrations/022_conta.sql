CREATE TABLE IF NOT EXISTS embed_eventos (
 empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
 ambiente text NOT NULL CHECK (ambiente IN ('live','test')),
 sessao text NOT NULL, origem text NOT NULL, sku text,
 tipo text NOT NULL CHECK (tipo IN ('visita','abertura','prova','conversao')),
 criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS embed_eventos_periodo ON embed_eventos(empresa_id, ambiente, criado_em);
CREATE TABLE IF NOT EXISTS empresa_faturas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
 referencia date NOT NULL, valor_centavos int NOT NULL CHECK (valor_centavos >= 0),
 status text NOT NULL, documento_url text NOT NULL CHECK (documento_url LIKE 'https://%')
);
DO $$
DECLARE tabela text;
BEGIN
 FOREACH tabela IN ARRAY ARRAY['embed_eventos','empresa_faturas'] LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tabela);
   EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tabela);
   EXECUTE format('DROP POLICY IF EXISTS isolamento ON %I', tabela);
   EXECUTE format('CREATE POLICY isolamento ON %I USING (empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::uuid)', tabela);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='provotica_app') THEN
   GRANT SELECT ON empresa_faturas TO provotica_app;
   GRANT SELECT, INSERT ON embed_eventos TO provotica_app;
 END IF;
END $$;
ALTER TABLE empresa_membros ADD COLUMN IF NOT EXISTS convite_hash text;
ALTER TABLE empresa_membros ADD COLUMN IF NOT EXISTS convite_ate timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS empresa_marcas_tenant ON empresa_marcas(empresa_id,id);
DO $$
DECLARE tabela text;
BEGIN
 FOREACH tabela IN ARRAY ARRAY['empresa_chaves_api','empresa_dominios'] LOOP
   EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS marca_id uuid',tabela);
   EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS marca_tenant',tabela);
   EXECUTE format('ALTER TABLE %I ADD CONSTRAINT marca_tenant FOREIGN KEY (empresa_id,marca_id) REFERENCES empresa_marcas(empresa_id,id)',tabela);
 END LOOP;
END $$;
