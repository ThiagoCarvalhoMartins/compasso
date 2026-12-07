import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { RotateCcw, Sprout, TriangleAlert, X } from "lucide-react";
import {
  addDays,
  weekdayOf,
  type BlockLogStatus,
  type BlockSummaryDay,
  type BlockSummaryEntry,
  type CompassTodayDTO,
  type EnergyHour,
  type FocusSummaryDay,
  peakHours,
  timeToMinutes,
  type QpSummaryDay,
} from "@compasso/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  toast,
} from "@compasso/ui";
import { useEnergyHours } from "../hooks/useEnergyHours";
import { useNow } from "../hooks/useNow";
import { api } from "../lib/api";
import { WEEKDAY_LABELS, zonedNow } from "../lib/time";

const PERIODS = [7, 30] as const;
type Period = (typeof PERIODS)[number];

/** Rótulo do eixo: dia da semana na visão de 7 dias; dia do mês (a cada 5) na de 30. */
function axisLabel(date: string, index: number, period: Period, count: number) {
  if (period === 7) return WEEKDAY_LABELS[weekdayOf(date)];
  return index % 5 === 0 || index === count - 1 ? String(Number(date.slice(8, 10))) : "";
}

const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);

/** Blocos com registro: concluído, parcial ou não realizado. */
const markedCount = (d: { done: number; partial: number; skipped: number }) => d.done + d.partial + d.skipped;

/** Abaixo desta taxa de conclusão (%), o Analytics sugere rever os blocos. */
const LOW_COMPLETION_RATE = 70;

/** Analytics — conclusão dos blocos por dia e Repetições QP (RF04.11, RF05.6 / RF05.7). */
export function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>(7);
  const { data: today } = useQuery({ queryKey: ["compass"], queryFn: () => api.get<CompassTodayDTO>("/compass/today") });
  const to = today?.date;
  const from = to ? addDays(to, -(period - 1)) : undefined;

  const { data: blockDays = [] } = useQuery({
    queryKey: ["blocks-summary", from, to],
    queryFn: () => api.get<BlockSummaryDay[]>(`/blocks/summary?from=${from}&to=${to}`),
    enabled: !!to,
  });
  const { data: qpDays = [] } = useQuery({
    queryKey: ["qp-summary", from, to],
    queryFn: () => api.get<QpSummaryDay[]>(`/qp-sessions/summary?from=${from}&to=${to}`),
    enabled: !!to,
  });

  const { data: energyHours = [] } = useQuery({
    queryKey: ["energy-summary", from, to],
    queryFn: () => api.get<EnergyHour[]>(`/energy-checks/summary?from=${from}&to=${to}`),
    enabled: !!to,
  });

  const { data: focusDays = [] } = useQuery({
    queryKey: ["focus-summary", from, to],
    queryFn: () => api.get<FocusSummaryDay[]>(`/focus/summary?from=${from}&to=${to}`),
    enabled: !!to,
  });
  // Pico pelos últimos 30 dias, independente do período escolhido: é o mesmo usado para sugerir o horário.
  const peak = peakHours(useEnergyHours(to));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Analytics</h1>
          <p className="mt-1 text-muted-foreground">Como seus dias têm saído do plano, quantas Repetições QP você fez e em que horários sua energia é maior.</p>
        </div>
        <div role="group" aria-label="Período" className="ml-auto flex gap-1 rounded-lg border bg-card p-1">
          {PERIODS.map((p) => (
            <Button
              key={p}
              size="sm"
              variant={period === p ? "secondary" : "ghost"}
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
            >
              {p} dias
            </Button>
          ))}
        </div>
      </div>

      <BlockCompletionCard days={blockDays} period={period} today={to ?? ""} timezone={today?.timezone} />
      <FocusCard days={focusDays} period={period} peak={peak} today={to ?? ""} />
      <QpCard days={qpDays} period={period} />
      <EnergyCard hours={energyHours} period={period} />
    </div>
  );
}

const SEGMENTS = [
  { key: "done", status: "DONE", label: "Concluído", plural: "Concluídos", className: "bg-status-done" },
  { key: "partial", status: "PARTIAL", label: "Parcial", plural: "Parciais", className: "bg-status-partial" },
  { key: "skipped", status: "SKIPPED", label: "Não realizado", plural: "Não realizados", className: "bg-status-skipped" },
] as const satisfies readonly { key: string; status: BlockLogStatus; label: string; plural: string; className: string }[];

/** Filtros da lista de blocos: os três status e os blocos sem registro. */
const FILTERS = [
  ...SEGMENTS,
  {
    key: "unmarked",
    status: null,
    label: "Sem registro",
    plural: "Sem registro",
    className: "border border-dashed border-muted-foreground/60 bg-muted",
  },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];
type Filter = (typeof FILTERS)[number];

/**
 * Taxa de conclusão = concluídos ÷ todos os blocos previstos, inclusive no dia de hoje: o que ainda não tem
 * registro conta como não concluído (10 blocos hoje com 1 concluído = 10%). O alerta de taxa baixa usa só os dias
 * que já passaram; o card mostra essa taxa logo abaixo, para os dois valores não parecerem contraditórios.
 */
function BlockCompletionCard({
  days,
  period,
  today,
  timezone,
}: {
  days: BlockSummaryDay[];
  period: Period;
  today: string;
  timezone?: string;
}) {
  const [selected, setSelected] = useState<FilterKey | null>(null);
  const totals = days.reduce(
    (s, d) => ({
      planned: s.planned + d.planned,
      done: s.done + d.done,
      partial: s.partial + d.partial,
      skipped: s.skipped + d.skipped,
      viaMinimum: s.viaMinimum + d.viaMinimum,
      comebacks: s.comebacks + d.comebacks,
    }),
    { planned: 0, done: 0, partial: 0, skipped: 0, viaMinimum: 0, comebacks: 0 },
  );
  const unmarked = totals.planned - markedCount(totals);
  const max = Math.max(1, ...days.map((d) => d.planned));
  const completionRate = percent(totals.done, totals.planned);
  // O alerta ignora o dia de hoje, ainda em andamento: no começo do dia a taxa de hoje é naturalmente baixa.
  const past = days.filter((d) => d.date < today);
  const pastPlanned = past.reduce((s, d) => s + d.planned, 0);
  const pastRate = percent(past.reduce((s, d) => s + d.done, 0), pastPlanned);
  const lowCompletion = pastPlanned > 0 && pastRate < LOW_COMPLETION_RATE;
  // Mesma base do alerta, exibida no card quando hoje tem blocos previstos e as duas taxas podem divergir.
  const showPastRate = pastPlanned > 0 && pastPlanned < totals.planned;

  const counts: Record<FilterKey, number> = { ...totals, unmarked };
  const selectedFilter = FILTERS.find((f) => f.key === selected);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Conclusão dos blocos</CardTitle>
        <p className="text-sm text-muted-foreground">
          {totals.planned} {totals.planned === 1 ? "bloco planejado" : "blocos planejados"} nos últimos {period} dias
          {unmarked > 0 && ` · ${unmarked} sem registro`}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {lowCompletion && (
          <div role="alert" className="flex gap-3 rounded-lg bg-destructive/25 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <span className="font-medium">Taxa de conclusão baixa ({pastRate}%).</span> Menos de{" "}
              {LOW_COMPLETION_RATE}% dos seus blocos foram concluídos nos últimos {period} dias, com exceção de hoje. Considere ajustar seus
              blocos na{" "}
              <Link to="/agenda" className="font-medium underline underline-offset-2">
                Agenda
              </Link>{" "}
              — duração, horário ou quantidade — para deixar o plano mais próximo do seu ritmo e melhorar a taxa.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="col-span-2 rounded-lg border p-3 sm:col-span-1">
            <p className="text-xs text-muted-foreground">Taxa de conclusão</p>
            <p className="mt-1 text-2xl tabular-nums">{totals.planned ? `${completionRate}%` : "–"}</p>
            {showPastRate && (
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{pastRate}% com exceção de hoje</p>
            )}
          </div>
          {FILTERS.map((seg) => {
            const active = selected === seg.key;
            return (
              <div
                key={seg.key}
                className={cn(
                  "relative rounded-lg border transition-colors",
                  active ? "border-foreground/40 bg-muted" : "hover:bg-muted/50",
                )}
              >
                <button
                  type="button"
                  className="w-full rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-pressed={active}
                  aria-controls="block-completion-detail"
                  onClick={() => setSelected(active ? null : seg.key)}
                >
                  <span className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", active && "pr-6")}>
                    <span className={cn("size-2.5 shrink-0 rounded-full", seg.className)} aria-hidden />
                    {seg.plural}
                  </span>
                  <span className="mt-1 block text-2xl tabular-nums">{counts[seg.key]}</span>
                </button>
                {active && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="absolute right-1 top-1 size-7"
                    aria-label="Fechar e voltar ao gráfico"
                    title="Voltar ao gráfico"
                    onClick={() => setSelected(null)}
                  >
                    <X className="size-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {/* Hábitos Atômicos: nunca falhe duas vezes e a versão de 2 minutos. */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-start gap-2.5 rounded-lg border p-3">
            <RotateCcw className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-xs text-muted-foreground">Retomadas</p>
              <p className="mt-1 text-xl tabular-nums">{totals.comebacks}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">feitos logo depois de uma falha</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-lg border p-3">
            <Sprout className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-xs text-muted-foreground">Salvos pela versão mínima</p>
              <p className="mt-1 text-xl tabular-nums">{totals.viaMinimum}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">parciais em vez de não realizados</p>
            </div>
          </div>
        </div>

        {selectedFilter ? (
          <BlockList id="block-completion-detail" days={days} filter={selectedFilter} today={today} timezone={timezone} />
        ) : (
          <BlockChart days={days} period={period} max={max} />
        )}
      </CardContent>
    </Card>
  );
}

const STATUS_LABEL: Record<BlockLogStatus, string> = { DONE: "Concluído", PARTIAL: "Parcial", SKIPPED: "Não realizado" };

/**
 * Blocos do filtro escolhido, do dia mais recente para o mais antigo. Um bloco que já terminou pode ter o status
 * corrigido aqui (o usuário fez e esqueceu de marcar, por exemplo); o Analytics é recalculado em seguida.
 */
function BlockList({
  id,
  days,
  filter,
  today,
  timezone,
}: {
  id: string;
  days: BlockSummaryDay[];
  filter: Filter;
  today: string;
  timezone?: string;
}) {
  const qc = useQueryClient();
  const now = useNow(60_000);
  const [open, setOpen] = useState<string | null>(null);
  const nowSecond = timezone ? zonedNow(now, timezone).secondOfDay : 0;
  // Hoje, só os blocos que já terminaram; os outros ainda serão marcados na tela do Compasso.
  const ended = (date: string, b: BlockSummaryEntry) =>
    date < today || (date === today && timeToMinutes(b.endTime) * 60 <= nowSecond);

  const mark = useMutation({
    mutationFn: ({ date, blockId, status }: { date: string; blockId: string; status: BlockLogStatus }) =>
      api.put(`/blocks/${blockId}/logs/${date}`, { status }),
    onSuccess: (_, { status }) => {
      setOpen(null);
      toast.success(`Bloco marcado como ${STATUS_LABEL[status]}.`);
      return Promise.all(
        ["blocks-summary", "focus-summary", "compass"].map((key) => qc.invalidateQueries({ queryKey: [key] })),
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const groups = days
    .map((d) => ({ date: d.date, blocks: d.blocks.filter((b) => b.status === filter.status) }))
    .filter((g) => g.blocks.length)
    .reverse();

  if (!groups.length) {
    return (
      <p id={id} className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        {filter.status ? `Nenhum bloco ${filter.label.toLowerCase()} no período.` : "Nenhum bloco sem registro no período."}
      </p>
    );
  }

  return (
    <div id={id} className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">Esqueceu de marcar ou marcou errado? Clique no bloco para corrigir o status.</p>
      <div className="flex max-h-80 flex-col gap-4 overflow-y-auto pr-1" aria-label={`Blocos: ${filter.plural.toLowerCase()}`}>
        {groups.map((g) => (
          <section key={g.date} className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium text-muted-foreground">
              {WEEKDAY_LABELS[weekdayOf(g.date)]}, {shortDate(g.date)}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {g.blocks.map((b) => {
                const key = `${g.date}|${b.blockId}`;
                const row = (
                  <>
                    <span className="h-5 w-1 shrink-0 rounded-full" style={{ backgroundColor: b.color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{b.title}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {ended(g.date, b) ? `${b.startTime}–${b.endTime}` : "Ainda não terminou"}
                    </span>
                  </>
                );
                if (!ended(g.date, b)) {
                  return (
                    <li key={b.blockId} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                      {row}
                    </li>
                  );
                }
                const pending = mark.isPending && mark.variables?.date === g.date && mark.variables.blockId === b.blockId;
                return (
                  <li key={b.blockId}>
                    <Popover open={open === key} onOpenChange={(o) => setOpen(o ? key : null)}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted"
                          aria-label={`${b.title}, ${shortDate(g.date)} ${b.startTime}–${b.endTime}: ${b.status ? STATUS_LABEL[b.status] : "sem registro"}. Alterar status`}
                        >
                          {row}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="flex w-64 flex-col gap-2 p-3">
                        <p className="text-sm font-medium">Como foi este bloco?</p>
                        <p className="-mt-1 text-xs text-muted-foreground">
                          {b.title} · {shortDate(g.date)}, {b.startTime}–{b.endTime}
                        </p>
                        <div className="flex flex-col gap-1.5" role="group" aria-label="Status do bloco">
                          {SEGMENTS.map((seg) => {
                            const current = b.status === seg.status;
                            const loading = pending && mark.variables?.status === seg.status;
                            return (
                              <Button
                                key={seg.key}
                                size="sm"
                                variant={current ? "secondary" : "outline"}
                                className={cn("relative justify-start gap-2", loading && "disabled:opacity-100")}
                                disabled={current || pending}
                                aria-busy={loading}
                                onClick={() => mark.mutate({ date: g.date, blockId: b.blockId, status: seg.status })}
                              >
                                <span className={cn("flex items-center gap-2", loading && "opacity-0")}>
                                  <span className={cn("size-2.5 rounded-full", seg.className)} aria-hidden />
                                  {seg.label}
                                  {current && <span className="text-xs text-muted-foreground">(atual)</span>}
                                </span>
                                {loading && <Spinner className="absolute inset-0 m-auto" />}
                              </Button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function BlockChart({ days, period, max }: { days: BlockSummaryDay[]; period: Period; max: number }) {
  return (
    <>
      <ol className="flex h-48 items-end gap-1 sm:gap-2" aria-label="Blocos por dia">
        {days.map((d, i) => {
          const rate = percent(d.done, d.planned);
          const unmarkedDay = d.planned - markedCount(d);
          return (
            <li key={d.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              {period === 7 && (
                <span className="text-xs tabular-nums text-muted-foreground">{d.planned ? `${rate}%` : "–"}</span>
              )}
              <div
                className="flex w-full flex-col-reverse overflow-hidden rounded-t-md transition-[height] duration-300"
                style={{ height: `${(d.planned / max) * 128}px`, minHeight: d.planned ? 4 : 0 }}
                title={`${shortDate(d.date)}: ${d.done} concluídos, ${d.partial} parciais, ${d.skipped} não realizados, ${unmarkedDay} sem registro`}
                aria-hidden
              >
                {SEGMENTS.map((seg) =>
                  d[seg.key] ? <div key={seg.key} className={seg.className} style={{ flexGrow: d[seg.key] }} /> : null,
                )}
                {unmarkedDay > 0 && (
                  <div className="border border-dashed border-muted-foreground/40 bg-muted" style={{ flexGrow: unmarkedDay }} />
                )}
              </div>
              {!d.planned && <div className="h-1 w-full rounded-t-md bg-muted" aria-hidden />}
              <span className="h-4 text-xs text-muted-foreground">{axisLabel(d.date, i, period, days.length)}</span>
              <span className="sr-only">
                {d.date}: {d.planned} planejados, {d.done} concluídos, {d.partial} parciais, {d.skipped} não realizados,{" "}
                {unmarkedDay} sem registro
              </span>
            </li>
          );
        })}
      </ol>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
        {SEGMENTS.map((seg) => (
          <li key={seg.key} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-sm", seg.className)} aria-hidden /> {seg.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-dashed border-muted-foreground/40 bg-muted" aria-hidden /> Sem
          registro
        </li>
      </ul>
    </>
  );
}

function QpCard({ days, period }: { days: QpSummaryDay[]; period: Period }) {
  const max = Math.max(3, ...days.map((d) => d.completed));
  const total = days.reduce((s, d) => s + d.completed, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Repetições QP</CardTitle>
        <p className="text-sm text-muted-foreground">
          {total} {total === 1 ? "repetição concluída" : "repetições concluídas"} nos últimos {period} dias
        </p>
      </CardHeader>
      <CardContent>
        <ol className="flex h-40 items-end gap-1 sm:gap-2" aria-label="Repetições por dia">
          {days.map((d, i) => (
            <li key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              {period === 7 && <span className="text-xs tabular-nums">{d.completed}</span>}
              <div
                className="w-full rounded-t-md bg-secondary transition-[height] duration-300"
                style={{ height: `${(d.completed / max) * 100}px`, minHeight: 4 }}
                title={`${shortDate(d.date)}: ${d.completed} concluídas, ${d.incomplete} incompletas`}
                aria-hidden
              />
              <span className="h-4 text-xs text-muted-foreground">{axisLabel(d.date, i, period, days.length)}</span>
              <span className="sr-only">
                {d.date}: {d.completed} concluídas, {d.incomplete} incompletas
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

const hourLabel = (hour: number) => `${hour}h`;
const decimal = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Média das notas de energia (0 a 10) em cada hora do dia, somando todos os dias do período. */
function EnergyCard({ hours, period }: { hours: EnergyHour[]; period: Period }) {
  const total = hours.reduce((s, h) => s + h.count, 0);
  const rated = hours.filter((h): h is EnergyHour & { average: number } => h.average !== null);
  const peak = rated.reduce<(typeof rated)[number] | null>((best, h) => (!best || h.average > best.average ? h : best), null);
  const low = rated.reduce<(typeof rated)[number] | null>((worst, h) => (!worst || h.average < worst.average ? h : worst), null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nível de energia ao longo do dia</CardTitle>
        <p className="text-sm text-muted-foreground">
          {total} {total === 1 ? "registro" : "registros"} nos últimos {period} dias · média de 0 a 10 por hora
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {total === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhum registro ainda. Ao longo do dia, a tela Compasso pergunta de tempos em tempos como está sua
            energia; com as respostas, este gráfico mostra seus melhores horários para foco.
          </p>
        ) : (
          <>
            {peak && low && (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Maior energia</p>
                  <p className="mt-1 text-2xl tabular-nums">{hourLabel(peak.hour)}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">média {decimal(peak.average)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Menor energia</p>
                  <p className="mt-1 text-2xl tabular-nums">{hourLabel(low.hour)}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">média {decimal(low.average)}</p>
                </div>
              </div>
            )}
            <ol className="flex h-44 items-end gap-0.5 sm:gap-1" aria-label="Energia média por hora do dia">
              {hours.map((h) => (
                <li key={h.hour} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  {h.average !== null ? (
                    <div
                      className={cn(
                        "w-full rounded-t-md transition-[height] duration-300",
                        h.hour === peak?.hour ? "bg-primary-strong" : "bg-primary",
                      )}
                      style={{ height: `${(h.average / 10) * 128}px`, minHeight: 4 }}
                      title={`${hourLabel(h.hour)}: média ${decimal(h.average)} em ${h.count} ${h.count === 1 ? "registro" : "registros"}`}
                      aria-hidden
                    />
                  ) : (
                    <div className="h-1 w-full rounded-t-md bg-muted" aria-hidden />
                  )}
                  <span className="h-4 text-xs text-muted-foreground" aria-hidden>
                    {h.hour % 3 === 0 ? h.hour : ""}
                  </span>
                  <span className="sr-only">
                    {hourLabel(h.hour)}:{" "}
                    {h.average !== null ? `média ${decimal(h.average)} em ${h.count} registros` : "sem registro"}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * A Única Coisa: em quantos dias foi concluída e se o pico de energia ajuda. Dentro do pico = o bloco começa numa
 * das 3 horas de maior energia. Hoje só entra depois de marcado, para o dia em andamento não baixar a taxa.
 */
function FocusCard({ days, period, peak, today }: { days: FocusSummaryDay[]; period: Period; peak: number[]; today: string }) {
  const counted = days.filter((d) => d.date < today || d.status !== null);
  const done = counted.filter((d) => d.status === "DONE").length;
  const inPeak = counted.filter((d) => peak.includes(Math.floor(timeToMinutes(d.startTime) / 60)));
  const outPeak = counted.filter((d) => !inPeak.includes(d));
  const rate = (list: FocusSummaryDay[]) => percent(list.filter((d) => d.status === "DONE").length, list.length);
  const peakLabel = [...peak].sort((a, b) => a - b).map((h) => `${h}h`).join(", ");
  const one = counted.length === 1;
  const outcome =
    done === 0
      ? one
        ? ", mas não a concluiu"
        : ", mas ainda não concluiu nenhuma"
      : done === counted.length
        ? one
          ? " e a concluiu"
          : " e concluiu todas"
        : ` e concluiu ${done} delas`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>A Única Coisa</CardTitle>
        <p className="text-sm text-muted-foreground">
          {counted.length
            ? `Você teve uma Única Coisa definida em ${counted.length} dos últimos ${period} dias${outcome}.`
            : `Você não teve uma Única Coisa definida nos últimos ${period} dias.`}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {counted.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Responda à pergunta focal ao iniciar o dia, ou marque um bloco como “A Única Coisa” na Agenda.
          </p>
        ) : (
          <>
            <div className={cn("grid gap-3", peak.length ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-3")}>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Taxa de conclusão</p>
                <p className="mt-1 text-2xl tabular-nums">{rate(counted)}%</p>
              </div>
              {peak.length > 0 && (
                <>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">No pico de energia</p>
                    <p className="mt-1 text-2xl tabular-nums">{inPeak.length ? `${rate(inPeak)}%` : "–"}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                      {inPeak.length} {inPeak.length === 1 ? "dia" : "dias"}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Fora do pico</p>
                    <p className="mt-1 text-2xl tabular-nums">{outPeak.length ? `${rate(outPeak)}%` : "–"}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                      {outPeak.length} {outPeak.length === 1 ? "dia" : "dias"}
                    </p>
                  </div>
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Conta o bloco escolhido na pergunta focal ou, sem resposta, o bloco marcado com estrela na Agenda.{" "}
              {peak.length
                ? `Seus horários de pico nos últimos 30 dias: ${peakLabel}.`
                : "Ainda não há registros de energia suficientes para saber seus horários de pico."}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
