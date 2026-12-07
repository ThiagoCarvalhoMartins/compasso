import { Router } from "express";
import {
  addDays,
  blockAppliesOn,
  blockScopeQuerySchema,
  blockInputSchema,
  blockLogSchema,
  blocksForDate,
  categorySchema,
  copyDaySchema,
  dateRange,
  dateSchema,
  rangeQuerySchema,
  seriesHasOccurrences,
  summarizeBlockDays,
  t,
} from "@compasso/shared";
import { z } from "zod";
import { badRequest, notFound, parse } from "../lib/http";
import { toBlockDTO, toCategoryDTO } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { fromDbDate, toDbDate, todayIn } from "../lib/time";
import { userId } from "../middleware/auth";
import {
  assertBlockAllowed,
  assertCategory,
  assertMicroHabit,
  listUserBlocks,
  listUserBlocksWithCreation,
  normalizeBlock,
  toBlockData,
} from "../services/blocks";

export const categoriesRouter = Router();
export const blocksRouter = Router();

/** Dias antes do período buscados para saber se a primeira ocorrência foi uma retomada. */
const RETURN_LOOKBACK_DAYS = 31;

const userTimezone = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id }, select: { timezone: true } })).timezone;

// ---------- Categorias ----------

categoriesRouter.get("/", async (req, res) => {
  const categories = await prisma.category.findMany({
    where: { OR: [{ userId: null }, { userId: userId(req) }] },
    orderBy: [{ userId: "asc" }, { name: "asc" }],
  });
  res.json(categories.map(toCategoryDTO));
});

categoriesRouter.post("/", async (req, res) => {
  const input = parse(categorySchema, req.body);
  const category = await prisma.category.create({ data: { ...input, userId: userId(req) } });
  res.status(201).json(toCategoryDTO(category));
});

// ---------- Blocos ----------

/** Sem ?date= devolve todos os blocos do usuário (o front expande a semana); com ?date= devolve o dia montado. */
blocksRouter.get("/", async (req, res) => {
  const { date } = parse(z.object({ date: dateSchema.optional() }), req.query);
  const blocks = await listUserBlocks(userId(req));
  res.json(date ? blocksForDate(blocks, date) : blocks);
});

// Analytics — blocos planejados por dia e como foram marcados (?from=&to=, até 92 dias)
blocksRouter.get("/summary", async (req, res) => {
  const id = userId(req);
  const { from, to } = parse(rangeQuerySchema, req.query);
  if (to < from) throw badRequest("Período inválido.");
  const days = dateRange(from, to);
  if (days.length > 92) throw badRequest("Período máximo de 92 dias.");

  // Os registros começam um pouco antes do período: a retomada do primeiro dia depende da ocorrência anterior.
  const logsFrom = addDays(from, -RETURN_LOOKBACK_DAYS);
  const [{ blocks, createdOn }, logs] = await Promise.all([
    listUserBlocksWithCreation(id, await userTimezone(id)),
    prisma.blockLog.findMany({
      where: { userId: id, date: { gte: toDbDate(logsFrom), lte: toDbDate(to) } },
      select: { blockId: true, date: true, status: true, viaMinimum: true },
    }),
  ]);
  res.json(
    summarizeBlockDays(blocks, logs.map((l) => ({ ...l, date: fromDbDate(l.date) })), days, { createdOn, logsFrom }),
  );
});

// RF03.1 / RF03.2
blocksRouter.post("/", async (req, res) => {
  const id = userId(req);
  const block = normalizeBlock(parse(blockInputSchema, req.body));
  await assertCategory(id, block.categoryId);
  await assertMicroHabit(id, block.microHabitId);
  await assertBlockAllowed(id, await userTimezone(id), block, { checkPastDate: true });
  const created = await prisma.block.create({ data: { ...toBlockData(block), userId: id } });
  res.status(201).json(toBlockDTO(created));
});

// RF03.3 — editar um recorrente afeta todos os dias em que ele se repete;
// com ?scope=single|following&date=, só aquele dia ou ele e os seguintes (a série é dividida).
blocksRouter.patch("/:id", async (req, res) => {
  const id = userId(req);
  const { scope, date } = parse(blockScopeQuerySchema, req.query);
  const current = await prisma.block.findFirst({ where: { id: req.params.id, userId: id } });
  if (!current) throw notFound();
  const before = toBlockDTO(current);
  const merged = { ...before, ...req.body };
  const input = parse(blockInputSchema, merged);

  if (scope && date && before.recurrence === "REPEAT" && input.recurrence === "REPEAT") {
    if (!blockAppliesOn(before, date)) throw badRequest(t("block.notOnDate"), "NOT_ON_DATE");
    const following = scope === "following";
    const edited = normalizeBlock(input);
    // O que sobra da série original, sem o trecho editado.
    const rest = following
      ? { ...before, endsOn: addDays(date, -1), excludedDates: before.excludedDates.filter((d) => d < date) }
      : { ...before, excludedDates: [...before.excludedDates, date].sort() };
    // O trecho editado vira um bloco próprio: um único dia, ou uma nova série a partir da data.
    const piece = following
      ? {
          ...edited,
          startsOn: date,
          endsOn: before.endsOn,
          excludedDates: before.excludedDates.filter((d) => d > date),
        }
      : { ...edited, recurrence: "ONCE" as const, date, repeatWeekdays: [], startsOn: null, endsOn: null, excludedDates: [] };
    if (!seriesHasOccurrences(piece)) throw badRequest(t("block.noOccurrences"), "NO_OCCURRENCES");
    await assertCategory(id, piece.categoryId);
    await assertMicroHabit(id, piece.microHabitId);

    const restRemains = seriesHasOccurrences(rest);
    const others = (await listUserBlocks(id)).filter((b) => b.id !== before.id);
    await assertBlockAllowed(
      id,
      await userTimezone(id),
      restRemains ? piece : { ...piece, id: before.id },
      { checkPastDate: false, existing: restRemains ? [...others, rest] : others },
    );

    if (!restRemains) {
      // Nada sobra da série original (ex.: editar "este e os seguintes" no primeiro dia): atualiza no lugar.
      const updated = await prisma.block.update({ where: { id: before.id }, data: toBlockData(piece) });
      res.json(toBlockDTO(updated));
      return;
    }
    // O histórico dos dias editados acompanha o novo bloco.
    const dbDate = toDbDate(date);
    const created = await prisma.$transaction(async (tx) => {
      await tx.block.update({ where: { id: before.id }, data: toBlockData(rest) });
      const novo = await tx.block.create({ data: { ...toBlockData(piece), userId: id } });
      await tx.blockLog.updateMany({
        where: { blockId: before.id, date: following ? { gte: dbDate } : dbDate },
        data: { blockId: novo.id },
      });
      // A Única Coisa escolhida para esses dias também passa para o novo bloco.
      await tx.dailyFocus.updateMany({
        where: { blockId: before.id, date: following ? { gte: dbDate } : dbDate },
        data: { blockId: novo.id },
      });
      return novo;
    });
    res.json(toBlockDTO(created));
    return;
  }

  const block = normalizeBlock(input, before);
  if (!seriesHasOccurrences(block)) throw badRequest(t("block.noOccurrences"), "NO_OCCURRENCES");
  await assertCategory(id, block.categoryId);
  await assertMicroHabit(id, block.microHabitId);
  const dateChanged = block.recurrence === "ONCE" && block.date !== toBlockDTO(current).date;
  await assertBlockAllowed(id, await userTimezone(id), { ...block, id: current.id }, { checkPastDate: dateChanged });
  const updated = await prisma.block.update({ where: { id: current.id }, data: toBlockData(block) });
  res.json(toBlockDTO(updated));
});

// ?scope=single|following&date= exclui parte de um recorrente; sem parâmetros, o bloco inteiro.
blocksRouter.delete("/:id", async (req, res) => {
  const { scope, date } = parse(blockScopeQuerySchema, req.query);
  const where = { id: req.params.id, userId: userId(req) };
  const current = await prisma.block.findFirst({ where });
  if (!current) throw notFound();
  const block = toBlockDTO(current);

  if (block.recurrence === "ONCE" || !scope || !date) {
    await prisma.block.deleteMany({ where });
    res.status(204).end();
    return;
  }

  if (!blockAppliesOn(block, date)) throw badRequest(t("block.notOnDate"), "NOT_ON_DATE");
  const following = scope === "following";
  const next = following
    ? { ...block, endsOn: addDays(date, -1), excludedDates: block.excludedDates.filter((d) => d < date) }
    : { ...block, excludedDates: [...block.excludedDates, date].sort() };

  if (!seriesHasOccurrences(next)) {
    await prisma.block.deleteMany({ where });
  } else {
    // O histórico dos dias que continuam na série é mantido; o dos dias excluídos sai junto.
    const dbDate = toDbDate(date);
    await prisma.$transaction([
      prisma.block.update({ where: { id: block.id }, data: toBlockData(next) }),
      prisma.blockLog.deleteMany({ where: { blockId: block.id, date: following ? { gte: dbDate } : dbDate } }),
    ]);
  }
  res.status(204).end();
});

// RF03.5 — copia os blocos de um dia para outro como blocos "Apenas neste dia"
blocksRouter.post("/copy-day", async (req, res) => {
  const id = userId(req);
  const { fromDate, toDate } = parse(copyDaySchema, req.body);
  if (fromDate === toDate) throw badRequest("Escolha um dia diferente para copiar.");
  const timezone = await userTimezone(id);
  if (toDate < todayIn(timezone)) throw badRequest(t("block.pastDate"), "PAST_DATE");

  const source = blocksForDate(await listUserBlocks(id), fromDate);
  const copies = source.map((b) => ({
    ...b,
    id: undefined,
    recurrence: "ONCE" as const,
    date: toDate,
    repeatWeekdays: [],
    startsOn: null,
    endsOn: null,
    excludedDates: [],
  }));
  // Valida todas as cópias antes de gravar (tudo ou nada).
  for (const copy of copies) await assertBlockAllowed(id, timezone, copy, { checkPastDate: false });
  await prisma.block.createMany({ data: copies.map((c) => ({ ...toBlockData(c), userId: id })) });
  res.status(201).json({ copied: copies.length });
});

// RF04.11 — marca o bloco do dia como concluído, parcial ou não realizado
blocksRouter.put("/:id/logs/:date", async (req, res) => {
  const id = userId(req);
  const date = parse(dateSchema, req.params.date);
  const { status, viaMinimum } = parse(blockLogSchema, req.body);
  const block = await prisma.block.findFirst({ where: { id: req.params.id, userId: id } });
  if (!block) throw notFound();
  // Dias passados podem ser corrigidos (o usuário esqueceu de marcar), mas não dias futuros nem dias sem o bloco.
  if (date > todayIn(await userTimezone(id))) throw badRequest("Não é possível marcar um bloco de um dia futuro.");
  if (!blockAppliesOn(toBlockDTO(block), date)) throw badRequest("Este bloco não estava planejado neste dia.");
  const log = await prisma.blockLog.upsert({
    where: { blockId_date: { blockId: block.id, date: toDbDate(date) } },
    update: { status, viaMinimum: status === "PARTIAL" && viaMinimum, notedAt: new Date() },
    create: { blockId: block.id, userId: id, date: toDbDate(date), status, viaMinimum: status === "PARTIAL" && viaMinimum },
  });
  res.json({ blockId: log.blockId, date, status: log.status, viaMinimum: log.viaMinimum });
});
