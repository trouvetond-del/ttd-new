// Shared AI transport for scheduled agents. No public endpoint and no credentials in source.
import { streamResponse, generateSpeech } from '@lovable.dev/ai-gateway';
export function recoverableProviderFailure(status, body) {
  return [400,401,403,404,429].includes(status) && /insufficient_quota|invalid_api_key|model_not_found|image_generation_user_error|invalid_value/.test(body);
}
export function responsePayload(body) {
  const { model, temperature, ...request } = body;
  return { ...request, model: 'openai/gpt-6-astra' };
}
export async function gatewayResponse(body, stream = streamResponse) {
  let result;
  const events = await stream(responsePayload(body));
  for await (const event of events) {
    if (event.type === 'response.completed') result = event.response;
    if (event.type === 'response.failed' || event.type === 'error') throw new Error('Génération Lovable échouée');
  }
  if (!result) throw new Error('Génération Lovable incomplète');
  return result;
}
export async function openaiRequest(path, body, raw = false, dependencies = {}) {
  const send = dependencies.fetch ?? fetch;
  const gateway = dependencies.gatewayResponse ?? gatewayResponse;
  const speech = dependencies.generateSpeech ?? generateSpeech;
  const key = process.env.OPENAI_API_KEY;
  if (key) {
    const r = await send(`https://api.openai.com/v1${path}`, { method:'POST', headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body) });
    if (r.ok) return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
    const text = await r.text();
    if (!recoverableProviderFailure(r.status,text)) throw new Error(`OpenAI ${path} [${r.status}] ${text.slice(0,350)}`);
    console.warn(`OpenAI ${path} indisponible [${r.status}] : secours Lovable`);
  }
  if (path === '/audio/speech') {
    const {model,...fields}=body;
    const audio=await speech({...fields,model:'openai/gpt-4o-mini-tts'});
    return Buffer.from(await (await audio.blob()).arrayBuffer());
  }
  if (path === '/responses') return gateway(body);
  if (path === '/chat/completions') {
    const { messages,response_format,model,temperature,...fields }=body;
    const result=await gateway({...fields,input:messages,...(response_format ? {text:{format:response_format}} : {})});
    const content=result.output?.flatMap(o=>o.content??[]).filter(c=>c.type==='output_text').map(c=>c.text).join('\n');
    if (!content) throw new Error('Texte Lovable vide');
    return {choices:[{message:{content}}]};
  }
  throw new Error(`Secours non disponible pour ${path}`);
}
