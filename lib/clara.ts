// Ponte com a Clara da nuvem (worker clara-whatsapp). Ligada só quando CLARA_URL e CLARA_KEY existem.
// CLARA_URL: endereço da rota /direct da Clara. CLARA_KEY: a mesma chave gravada como DIRECT_KEY na Clara.

export function claraLigada(): boolean {
  return Boolean(process.env.CLARA_URL && process.env.CLARA_KEY)
}

type Pedido = {
  id: string
  texto: string
  mid?: string
  nome?: string
  usuario?: string
  tipo?: "eco"
  historico?: Array<{ role: "user" | "assistant"; content: string }>
}

// Devolve as mensagens que a Clara quer enviar (vazio = não responder).
export async function perguntarClara(pedido: Pedido): Promise<string[]> {
  if (!claraLigada()) return []
  try {
    const res = await fetch(process.env.CLARA_URL as string, {
      method: "POST",
      signal: AbortSignal.timeout(55000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLARA_KEY}` },
      body: JSON.stringify(pedido),
    })
    if (!res.ok) {
      console.error("[clara] erro", res.status, (await res.text()).slice(0, 200))
      return []
    }
    const data = await res.json()
    if (data?.motivo) console.log("[clara] sem resposta:", data.motivo)
    return Array.isArray(data?.mensagens) ? data.mensagens.filter((m: unknown) => typeof m === "string" && m.trim()) : []
  } catch (e) {
    console.error("[clara] falha na chamada", e)
    return []
  }
}
