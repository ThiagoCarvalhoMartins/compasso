import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@compasso/ui";

/**
 * Leituras recomendadas: os livros que inspiraram ideias do Compasso, citados só como referência. As funções do app
 * usam nomes próprios (Foco do dia, Micro-hábitos, Pausas de atenção) para não usar marcas de terceiros.
 */
const READINGS = [
  {
    title: "Hábitos Atômicos",
    author: "James Clear",
    idea: "Pequenos hábitos repetidos todos os dias, presos a algo que já faz parte da rotina, começando por uma versão bem curta.",
    feature: "Micro-hábitos, versão de 2 minutos e o lembrete de não deixar uma falha virar duas.",
  },
  {
    title: "A Única Coisa",
    author: "Gary Keller",
    idea: "Proteger blocos de tempo para o que mais importa e escolher uma prioridade clara para o dia.",
    feature: "Foco do dia.",
  },
  {
    title: "Inteligência Positiva",
    author: "Shirzad Chamine",
    idea: "Práticas curtas de atenção plena espalhadas pelo dia para lidar melhor com a autocrítica e o estresse.",
    feature: "Pausas de atenção.",
  },
];

export function ReadingsPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-4 py-10">
      <Link to="/" className="flex items-center gap-2 self-start text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Voltar
      </Link>
      <div>
        <h1 className="text-3xl md:text-4xl">Leituras recomendadas</h1>
        <p className="mt-2 text-muted-foreground">
          Livros sobre hábitos, foco e atenção que ajudaram a pensar o Compasso. Vale a leitura completa.
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {READINGS.map((r) => (
          <li key={r.title}>
            <Card>
              <CardContent className="flex flex-col gap-2 pt-1">
                <div>
                  <h2 className="text-2xl">{r.title}</h2>
                  <p className="text-sm text-muted-foreground">{r.author}</p>
                </div>
                <p>{r.idea}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">No Compasso:</span> {r.feature}
                </p>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        O Compasso não é afiliado, patrocinado nem endossado pelos autores ou pelas editoras desses livros. Os títulos são
        citados apenas como sugestão de leitura, e as marcas pertencem aos seus titulares.
      </p>
    </div>
  );
}
