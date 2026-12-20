-- O primeiro uso do mês também pode virar a competência antes do cron.
ALTER TABLE empresa_faturas ALTER COLUMN documento_url DROP NOT NULL,
 ADD COLUMN IF NOT EXISTS consumo jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS fatura_mensal ON empresa_faturas(empresa_id,referencia) WHERE consumo IS NOT NULL;

CREATE OR REPLACE FUNCTION fechar_consumo_empresa() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
 a integer := OLD.armacoes_usadas_mes;
 p integer := OLD.provas_usadas_mes;
 va integer := OLD.preco_armacao_centavos;
 vp integer := OLD.preco_prova_centavos;
BEGIN
 IF OLD.uso_competencia < NEW.uso_competencia AND (a > 0 OR p > 0) THEN
   INSERT INTO public.empresa_faturas(empresa_id,referencia,valor_centavos,status,consumo)
   VALUES (OLD.id,OLD.uso_competencia,a*coalesce(va,0)+p*coalesce(vp,0),
     CASE WHEN (a>0 AND va IS NULL) OR (p>0 AND vp IS NULL) THEN 'Preço pendente' ELSE 'Emitida' END,
     jsonb_build_object('armacoes',a,'provas',p,'precoArmacao',va,'precoProva',vp,
       'nome',coalesce(OLD.razao_social,OLD.nome),'cnpj',OLD.cnpj))
   ON CONFLICT (empresa_id,referencia) WHERE consumo IS NOT NULL DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fechar_consumo_empresa() FROM PUBLIC;
DROP TRIGGER IF EXISTS fechar_consumo ON empresas;
CREATE TRIGGER fechar_consumo AFTER UPDATE OF uso_competencia ON empresas
FOR EACH ROW EXECUTE FUNCTION fechar_consumo_empresa();
