// Testes de banco e do app gravam de verdade (lojas, produtos, creditos). Eles rodam na branch
// "dev" do Neon; esta guarda impede que rodem contra a branch de producao.

/** Endpoints da branch production do projeto Provotica no Neon. */
export const ENDPOINTS_PRODUCAO = ["ep-misty-king-b5x8g5tu"];

export function garantirBancoDeTeste(env: Record<string, string | undefined> = process.env): void {
  for (const nome of ["DATABASE_URL", "DATABASE_URL_APP"]) {
    const url = env[nome] ?? "";
    const endpoint = ENDPOINTS_PRODUCAO.find((e) => url.includes(e));
    if (endpoint) {
      throw new Error(
        `${nome} aponta para a branch de producao do Neon (${endpoint}). ` +
          "Os testes gravam no banco: aponte o .env.local para a branch dev antes de rodar.",
      );
    }
  }
}
