import { NextResponse } from "next/server";
import { autorizarConsole } from "@/lib/console-empresa";
import {
  equipe,
  marcas,
  faturamento,
  uso,
  periodo,
  csvUso,
} from "@/lib/conta-empresa";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ area: string }> },
) {
  const { area } = await params;
  if (
    area !== "equipe" &&
    area !== "marcas" &&
    area !== "faturamento" &&
    area !== "uso"
  )
    return new Response(null, { status: 404 });
  const acesso = await autorizarConsole(area);
  if (acesso instanceof NextResponse) return acesso;
  const { empresaId, ambiente } = acesso;
  if (area === "equipe") return NextResponse.json(await equipe(empresaId));
  if (area === "marcas")
    return NextResponse.json(await marcas(empresaId, ambiente));
  if (area === "faturamento")
    return NextResponse.json(await faturamento(empresaId));
  const p = new URL(req.url).searchParams;
  const dados = await uso(empresaId, ambiente, periodo(p.get("dias")));
  if (p.get("csv") === "1")
    return new Response(csvUso(dados.ranking), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="mais-provadas.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  return NextResponse.json(dados);
}
