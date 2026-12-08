import { Link } from "react-router-dom";
import {
  Atom,
  BellRing,
  CalendarDays,
  ChartColumn,
  Compass,
  Flower2,
  Smartphone,
  Star,
  Tv,
  type LucideIcon,
} from "lucide-react";
import { Button, Card, CardContent, cn } from "@compasso/ui";

/**
 * Página pública da raiz para quem não está logado (SEO). É pré-renderizada no build (scripts/prerender.mjs), então
 * não pode tocar em window, localStorage nem em queries durante a renderização.
 */

const STEPS = [
  {
    title: "Planeje seus blocos",
    text: "Na Agenda, divida o dia em blocos de tempo: estudo, trabalho focado, treino, pausas. Repita os que fazem parte da rotina.",
  },
  {
    title: "Siga o Compasso",
    text: "A tela mostra em tempo real em qual bloco você deveria estar, quanto falta para terminar e o que vem depois, com alertas sonoros nas transições.",
  },
  {
    title: "Revise e ajuste",
    text: "Marque como foi cada bloco e acompanhe no Analytics sua taxa de conclusão, seus horários de mais energia e as retomadas depois de uma falha.",
  },
];

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Compass,
    title: "Compasso em tempo real",
    text: "O bloco atual em destaque, com contagem regressiva, barra de progresso do dia e o próximo bloco à vista.",
  },
  {
    icon: BellRing,
    title: "Alertas de transição",
    text: "Um aviso antes do fim do bloco e outro na troca, para você não perder a hora sem precisar olhar o relógio.",
  },
  {
    icon: Star,
    title: "A Única Coisa",
    text: "Escolha o foco principal do dia e receba uma sugestão de horário no seu pico de energia.",
  },
  {
    icon: Atom,
    title: "Hábitos atômicos",
    text: "Empilhe micro-hábitos nos blocos, use a versão de 2 minutos nos dias difíceis e nunca falhe duas vezes.",
  },
  {
    icon: Flower2,
    title: "Repetições QP",
    text: "Exercícios curtos de atenção plena entre os blocos, com meta diária e cronômetro próprio.",
  },
  {
    icon: ChartColumn,
    title: "Analytics",
    text: "Taxa de conclusão, energia por hora do dia e o histórico dos blocos, com correção do que ficou sem registro.",
  },
  {
    icon: Tv,
    title: "Tela para TV",
    text: "Um painel em tela cheia para deixar no escritório, com o bloco atual, o próximo e o progresso do dia.",
  },
  {
    icon: Smartphone,
    title: "No celular e no computador",
    text: "Funciona no navegador e pode ser instalado como app na tela inicial do celular.",
  },
];

const BOOKS = [
  {
    title: "Hábitos Atômicos",
    author: "James Clear",
    text: "Tornar o hábito óbvio, fácil e satisfatório: bloco visível na tela, alertas nas transições e sequências.",
  },
  {
    title: "A Única Coisa",
    author: "Gary Keller",
    text: "Blocos de tempo protegidos para o que mais importa, com um foco principal por dia.",
  },
  {
    title: "Inteligência Positiva",
    author: "Shirzad Chamine",
    text: "Repetições curtas de atenção plena para enfraquecer os sabotadores e manter a calma ao longo do dia.",
  },
];

/** Perguntas frequentes: também viram o JSON-LD FAQPage no build, então o texto precisa ser o mesmo da página. */
export const FAQ = [
  {
    question: "O que é uma agenda em blocos de tempo?",
    answer:
      "É planejar o dia em blocos com início e fim (time blocking): em vez de uma lista de tarefas solta, cada atividade ganha um horário. O Compasso acompanha esses blocos em tempo real e avisa quando é hora de trocar.",
  },
  {
    question: "O Compasso é gratuito?",
    answer: "Sim. Você cria a conta e usa todos os recursos sem pagar nada.",
  },
  {
    question: "Preciso instalar alguma coisa?",
    answer:
      "Não. O Compasso funciona no navegador do computador e do celular. Se quiser, dá para instalar como app na tela inicial.",
  },
  {
    question: "E se eu não conseguir cumprir um bloco?",
    answer:
      "Faz parte. Você pode marcar o bloco como parcial ou usar a versão de 2 minutos, e o Compasso lembra você de nunca falhar duas vezes seguidas. Esqueceu de marcar? Dá para corrigir depois no Analytics.",
  },
  {
    question: "O que acontece com meus dados?",
    answer:
      "Seus dados são usados só para o funcionamento do app. Você pode exportá-los ou excluir sua conta a qualquer momento, pelo Perfil.",
  },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <img src="/icon.svg" alt="" className="size-9" width={36} height={36} />
      <span className="font-serif text-xl">
        Compasso <span className="hidden text-muted-foreground sm:inline">· Agenda em Ritmo</span>
      </span>
    </Link>
  );
}

/** Ilustração do Compasso feita com HTML, para o texto continuar legível pelo Google. */
function CompassPreview() {
  return (
    <Card aria-hidden className="w-full max-w-sm shadow-[var(--shadow-soft)]">
      <CardContent className="flex flex-col gap-4 pt-1">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Agora</span>
          <span className="tabular-nums">09:00–10:30</span>
        </div>
        <div>
          <p className="font-serif text-2xl">Estudo de inglês</p>
          <p className="mt-1 text-sm text-muted-foreground">Faltam 38 min</p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-[58%] rounded-full bg-primary" />
        </div>
        <div className="flex items-center gap-3 rounded-lg border p-3 text-sm">
          <span className="h-8 w-1 rounded-full bg-secondary" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Próximo · 10:30</p>
            <p className="truncate">Trabalho focado</p>
          </div>
          <Star className="size-4 text-muted-foreground" />
        </div>
        <div className="flex items-center gap-3 rounded-lg border p-3 text-sm">
          <span className="h-8 w-1 rounded-full bg-accent" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Depois · 12:00</p>
            <p className="truncate">Almoço e pausa</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SignUpButtons({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3", className)}>
      <Button asChild size="lg">
        <Link to="/cadastro">Criar conta grátis</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link to="/entrar">Já tenho conta</Link>
      </Button>
    </div>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
        <Brand />
        <nav className="flex items-center gap-2" aria-label="Conta">
          <Button asChild variant="ghost" size="sm">
            <Link to="/entrar">Entrar</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/cadastro">Criar conta</Link>
          </Button>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 pb-16 pt-8 md:grid-cols-[1.2fr_1fr] md:pt-16">
          <div>
            <p className="text-sm font-medium text-primary-strong">Agenda em blocos de tempo</p>
            <h1 className="mt-2 text-4xl leading-tight md:text-5xl">Divida o dia em blocos e siga o seu ritmo</h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">
              O Compasso transforma a agenda planejada em uma rotina que você consegue seguir: mostra em tempo real em
              qual bloco você deveria estar, avisa as transições e acompanha a sua constância.
            </p>
            <SignUpButtons className="mt-8" />
            <p className="mt-3 text-sm text-muted-foreground">Grátis, no navegador do computador e do celular.</p>
          </div>
          <div className="flex justify-center md:justify-end">
            <CompassPreview />
          </div>
        </section>

        <section className="border-y bg-card/50" aria-labelledby="como-funciona">
          <div className="mx-auto max-w-5xl px-4 py-16">
            <h2 id="como-funciona" className="text-3xl">
              Como funciona
            </h2>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex flex-col gap-2">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary font-medium text-primary-foreground">
                    {i + 1}
                  </span>
                  <h3 className="text-xl">{s.title}</h3>
                  <p className="text-muted-foreground">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-16" aria-labelledby="recursos">
          <h2 id="recursos" className="text-3xl">
            Tudo o que ajuda a manter o ritmo
          </h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Planejamento, foco e hábitos no mesmo lugar, pensado para quem já planeja a semana mas tem dificuldade em
            seguir os horários.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-xl border bg-card p-5">
                <Icon className="size-5 text-primary-strong" aria-hidden />
                <h3 className="mt-3 text-lg">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-y bg-card/50" aria-labelledby="livros">
          <div className="mx-auto max-w-5xl px-4 py-16">
            <h2 id="livros" className="text-3xl">
              Baseado em três livros sobre foco e hábitos
            </h2>
            <ul className="mt-8 grid gap-6 md:grid-cols-3">
              {BOOKS.map((b) => (
                <li key={b.title} className="flex flex-col gap-1">
                  <h3 className="text-xl">{b.title}</h3>
                  <p className="text-sm text-muted-foreground">{b.author}</p>
                  <p className="mt-1">{b.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-4 py-16" aria-labelledby="perguntas">
          <h2 id="perguntas" className="text-3xl">
            Perguntas frequentes
          </h2>
          <div className="mt-6 flex flex-col divide-y rounded-xl border bg-card">
            {FAQ.map((f) => (
              <details key={f.question} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.question}
                  <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-2 text-muted-foreground">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-20">
          <div className="flex flex-col items-start gap-4 rounded-2xl bg-primary/25 p-8 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-3xl">Comece a seguir o seu ritmo hoje</h2>
              <p className="mt-1 text-muted-foreground">Monte seus primeiros blocos em poucos minutos.</p>
            </div>
            <SignUpButtons />
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <CalendarDays className="size-4" aria-hidden /> Compasso: Agenda em Ritmo
          </span>
          <nav className="flex gap-4" aria-label="Rodapé">
            <Link to="/privacidade" className="hover:text-foreground">
              Privacidade
            </Link>
            <Link to="/entrar" className="hover:text-foreground">
              Entrar
            </Link>
            <Link to="/cadastro" className="hover:text-foreground">
              Criar conta
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
