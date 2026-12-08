import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CircleHelp, Settings2, Sparkles, Volume2, VolumeX } from "lucide-react";
import { QP_DEFAULT_DURATION, QP_DURATIONS, type QpDuration, type SettingsDTO } from "@compasso/shared";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@compasso/ui";
import { api } from "../lib/api";
import {
  AMBIENT_SOUNDS,
  isInhaling,
  playAlert,
  startAmbient,
  unlockAudio,
  type AmbientHandle,
  type AmbientSound,
} from "../lib/audio";
import { useNow } from "../hooks/useNow";

const FOCUS = [
  { title: "Respiração", text: "Sinta o ar entrando e saindo. Note a temperatura e o ritmo, sem mudar nada." },
  { title: "Toque", text: "Esfregue as pontas dos dedos devagar. Perceba cada ranhura e a textura da pele." },
  { title: "Audição", text: "Escute o som mais distante que conseguir. Depois, o mais próximo." },
];

/** Com som de fundo, a respiração e a audição passam a acompanhar o som. */
const FOCUS_WITH_AMBIENT = [
  { title: "Respiração", text: "Deixe o ar entrar quando o som cresce e sair quando ele recua." },
  FOCUS[1],
  { title: "Audição", text: "Acompanhe o som subindo e descendo. Depois, escute o que está por trás dele." },
];

const AMBIENT_LABEL: Record<AmbientSound, string> = { mar: "Ondas do mar", vento: "Vento" };
/** O Select do Radix não aceita item com valor vazio; este valor representa a opção "Sem som". */
const NO_AMBIENT = "__none__";

const AMBIENT_STORAGE_KEY = "compasso:qp-ambient";

function readAmbient(): AmbientSound | null {
  try {
    const value = localStorage.getItem(AMBIENT_STORAGE_KEY);
    return AMBIENT_SOUNDS.find((sound) => sound === value) ?? null;
  } catch {
    return null;
  }
}

function saveAmbient(sound: AmbientSound | null) {
  try {
    if (sound) localStorage.setItem(AMBIENT_STORAGE_KEY, sound);
    else localStorage.removeItem(AMBIENT_STORAGE_KEY);
  } catch {
    // Sem armazenamento, a escolha vale só para esta visita.
  }
}

/**
 * RF05.1–RF05.3: na primeira vez pede a duração (dropdown com 15 s); depois, Iniciar começa na hora.
 * "Ajustar duração" reabre o dropdown.
 */
export function QpLauncher({
  settings,
  qpToday,
  onSessionChange,
}: {
  settings: SettingsDTO;
  qpToday?: number;
  /** Avisa quando a sessão em tela cheia abre ou fecha (o registro de energia espera ela terminar). */
  onSessionChange?: (active: boolean) => void;
}) {
  const saved = settings.qpDurationSeconds;
  const [adjusting, setAdjusting] = useState(saved === null);
  const [duration, setDuration] = useState<QpDuration>(saved ?? QP_DEFAULT_DURATION);
  const [session, setSession] = useState<{ id: string; startedAt: number; planned: number } | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [ambient, setAmbient] = useState<AmbientSound | null>(readAmbient);
  const qc = useQueryClient();

  useEffect(() => {
    if (saved !== null) setDuration(saved);
  }, [saved]);

  const active = session !== null;
  useEffect(() => {
    onSessionChange?.(active);
  }, [active, onSessionChange]);

  const start = useMutation({
    mutationFn: (plannedSeconds: number) => api.post<{ id: string; plannedSeconds: number }>("/qp-sessions", { plannedSeconds }),
    onSuccess: (s) => {
      setSession({ id: s.id, startedAt: Date.now(), planned: s.plannedSeconds });
      setAdjusting(false);
      qc.invalidateQueries({ queryKey: ["compass"] });
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const begin = () => {
    unlockAudio();
    start.mutate(duration);
  };

  return (
    <Card className="relative bg-secondary/35">
      <Button
        variant="ghost"
        size="icon"
        className="absolute right-3 top-3"
        onClick={() => setInfoOpen(true)}
        aria-label="Curiosidade: por que fazer pausas de atenção"
        title="Curiosidade"
      >
        <CircleHelp aria-hidden />
      </Button>
      <QpInfoDialog open={infoOpen} onOpenChange={setInfoOpen} />
      <CardHeader>
        <CardTitle className="flex items-center gap-2 pr-10">
          <Sparkles className="size-5" aria-hidden /> Pausas de atenção
        </CardTitle>
        <CardDescription>
          Alguns segundos de atenção plena para voltar ao seu centro.
          {qpToday !== undefined && (
            <>
              {" "}
              <strong className="text-foreground">{qpToday}</strong> {qpToday === 1 ? "pausa" : "pausas"} hoje.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        {adjusting && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qp-duration">Duração</Label>
            <Select value={String(duration)} onValueChange={(v) => setDuration(Number(v) as QpDuration)}>
              <SelectTrigger id="qp-duration" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QP_DURATIONS.map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {d} segundos
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <Button size="lg" variant="secondary" className="bg-secondary" onClick={begin} disabled={start.isPending}>
          Iniciar{!adjusting && ` · ${duration} s`}
        </Button>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qp-ambient">Som de fundo</Label>
          <Select
            value={ambient ?? NO_AMBIENT}
            onValueChange={(v) => {
              const next = AMBIENT_SOUNDS.find((sound) => sound === v) ?? null;
              setAmbient(next);
              saveAmbient(next);
            }}
          >
            <SelectTrigger id="qp-ambient" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_AMBIENT}>Sem som</SelectItem>
              {AMBIENT_SOUNDS.map((sound) => (
                <SelectItem key={sound} value={sound}>
                  {AMBIENT_LABEL[sound]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!adjusting && (
          <Button variant="ghost" onClick={() => setAdjusting(true)}>
            <Settings2 aria-hidden /> Ajustar duração
          </Button>
        )}
      </CardContent>
      {session && (
        <QpSession
          session={session}
          volume={settings.alertVolume}
          ambient={ambient}
          onClose={() => {
            setSession(null);
            qc.invalidateQueries({ queryKey: ["compass"] });
            qc.invalidateQueries({ queryKey: ["qp-summary"] });
          }}
        />
      )}
    </Card>
  );
}

/** Por que as pausas importam. A inspiração está nas Leituras recomendadas, sem os termos do livro. */
function QpInfoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Por que fazer pausas de atenção?</DialogTitle>
          <DialogDescription>Uma prática curta de atenção plena, encaixada entre os blocos do dia.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-sm leading-relaxed">
          <p>
            Uma pausa de atenção é simples: levar a atenção ao corpo ou a um dos sentidos por pelo menos 10 segundos, cerca
            de três respirações.
          </p>
          <p>
            Esse instante ajuda a baixar o ruído mental e a autocrítica, e devolve você ao seu centro, de onde fica mais
            fácil responder com calma e clareza.
          </p>
          <p>
            Funciona como um treino: o que fortalece a atenção é a frequência, não a duração. Por isso vale fazer várias
            pausas curtas ao longo do dia, encaixadas na rotina, por algumas semanas seguidas.
          </p>
          <p>
            <Link to="/leituras" className="underline underline-offset-2" onClick={() => onOpenChange(false)}>
              Leituras recomendadas
            </Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Coordenadas com a base de cada pétala em (0, -base), apontando para fora do centro. */
const petalPath = (base: number, length: number, halfWidth: number) => {
  const tip = -(base + length);
  return `M0 ${-base} C${-halfWidth} ${-base - length * 0.3} ${-halfWidth * 0.75} ${-base - length * 0.75} 0 ${tip} C${halfWidth * 0.75} ${-base - length * 0.75} ${halfWidth} ${-base - length * 0.3} 0 ${-base}Z`;
};

const LOTUS_RINGS = [
  { path: petalPath(38, 58, 22), offset: 0, className: "opacity-70" },
  { path: petalPath(26, 40, 16), offset: 22.5, className: "opacity-45" },
];
const LOTUS_PETALS = 8;

/** Flor de lótus vista de cima: as pétalas se afastam do centro na mesma medida, abrindo espaço igual entre elas. */
function BreathingLotus() {
  return (
    <svg aria-hidden viewBox="-125 -125 250 250" className="absolute -inset-6 size-[calc(100%+3rem)] fill-secondary">
      {LOTUS_RINGS.map((ring) => (
        <g key={ring.offset} className={ring.className}>
          {Array.from({ length: LOTUS_PETALS }, (_, i) => (
            <g key={i} transform={`rotate(${ring.offset + (i * 360) / LOTUS_PETALS})`}>
              <path d={ring.path} className="animate-breath motion-reduce:animate-none" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** RF05.4/RF05.5 — sessão em tela cheia com cronômetro, foco sensorial e som suave no início e no fim. */
function QpSession({
  session,
  volume,
  ambient,
  onClose,
}: {
  session: { id: string; startedAt: number; planned: number };
  volume: number;
  ambient: AmbientSound | null;
  onClose: () => void;
}) {
  const now = useNow(250);
  const elapsed = Math.min(session.planned, (now - session.startedAt) / 1000);
  const remaining = Math.max(0, Math.ceil(session.planned - elapsed));
  const focusList = ambient ? FOCUS_WITH_AMBIENT : FOCUS;
  const focus = focusList[Math.floor(elapsed / 10) % focusList.length];
  const ended = useRef(false);
  const finishRef = useRef<HTMLButtonElement>(null);
  const ambientRef = useRef<AmbientHandle | null>(null);
  const [muted, setMuted] = useState(false);

  const finish = async (completed: boolean) => {
    if (ended.current) return;
    ended.current = true;
    const actualSeconds = completed ? session.planned : Math.floor((Date.now() - session.startedAt) / 1000);
    ambientRef.current?.stop();
    playAlert("qp", "tigela", volume);
    try {
      const r = await api.patch<{ completed: boolean }>(`/qp-sessions/${session.id}`, { actualSeconds });
      // RN11: encerrada antes do fim não soma ao contador.
      if (r.completed) toast.success("Pausa concluída. Bom trabalho.");
      else toast("Sessão encerrada antes do fim — registrada como incompleta.");
    } catch (e) {
      toast.error((e as Error).message);
    }
    onClose();
  };

  useEffect(() => {
    playAlert("qp", "tigela", volume);
    finishRef.current?.focus();
  }, [volume]);

  useEffect(() => {
    if (!ambient) return;
    let handle: AmbientHandle | null = null;
    try {
      handle = startAmbient(ambient, volume, session.planned);
    } catch (e) {
      // Uma falha no som de fundo não pode interromper a repetição.
      console.error("Não foi possível iniciar o som de fundo", e);
    }
    ambientRef.current = handle;
    return () => {
      handle?.stop();
      ambientRef.current = null;
    };
  }, [ambient, volume, session.planned]);

  useEffect(() => {
    if (remaining === 0) void finish(true);
  });

  const toggleMuted = () => {
    ambientRef.current?.setMuted(!muted);
    setMuted(!muted);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qp-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-qp-surface p-6 text-center"
    >
      <p className="text-sm uppercase tracking-widest text-muted-foreground">Pausa de atenção</p>
      {ambient ? (
        <div className="relative flex size-56 flex-col items-center justify-center">
          {/* Equivalente visual do som (RNF10). Sem animação, o texto Inspire/Expire continua indicando o ritmo. */}
          <BreathingLotus />
          <div className="relative font-serif text-8xl tabular-nums" aria-live="off">
            {remaining}
          </div>
          <p aria-hidden className="relative text-sm text-muted-foreground">
            {isInhaling(elapsed) ? "Inspire" : "Expire"}
          </p>
        </div>
      ) : (
        <div className="font-serif text-8xl tabular-nums" aria-live="off">
          {remaining}
        </div>
      )}
      <div className="max-w-sm" aria-live="polite">
        <h2 id="qp-title" className="text-2xl">
          {focus.title}
        </h2>
        <p className="mt-2 text-muted-foreground">{focus.text}</p>
      </div>
      <Progress value={elapsed / session.planned} label="Progresso da pausa" className="max-w-xs" indicatorClassName="bg-secondary" />
      <div className="flex flex-wrap items-center justify-center gap-2">
        {ambient && (
          <Button variant="ghost" onClick={toggleMuted} aria-pressed={muted}>
            {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />} {muted ? "Som desligado" : "Som ligado"}
          </Button>
        )}
        <Button ref={finishRef} variant="outline" onClick={() => finish(false)}>
          Encerrar agora
        </Button>
      </div>
    </div>
  );
}
