import { applyAdaptationChange, resetAdaptation } from "@/lib/adaptation";

/**
 * POST /api/adaptation
 *  {action: "reset"}                                   — сброс к значениям по умолчанию
 *  {action: "adjust", field: "initiative"|"formality", direction: "up"|"down"} — шаг вручную
 * Любое изменение попадает в AdaptationHistory с причиной.
 */
export async function POST(req: Request): Promise<Response> {
  let body: { action?: unknown; field?: unknown; direction?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Ожидается JSON." }, { status: 400 });
  }

  try {
    if (body.action === "reset") {
      await resetAdaptation();
      return Response.json({ ok: true });
    }
    if (body.action === "adjust" && (body.direction === "up" || body.direction === "down")) {
      const sign = body.direction === "up" ? 1 : -1;
      if (body.field === "initiative") {
        await applyAdaptationChange({ initiativeDelta: sign * 0.1 }, "Ручная настройка: инициатива");
        return Response.json({ ok: true });
      }
      if (body.field === "formality") {
        await applyAdaptationChange({ formalityDelta: sign * 0.2 }, "Ручная настройка: формальность");
        return Response.json({ ok: true });
      }
    }
    return Response.json({ error: "Неизвестное действие." }, { status: 400 });
  } catch (e) {
    console.error("[adaptation] ошибка", e);
    return Response.json({ error: "Не удалось изменить адаптацию." }, { status: 500 });
  }
}
