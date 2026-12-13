export default async (request) => {
  if (request.method !== "POST") return new Response(JSON.stringify({ error: "Método não permitido." }), { status: 405, headers: { "Content-Type": "application/json" } });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return new Response(JSON.stringify({ error: "A chave GEMINI_API_KEY ainda não foi configurada no Netlify." }), { status: 503, headers: { "Content-Type": "application/json" } });
  try {
    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    const memories = Array.isArray(body.memories) ? body.memories.slice(0, 30) : [];
    const contents = messages.map(m => ({ role: m.role === "model" ? "model" : "user", parts: [{ text: String(m.text || "").slice(0, 5000) }] }));
    if (!contents.length || contents[contents.length - 1].role !== "user") return new Response(JSON.stringify({ error: "Envie uma mensagem para começar." }), { status: 400, headers: { "Content-Type": "application/json" } });
    const memoryText = memories.length ? "\n\nMEMÓRIAS DO USUÁRIO (informações fornecidas pelo próprio usuário):\n- " + memories.map(x => String(x).slice(0, 500)).join("\n- ") : "";
    const system = "Você é JAVIS, um assistente pessoal inteligente em português brasileiro. Seja claro, útil, objetivo e natural. Responda no idioma do usuário. Não afirme que executou ações em aplicativos externos, enviou mensagens, criou eventos ou alterou dados se nenhuma integração real confirmou essa ação. Quando não tiver acesso a uma função, explique a limitação e oriente o usuário. Preserve privacidade e não solicite senhas, códigos de autenticação ou chaves secretas." + memoryText;
    const apiResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ system_instruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.7, maxOutputTokens: 1200 } })
    });
    const raw = await apiResponse.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch {}
    if (!apiResponse.ok) {
      const detail = data?.error?.message || `O Google Gemini retornou HTTP ${apiResponse.status}.`;
      return new Response(JSON.stringify({ error: detail }), { status: apiResponse.status, headers: { "Content-Type": "application/json" } });
    }
    const reply = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("\n").trim();
    if (!reply) return new Response(JSON.stringify({ error: "A IA retornou uma resposta vazia. Tente novamente." }), { status: 502, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ reply }), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Erro interno ao processar a mensagem." }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
};
