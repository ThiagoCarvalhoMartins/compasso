import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Star } from "lucide-react";
import {
  compassState,
  formatCountdown,
  timeToMinutes,
  type CompassTodayDTO,
  type MicroHabitDTO,
} from "@compasso/shared";
import { cn, Progress } from "@compasso/ui";
import { useNow } from "../hooks/useNow";
import { api } from "../lib/api";
import type { CompassBlock } from "../lib/streak";
import { formatLongDate, humanDuration, zonedNow } from "../lib/time";

/** Os dados se atualizam sozinhos: o que for marcado no celular aparece na TV em até um minuto. */
const REFRESH_MS = 60_000;

/** Mantém a TV ligada enquanto a tela estiver aberta; o navegador solta o bloqueio ao esconder a aba. */
function useKeepScreenOn() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed) void next.release();
        else sentinel = next;
      } catch {
        // Sem permissão ou sem suporte: a tela segue funcionando, só pode apagar.
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", acquire);
      void sentinel?.release();
    };
  }, []);
}

/**
 * Compasso para TV: um painel de leitura à distância, sem navegação, perguntas, alertas sonoros nem timeline.
 * Mostra o bloco atual em destaque, a Única Coisa, o próximo bloco e o progresso do dia.
 */
export function TvPage() {
  const qc = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ["compass"],
    queryFn: () => api.get<CompassTodayDTO>("/compass/today"),
    refetchInterval: REFRESH_MS,
  });
  const { data: habits } = useQuery({
    queryKey: ["micro-habits"],
    queryFn: () => api.get<MicroHabitDTO[]>("/micro-habits"),
    refetchInterval: REFRESH_MS,
  });
  const habitTitles = useMemo(() => new Map((habits ?? []).map((h) => [h.id, h.title])), [habits]);
  const now = useNow();
  useKeepScreenOn();

  const tz = data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const local = zonedNow(now, tz);

  // "Último acesso" do admin: a TV também é uma abertura da tela Compasso.
  useEffect(() => {
    api.post("/me/seen").catch(() => {});
  }, []);

  // Virada do dia: carrega a agenda do novo dia sem precisar recarregar a TV.
  useEffect(() => {
    if (data && local.date !== data.date) void qc.invalidateQueries({ queryKey: ["compass"] });
  }, [data, local.date, qc]);

  const blocks = useMemo<CompassBlock[]>(() => data?.blocks ?? [], [data]);
  const clock = `${String(Math.floor(local.secondOfDay / 3600)).padStart(2, "0")}:${String(
    Math.floor((local.secondOfDay % 3600) / 60),
  ).padStart(2, "0")}`;

  if (!data) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-2xl text-muted-foreground">
        {error ? "Não foi possível carregar o dia. Tentando de novo…" : "Carregando…"}
      </div>
    );
  }

  const state = compassState(blocks, local.secondOfDay);
  const current = state.current;
  const endWarning =
    current && state.secondsToCurrentEnd !== null && state.secondsToCurrentEnd <= data.settings.endAlertMinutes * 60;
  const nextHabit = current?.microHabitId ? habitTitles.get(current.microHabitId) : undefined;

  // Mesma regra da tela Compasso: a resposta do dia vale sobre a estrela; sem resposta (ou dispensada), a estrela.
  const focus = data.focus;
  const planned = blocks.find((b) => b.isOneThing) ?? null;
  const oneThingBlock =
    focus && !focus.skipped ? (focus.blockId ? (blocks.find((b) => b.id === focus.blockId) ?? null) : null) : planned;
  const oneThingTitle = (focus && !focus.skipped ? focus.answer : null) ?? oneThingBlock?.title ?? null;

  const sorted = [...blocks].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  const upcoming = sorted.filter((b) => timeToMinutes(b.startTime) * 60 > local.secondOfDay);
  const after = upcoming.slice(1, 3);
  const dayOver = blocks.length > 0 && !current && !state.next;

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] gap-[2.5vh] overflow-hidden bg-background px-[3vw] py-[3.5vh]">
      <header className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 text-[clamp(1rem,1.6vw,2rem)] text-muted-foreground">
          <img src="/icon.svg" alt="" className="size-[clamp(2rem,3vw,3.5rem)]" />
          <span className="font-serif text-[1.25em] text-foreground">Compasso</span>
          <span>· {capitalize(formatLongDate(data.date))}</span>
        </div>
        <time className="text-[clamp(2rem,4.5vw,5.5rem)] font-medium leading-none tabular-nums">{clock}</time>
      </header>

      <main className="grid min-h-0 grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] gap-[2vw]">
        <section
          aria-live="polite"
          className={cn(
            "flex min-h-0 flex-col justify-between rounded-3xl border p-[2.5vw] transition-colors duration-700",
            endWarning ? "border-accent bg-accent/30" : current ? "border-primary-strong/40 bg-primary/25" : "bg-card",
          )}
        >
          <div className="min-w-0">
            <p className="text-[clamp(0.9rem,1.2vw,1.5rem)] font-medium uppercase tracking-widest text-muted-foreground">
              {current ? (endWarning ? "Reta final" : "Agora") : "Tempo livre"}
            </p>
            {current ? (
              <>
                <h1 className="mt-[1vh] flex items-center gap-[1vw] text-balance font-serif text-[clamp(2.5rem,5.5vw,7rem)] leading-[1.05]">
                  {current.id === oneThingBlock?.id && (
                    <Star className="size-[0.7em] shrink-0 fill-accent" aria-label="A Única Coisa" />
                  )}
                  <span className="min-w-0">{current.title}</span>
                </h1>
                <p className="mt-[1vh] text-[clamp(1rem,1.6vw,2rem)] text-muted-foreground tabular-nums">
                  {current.startTime}–{current.endTime} ·{" "}
                  {humanDuration(timeToMinutes(current.endTime) - timeToMinutes(current.startTime))}
                </p>
              </>
            ) : (
              <h1 className="mt-[1vh] text-balance font-serif text-[clamp(2.5rem,5vw,6.5rem)] leading-[1.05]">
                {!blocks.length ? "Nenhum bloco para hoje" : dayOver ? "Dia concluído" : "Nenhum bloco neste horário"}
              </h1>
            )}
          </div>

          {current ? (
            <div>
              <p className="text-[clamp(1rem,1.4vw,1.75rem)] text-muted-foreground">Faltam</p>
              <p className="text-[clamp(3.5rem,9vw,12rem)] font-medium leading-none tabular-nums">
                {formatCountdown(state.secondsToCurrentEnd!)}
              </p>
              <Progress
                value={state.currentProgress}
                label="Progresso do bloco atual"
                className="mt-[2.5vh] h-[clamp(0.6rem,1.2vh,1.25rem)] bg-background/70"
              />
              {nextHabit && (
                <p className="mt-[2vh] flex items-center gap-2 text-[clamp(1rem,1.6vw,2rem)] text-muted-foreground">
                  <Layers className="size-[1em] shrink-0" aria-hidden />
                  Ao terminar: <strong className="font-medium text-foreground">{nextHabit}</strong>
                </p>
              )}
            </div>
          ) : (
            state.next && (
              <div>
                <p className="text-[clamp(1rem,1.4vw,1.75rem)] text-muted-foreground">
                  Próximo bloco, {state.next.title}, começa em
                </p>
                <p className="text-[clamp(3.5rem,9vw,12rem)] font-medium leading-none tabular-nums">
                  {formatCountdown(state.secondsToNext!)}
                </p>
              </div>
            )
          )}
        </section>

        <div className="grid min-h-0 grid-rows-2 gap-[2vw]">
          <section
            className={cn(
              "flex min-h-0 flex-col justify-center rounded-3xl border p-[2vw]",
              oneThingTitle ? "border-accent bg-accent/25" : "border-dashed",
            )}
          >
            <p className="flex items-center gap-2 text-[clamp(0.8rem,1.1vw,1.4rem)] font-medium uppercase tracking-widest text-muted-foreground">
              <Star className="size-[1.1em] fill-current" aria-hidden /> Sua Única Coisa hoje
            </p>
            {oneThingTitle ? (
              <>
                <p className="mt-[1vh] line-clamp-3 text-balance font-serif text-[clamp(1.5rem,2.6vw,3.5rem)] leading-tight">
                  {oneThingTitle}
                </p>
                <p className="mt-[1vh] text-[clamp(0.9rem,1.3vw,1.6rem)] text-muted-foreground tabular-nums">
                  {oneThingBlock ? (
                    <>
                      {oneThingBlock.startTime}–{oneThingBlock.endTime} · {oneThingStatus(oneThingBlock, local.secondOfDay)}
                    </>
                  ) : (
                    "Sem horário definido"
                  )}
                </p>
              </>
            ) : (
              <p className="mt-[1vh] text-[clamp(1.1rem,1.8vw,2.25rem)] text-muted-foreground">Ainda não definida</p>
            )}
          </section>

          <section className="flex min-h-0 flex-col justify-center rounded-3xl border bg-card p-[2vw]">
            <p className="text-[clamp(0.8rem,1.1vw,1.4rem)] font-medium uppercase tracking-widest text-muted-foreground">
              Próximo
            </p>
            {state.next ? (
              <>
                <p className="mt-[1vh] flex items-center gap-3 text-[clamp(1.4rem,2.3vw,3rem)] font-medium leading-tight">
                  <span className="size-[0.45em] shrink-0 rounded-full" style={{ background: state.next.color }} aria-hidden />
                  <span className="line-clamp-2">{state.next.title}</span>
                </p>
                <p className="mt-[0.5vh] text-[clamp(0.9rem,1.3vw,1.6rem)] text-muted-foreground tabular-nums">
                  {state.next.startTime}–{state.next.endTime} · em {formatCountdown(state.secondsToNext!)}
                </p>
                {after.length > 0 && (
                  <p className="mt-[2vh] truncate text-[clamp(0.85rem,1.15vw,1.4rem)] text-muted-foreground tabular-nums">
                    Depois: {after.map((b) => `${b.title} ${b.startTime}`).join(" · ")}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-[1vh] text-[clamp(1.1rem,1.8vw,2.25rem)] text-muted-foreground">
                Nenhum outro bloco hoje
              </p>
            )}
          </section>
        </div>
      </main>

      <footer className="flex items-center gap-[1.5vw]">
        <span className="whitespace-nowrap text-[clamp(0.9rem,1.3vw,1.6rem)] text-muted-foreground">Progresso do dia</span>
        <Progress value={state.dayProgress} label="Progresso do dia" className="h-[clamp(0.5rem,1vh,1rem)] flex-1" />
        <span className="text-[clamp(1rem,1.5vw,1.9rem)] font-medium tabular-nums">
          {Math.round(state.dayProgress * 100)}%
        </span>
      </footer>
    </div>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const STATUS_TEXT = { DONE: "concluída", PARTIAL: "feita em parte", SKIPPED: "não realizada" } as const;

function oneThingStatus(block: CompassBlock, secondOfDay: number) {
  if (block.log) return STATUS_TEXT[block.log];
  const start = timeToMinutes(block.startTime) * 60;
  const end = timeToMinutes(block.endTime) * 60;
  if (secondOfDay < start) return `começa em ${formatCountdown(start - secondOfDay)}`;
  if (secondOfDay < end) return "acontecendo agora";
  return "o horário já passou";
}
