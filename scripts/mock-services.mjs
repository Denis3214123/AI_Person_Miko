/**
 * Локальные заглушки внешних сервисов, чтобы проверить проект без ключа и без интернета:
 *   - «LLM» (OpenAI-совместимый /chat/completions) на порту 4010;
 *   - RSS-лента (examples/sample-news.xml) на порту 4011.
 * Ответы заготовленные и простые (это НЕ настоящая модель): они нужны, чтобы
 * показать работу памяти, настроения, адаптации, событий и новостей.
 * Запуск: npm run mock   (затем см. README, раздел «Проверка без ключа»).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const RSS = fs.readFileSync(path.join(here, "../examples/sample-news.xml"), "utf8");
const CONTRADICT = process.env.MOCK_CONTRADICT === "1"; // для демонстрации «Поправки» к событию

const EVENTS = [
  { title: "Рыбалка с Димой", description: "Ездили на Ладогу, поймали двух окуней и простуду на двоих.", participants: "Дима", tag: "positive", moodDeltaValence: 0.3, moodDeltaEnergy: -0.2 },
  { title: "Спор с Леной про кино", description: "Лена тащила на яркий блокбастер, Мико отбивалась тихой драмой. Остались при своём.", participants: "Лена", tag: "neutral", moodDeltaValence: -0.1, moodDeltaEnergy: 0 },
  { title: "Аня сдала экзамен", description: "Аня позвонила в панике, а потом радостно сообщила, что сдала на отлично.", participants: "Аня", tag: "positive", moodDeltaValence: 0.25, moodDeltaEnergy: 0.1 },
];

function pick(sys, user) {
  const lastUser = (user.match(/Реплика собеседника:\n([\s\S]*?)\n\nОтвет/) || [])[1] || "";
  if (sys.includes("АНАЛИЗ ДИАЛОГА")) {
    const facts = [];
    const live = lastUser.match(/живу в ([А-Яа-яЁёA-Za-z-]+)/i);
    const love = lastUser.match(/люблю ([^.,!?\n]+)/i);
    if (live) facts.push(`Живёт в ${live[1]}`);
    if (love) facts.push(`Любит ${love[1].trim()}`);
    const rude = /дура|тупая|ненавижу|заткнись|бесишь/i.test(lastUser);
    const warm = /спасибо|круто|класс|здорово|обожаю/i.test(lastUser);
    const style = { formality: 0, initiative: 0, topics: {} };
    if (/на вы/i.test(lastUser)) style.formality = 1;
    if (/на ты|попроще/i.test(lastUser)) style.formality = -1;
    if (/чаще/i.test(lastUser)) style.initiative = 1;
    if (/реже/i.test(lastUser)) style.initiative = -1;
    if (/кино|фильм/i.test(lastUser)) style.topics.кино = 1;
    return JSON.stringify({
      facts,
      mood: rude ? { valence: -0.3, energy: -0.1, reason: "собеседник был резок" }
        : warm ? { valence: 0.2, energy: 0.1, reason: "приятные слова" }
        : { valence: 0, energy: 0, reason: "без изменений" },
      style,
    });
  }
  if (sys.includes("ПРОВЕРКА СОГЛАСОВАННОСТИ")) {
    return JSON.stringify(CONTRADICT ? { contradicts: true, explanation: "планы Мико изменились" } : { contradicts: false, explanation: "" });
  }
  if (sys.includes("СОБЫТИЕ ИЗ ЖИЗНИ")) {
    const done = (user.match(/^- /gm) || []).length;
    return JSON.stringify(EVENTS[done % EVENTS.length]);
  }
  return null;
}

function chatReply(sys, messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const text = typeof lastUser?.content === "string" ? lastUser.content : (lastUser?.content?.[0]?.text ?? "");
  if (text.startsWith("Ты сама пишешь собеседнику первой")) {
    return "Слушай, у меня вчера в студии кошка уснула на пульте. А ты как, что слушаешь в последнее время?";
  }
  const link = (sys.match(/## Новости Петербурга[\s\S]*?(https?:\/\/\S+)/) || [])[1];
  // заглушка «читает» формальность из промпта, чтобы влияние адаптации было видно в ответе
  const formality = parseFloat((sys.match(/Формальность \((-?[\d.]+)\)/) || [])[1] ?? "0");
  const formal = formality > 0.15;
  const base = formal
    ? `Понимаю вас: «${text.slice(0, 60)}». Мне кажется, это для вас важно.`
    : `Слушай, ты про «${text.slice(0, 60)}»? Мне кажется, тебе это важно.`;
  return link ? `${base} Кстати, видела новость: ${link}` : base;
}

http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", async () => {
    let p;
    try { p = JSON.parse(body); } catch { res.writeHead(400); return res.end(); }
    const sysMsg = p.messages.find((m) => m.role === "system");
    const sys = typeof sysMsg?.content === "string" ? sysMsg.content : "";
    const userMsg = p.messages.filter((m) => m.role === "user").at(-1);
    const user = typeof userMsg?.content === "string" ? userMsg.content : (userMsg?.content?.[0]?.text ?? "");
    const reply = (content) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "mock", object: "chat.completion", created: 0, model: "mock", choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }));
    };
    const service = pick(sys, user);
    if (!p.stream) return reply(service ?? chatReply(sys, p.messages));
    await new Promise((r) => setTimeout(r, 800)); // чтобы был виден индикатор «печатает»
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (delta, finish = null) =>
      res.write(`data: ${JSON.stringify({ id: "mock", object: "chat.completion.chunk", created: 0, model: "mock", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    send({ role: "assistant", content: "" });
    for (const w of chatReply(sys, p.messages).split(/(?<= )/)) { send({ content: w }); await new Promise((r) => setTimeout(r, 40)); }
    send({}, "stop");
    res.write("data: [DONE]\n\n");
    res.end();
  });
}).listen(4010, () => console.log("[mock] LLM  → http://localhost:4010"));

http.createServer((_, res) => {
  res.writeHead(200, { "content-type": "application/rss+xml; charset=utf-8" });
  res.end(RSS);
}).listen(4011, () => console.log("[mock] RSS  → http://localhost:4011/rss.xml"));
